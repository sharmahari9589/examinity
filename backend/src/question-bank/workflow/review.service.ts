import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { AuditService } from "../../audit/audit.service";
import { AuditAction } from "../../audit/audit-actions";
import type { InternalPrincipal } from "../../auth/auth0.guard";
import { PrismaService } from "../../database/prisma.service";
import { AssignReviewerDto, ClaimReviewDto, ReviewActionDto, ReviewDecisionDto } from "./dto/review.dto";

type Decision = ReviewDecisionDto["decision"];

@Injectable()
export class QuestionReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async queue() {
    return {
      data: await this.prisma.questionBankVersion.findMany({
        where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] }, reviewStatus: "PENDING", question: { deletedAt: null } },
        include: { question: true, languages: { orderBy: { languageCode: "asc" } }, classifications: true },
        orderBy: { updatedAt: "asc" },
      }),
    };
  }

  async assign(questionId: string, dto: AssignReviewerDto, actor: InternalPrincipal, requestId: string) {
    const [version, reviewer] = await Promise.all([
      this.reviewableVersion(questionId, dto.version_id),
      this.activeUser(dto.reviewer_user_id),
    ]);
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.questionBankVersion.update({
        where: { id: version.id },
        data: { assignedReviewerId: reviewer.id, status: "UNDER_REVIEW", updatedBy: actor.id },
      });
      await tx.questionBankQuestion.update({
        where: { id: questionId },
        data: { status: "UNDER_REVIEW", updatedBy: actor.id, rowVersion: { increment: 1 } },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.QUESTION_REVIEW_ASSIGNED,
          resourceType: "question_version",
          resourceId: version.id,
          requestId,
          result: "SUCCESS",
          metadata: { question_id: questionId, reviewer_user_id: reviewer.id, comments: dto.comments ?? null },
        },
        tx,
      );
      return updated;
    });
    return { data: { question_id: questionId, version_id: result.id, reviewer_user_id: result.assignedReviewerId, status: result.status } };
  }

  async claim(questionId: string, dto: ClaimReviewDto, actor: InternalPrincipal, requestId: string) {
    const version = await this.reviewableVersion(questionId, dto.version_id);
    if (version.assignedReviewerId && version.assignedReviewerId !== actor.id)
      throw new ConflictException({ code: "QUESTION_REVIEW_NOT_ALLOWED", message: "This question is assigned to another reviewer." });
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.questionBankVersion.update({
        where: { id: version.id },
        data: { assignedReviewerId: actor.id, status: "UNDER_REVIEW", updatedBy: actor.id },
      });
      await tx.questionBankQuestion.update({
        where: { id: questionId },
        data: { status: "UNDER_REVIEW", updatedBy: actor.id, rowVersion: { increment: 1 } },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.QUESTION_REVIEW_CLAIMED,
          resourceType: "question_version",
          resourceId: version.id,
          requestId,
          result: "SUCCESS",
          metadata: { question_id: questionId },
        },
        tx,
      );
      return updated;
    });
    return { data: { question_id: questionId, version_id: result.id, reviewer_user_id: result.assignedReviewerId, status: result.status } };
  }

  async decide(questionId: string, dto: ReviewDecisionDto, actor: InternalPrincipal, requestId: string) {
    if ((dto.decision === "REQUEST_CHANGES" || dto.decision === "REJECT") && !dto.comments)
      throw new UnprocessableEntityException({
        code: "QUESTION_REVIEW_COMMENT_REQUIRED",
        message: "Comments are required when changes are requested or a question is rejected.",
      });
    return this.recordDecision(questionId, dto.version_id, dto.decision, dto.comments, actor, requestId);
  }

  async requestChanges(questionId: string, dto: ReviewActionDto, actor: InternalPrincipal, requestId: string) {
    return this.recordDecision(questionId, dto.version_id, "REQUEST_CHANGES", dto.comments, actor, requestId);
  }

  async reject(questionId: string, dto: ReviewActionDto, actor: InternalPrincipal, requestId: string) {
    return this.recordDecision(questionId, dto.version_id, "REJECT", dto.comments, actor, requestId);
  }

  async history(questionId: string, versionId?: string) {
    await this.question(questionId);
    return {
      data: await this.prisma.questionBankReview.findMany({
        where: { version: { questionId }, ...(versionId ? { questionVersionId: versionId } : {}) },
        orderBy: { reviewedAt: "desc" },
      }),
    };
  }

  private async recordDecision(
    questionId: string,
    versionId: string,
    decision: Decision,
    comments: string | undefined,
    actor: InternalPrincipal,
    requestId: string,
  ) {
    const version = await this.reviewableVersion(questionId, versionId);
    if (version.assignedReviewerId && version.assignedReviewerId !== actor.id)
      throw new ConflictException({ code: "QUESTION_REVIEW_NOT_ALLOWED", message: "This question is assigned to another reviewer." });
    const result = await this.prisma.$transaction(async (tx) => {
      const nextStatus = decision === "REQUEST_CHANGES" ? "CHANGES_REQUESTED" : decision === "REJECT" ? "REJECTED" : "UNDER_REVIEW";
      const reviewStatus = decision === "APPROVE_REVIEW" ? "APPROVED" : decision === "REQUEST_CHANGES" ? "CHANGES_REQUESTED" : "REJECTED";
      const review = await tx.questionBankReview.create({
        data: { questionVersionId: version.id, reviewerUserId: actor.id, decision, comments: comments ?? null },
      });
      await tx.questionBankVersion.update({
        where: { id: version.id },
        data: { status: nextStatus, reviewStatus, assignedReviewerId: actor.id, updatedBy: actor.id },
      });
      await tx.questionBankQuestion.update({
        where: { id: questionId },
        data: { ...(decision === "APPROVE_REVIEW" ? {} : { status: nextStatus }), updatedBy: actor.id, rowVersion: { increment: 1 } },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action:
            decision === "APPROVE_REVIEW"
              ? AuditAction.QUESTION_REVIEWED
              : decision === "REQUEST_CHANGES"
                ? AuditAction.QUESTION_CHANGES_REQUESTED
                : AuditAction.QUESTION_REJECTED,
          resourceType: "question_version",
          resourceId: version.id,
          requestId,
          result: "SUCCESS",
          metadata: { question_id: questionId, decision, comments: comments ?? null },
        },
        tx,
      );
      return review;
    });
    return { data: result };
  }

  private async reviewableVersion(questionId: string, versionId: string) {
    const version = await this.prisma.questionBankVersion.findFirst({
      where: {
        id: versionId,
        questionId,
        status: { in: ["SUBMITTED", "UNDER_REVIEW"] },
        reviewStatus: "PENDING",
        question: { deletedAt: null },
      },
    });
    if (!version)
      throw new ConflictException({ code: "QUESTION_REVIEW_NOT_ALLOWED", message: "The question version is not available for review." });
    return version;
  }
  private async activeUser(userId: string) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, status: "ACTIVE" } });
    if (!user) throw new NotFoundException({ code: "REVIEWER_NOT_FOUND", message: "The reviewer was not found or is not active." });
    return user;
  }
  private async question(id: string) {
    const question = await this.prisma.questionBankQuestion.findFirst({ where: { id, deletedAt: null } });
    if (!question) throw new NotFoundException({ code: "QUESTION_NOT_FOUND", message: "The question was not found." });
    return question;
  }
}
