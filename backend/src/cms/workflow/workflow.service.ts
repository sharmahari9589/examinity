import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { InternalPrincipal } from "../../auth/auth0.guard";
import { PrismaService } from "../../database/prisma.service";
import { AssignTaskDto } from "./workflow.dto";
@Injectable()
export class WorkflowService {
  constructor(private readonly prisma: PrismaService) {}
  async submit(actor: InternalPrincipal, revisionId: string) {
    const revision = await this.prisma.cmsContentRevision.findUnique({
      where: { id: revisionId },
      include: { contentItem: { include: { contentType: true } } },
    });
    if (!revision) throw new NotFoundException({ code: "revision_not_found", message: "Revision was not found." });
    if (!["DRAFT", "CHANGES_REQUESTED"].includes(revision.status))
      throw new ConflictException({ code: "revision_not_submittable", message: "Only editable revisions may be submitted." });
    const type = revision.contentItem.contentType;
    const [categories, associations, sources] = await Promise.all([
      this.prisma.cmsContentCategory.count({ where: { contentItemId: revision.contentItemId, isPrimary: true } }),
      this.prisma.cmsContentExamAssociation.count({ where: { contentRevisionId: revisionId } }),
      this.prisma.cmsContentSource.count({ where: { contentRevisionId: revisionId } }),
    ]);
    if (type.requiresCategory && !categories)
      throw new ConflictException({
        code: "primary_category_required",
        message: "This content type requires a primary category before submission.",
      });
    if (type.requiresExamAssociation && !associations)
      throw new ConflictException({
        code: "exam_association_required",
        message: "This content type requires an exam association before submission.",
      });
    if (type.requiresSource && !sources)
      throw new ConflictException({ code: "source_required", message: "This content type requires a source before submission." });
    const firstTask = type.requiresReview
      ? "REVIEW"
      : type.requiresVerification
        ? "VERIFICATION"
        : type.requiresApproval
          ? "APPROVAL"
          : undefined;
    return this.prisma.$transaction(async (tx) => {
      const status =
        firstTask === "REVIEW"
          ? "IN_REVIEW"
          : firstTask === "VERIFICATION"
            ? "PENDING_VERIFICATION"
            : firstTask === "APPROVAL"
              ? "PENDING_APPROVAL"
              : "APPROVED";
      await tx.cmsContentRevision.update({ where: { id: revisionId }, data: { status, submittedAt: new Date() } });
      const workflow = await tx.cmsWorkflowInstance.create({
        data: { revisionId, state: firstTask ?? "APPROVED", submittedByUserId: actor.id },
      });
      const task = firstTask
        ? await tx.cmsWorkflowTask.create({ data: { workflowInstanceId: workflow.id, taskType: firstTask, status: "OPEN" } })
        : undefined;
      return { data: { workflowId: workflow.id, taskId: task?.id, state: workflow.state, submittedAt: workflow.submittedAt } };
    });
  }
  async list(actor: InternalPrincipal) {
    return {
      data: await this.prisma.cmsWorkflowTask.findMany({
        where: { OR: [{ assignedToUserId: actor.id }, { assignedToUserId: null }] },
        include: { workflow: { include: { revision: true } } },
        orderBy: { createdAt: "asc" },
      }),
    };
  }
  async get(id: string) {
    const task = await this.prisma.cmsWorkflowTask.findUnique({
      where: { id },
      include: { workflow: { include: { revision: true } }, reviews: true },
    });
    if (!task) throw new NotFoundException({ code: "workflow_task_not_found", message: "Workflow task was not found." });
    return { data: task };
  }
  async assign(actor: InternalPrincipal, id: string, dto: AssignTaskDto) {
    await this.get(id);
    const task = await this.prisma.cmsWorkflowTask.update({
      where: { id },
      data: { assignedToUserId: dto.userId, assignedByUserId: actor.id },
    });
    return { data: task };
  }
}
