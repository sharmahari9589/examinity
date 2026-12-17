import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";

/**
 * Shared boundary for external resource workflows stored by M3. Callers supply
 * their resource and workflow types; this adapter keeps ownership of the M3
 * workflow table and lets feature modules mirror only their local lifecycle.
 */
@Injectable()
export class M3WorkflowAdapter {
  constructor(private readonly prisma: PrismaService) {}

  async startWorkflow(resourceId: string, submittedBy: string) {
    return this.startResourceWorkflow("QUESTION_VERSION", resourceId, "QUESTION_REVIEW", submittedBy);
  }

  /** Starts or reopens a workflow for a resource owned by another module. */
  async startResourceWorkflow(resourceType: string, resourceId: string, workflowType: string, submittedBy: string) {
    return this.prisma.cmsExternalWorkflow.upsert({
      where: { resourceType_resourceId: { resourceType, resourceId } },
      create: {
        resourceType,
        resourceId,
        workflowType,
        state: "SUBMITTED",
        submittedByUserId: submittedBy,
      },
      update: { state: "SUBMITTED", assignedToUserId: null, submittedByUserId: submittedBy },
    });
  }

  assignReviewer(workflowId: string, reviewerUserId: string) {
    return this.prisma.cmsExternalWorkflow.update({
      where: { id: workflowId },
      data: { state: "UNDER_REVIEW", assignedToUserId: reviewerUserId },
    });
  }

  decision(workflowId: string, state: "APPROVED" | "CHANGES_REQUESTED" | "REJECTED") {
    return this.prisma.cmsExternalWorkflow.update({ where: { id: workflowId }, data: { state } });
  }
}
