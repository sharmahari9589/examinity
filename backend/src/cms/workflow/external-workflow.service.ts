import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { AuditAction } from "../../audit/audit-actions";
import { AuditService } from "../../audit/audit.service";
import { PrismaService } from "../../database/prisma.service";

const resourceCode = /^[A-Z][A-Z0-9_]{1,79}$/;
const decisionStates = ["APPROVED", "CHANGES_REQUESTED", "REJECTED"] as const;
export type ExternalWorkflowDecision = (typeof decisionStates)[number];

export interface ExternalWorkflowInput {
  resourceType: string;
  resourceId: string;
  workflowType: string;
  actorUserId: string;
  comments?: string;
  requestId?: string;
}

/** M3-owned lifecycle boundary for review workflows on module-owned resources. */
@Injectable()
export class ExternalWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Creates a workflow or reopens one returned for changes; repeated active submissions are idempotent. */
  async submit(input: ExternalWorkflowInput) {
    this.validateInput(input);
    try {
      const data = await this.prisma.$transaction(async (tx) => {
        const key = { resourceType: input.resourceType, resourceId: input.resourceId };
        const existing = await tx.cmsExternalWorkflow.findUnique({ where: { resourceType_resourceId: key } });
        if (existing && existing.workflowType !== input.workflowType)
          throw new ConflictException("The resource is already registered with a different workflow type");
        if (existing?.state === "SUBMITTED" && existing.submittedByUserId === input.actorUserId) return existing;
        if (existing && existing.state !== "CHANGES_REQUESTED")
          throw new ConflictException("The external resource already has an active or completed workflow");

        const now = new Date();
        const workflow = existing
          ? await tx.cmsExternalWorkflow.update({
              where: { id: existing.id },
              data: { state: "SUBMITTED", assignedToUserId: null, submittedByUserId: input.actorUserId, submittedAt: now },
            })
          : await tx.cmsExternalWorkflow.create({
              data: {
                ...key,
                workflowType: input.workflowType,
                state: "SUBMITTED",
                submittedByUserId: input.actorUserId,
              },
            });
        await tx.cmsExternalWorkflowEvent.create({
          data: {
            workflowId: workflow.id,
            eventType: "SUBMITTED",
            previousState: existing?.state ?? null,
            nextState: "SUBMITTED",
            actorUserId: input.actorUserId,
            comments: this.comments(input.comments),
          },
        });
        await this.audit.record(
          {
            actorUserId: input.actorUserId,
            action: AuditAction.EXTERNAL_WORKFLOW_SUBMITTED,
            resourceType: input.resourceType,
            resourceId: input.resourceId,
            requestId: input.requestId ?? "m3-external-workflow",
            result: "SUCCESS",
            metadata: { workflow_id: workflow.id, workflow_type: input.workflowType, previous_state: existing?.state ?? null },
          },
          tx,
        );
        return workflow;
      });
      return { data };
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "P2002")
        throw new ConflictException("A workflow was submitted concurrently for this resource");
      throw error;
    }
  }

  /** Assigns a submitted workflow to a reviewer and records the transition. */
  async assign(resourceType: string, resourceId: string, reviewerUserId: string, actorUserId: string, requestId = "m3-external-workflow") {
    const workflow = await this.find(resourceType, resourceId);
    if (!["SUBMITTED", "UNDER_REVIEW"].includes(workflow.state))
      throw new ConflictException("Only an active external workflow can be assigned");
    const changed = await this.prisma.$transaction(async (tx) => {
      const result = await tx.cmsExternalWorkflow.updateMany({
        where: { id: workflow.id, state: workflow.state },
        data: { state: "UNDER_REVIEW", assignedToUserId: reviewerUserId },
      });
      if (!result.count) throw new ConflictException("External workflow changed during assignment");
      const saved = await tx.cmsExternalWorkflow.findUniqueOrThrow({ where: { id: workflow.id } });
      await tx.cmsExternalWorkflowEvent.create({
        data: {
          workflowId: workflow.id,
          eventType: "ASSIGNED",
          previousState: workflow.state,
          nextState: "UNDER_REVIEW",
          actorUserId,
          comments: null,
        },
      });
      await this.audit.record(
        {
          actorUserId,
          action: AuditAction.EXTERNAL_WORKFLOW_ASSIGNED,
          resourceType,
          resourceId,
          requestId,
          result: "SUCCESS",
          metadata: { workflow_id: workflow.id, reviewer_user_id: reviewerUserId },
        },
        tx,
      );
      return saved;
    });
    return { data: changed };
  }

  /** Records a terminal reviewer decision, enforcing the assigned reviewer when present. */
  async decide(
    resourceType: string,
    resourceId: string,
    decision: ExternalWorkflowDecision,
    actorUserId: string,
    comments?: string,
    requestId = "m3-external-workflow",
  ) {
    if (!decisionStates.includes(decision)) throw new UnprocessableEntityException("Unsupported external workflow decision");
    const workflow = await this.find(resourceType, resourceId);
    if (!["SUBMITTED", "UNDER_REVIEW"].includes(workflow.state))
      throw new ConflictException("Only an active external workflow can receive a decision");
    if (workflow.assignedToUserId && workflow.assignedToUserId !== actorUserId)
      throw new ForbiddenException("This external workflow is assigned to another reviewer");
    if (decision !== "APPROVED" && !comments?.trim())
      throw new UnprocessableEntityException("Comments are required when changes are requested or the resource is rejected");
    const data = await this.prisma.$transaction(async (tx) => {
      const result = await tx.cmsExternalWorkflow.updateMany({
        where: { id: workflow.id, state: workflow.state, assignedToUserId: workflow.assignedToUserId },
        data: { state: decision },
      });
      if (!result.count) throw new ConflictException("External workflow changed while the decision was recorded");
      const saved = await tx.cmsExternalWorkflow.findUniqueOrThrow({ where: { id: workflow.id } });
      await tx.cmsExternalWorkflowEvent.create({
        data: {
          workflowId: workflow.id,
          eventType: decision,
          previousState: workflow.state,
          nextState: decision,
          actorUserId,
          comments: this.comments(comments),
        },
      });
      await this.audit.record(
        {
          actorUserId,
          action: AuditAction.EXTERNAL_WORKFLOW_DECIDED,
          resourceType,
          resourceId,
          requestId,
          result: "SUCCESS",
          metadata: { workflow_id: workflow.id, decision, comments: this.comments(comments) ?? null },
        },
        tx,
      );
      return saved;
    });
    return { data };
  }

  /** Loads external workflow state together with its chronological event history. */
  async get(resourceType: string, resourceId: string) {
    const data = await this.prisma.cmsExternalWorkflow.findUnique({
      where: { resourceType_resourceId: { resourceType, resourceId } },
      include: { events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    });
    if (!data) throw new NotFoundException("External workflow was not found");
    return { data };
  }

  private find(resourceType: string, resourceId: string) {
    return this.prisma.cmsExternalWorkflow
      .findUnique({ where: { resourceType_resourceId: { resourceType, resourceId } } })
      .then((workflow) => {
        if (!workflow) throw new NotFoundException("External workflow was not found");
        return workflow;
      });
  }

  private validateInput(input: ExternalWorkflowInput) {
    if (!resourceCode.test(input.resourceType) || !resourceCode.test(input.workflowType))
      throw new UnprocessableEntityException("Resource and workflow types must use uppercase identifier codes");
  }

  private comments(value?: string) {
    const comment = value?.trim();
    return comment ? comment.slice(0, 4000) : null;
  }
}
