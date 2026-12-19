import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnprocessableEntityException,
} from "@nestjs/common";
import { randomInt } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../database/prisma.service";
import { AuditService } from "../audit/audit.service";
import { AuditAction } from "../audit/audit-actions";
import { QuestionConsumersService } from "../question-bank/consumers/consumers.service";
import { ExternalWorkflowService } from "../cms/workflow/external-workflow.service";
import type { InternalPrincipal } from "../auth/auth0.guard";
import {
  AddQuestionsDto,
  AssessmentWorkflowActionDto,
  CreateAssessmentDto,
  CreateSectionDto,
  CreateVersionDto,
  ListAssessmentsDto,
  PublishAssessmentDto,
  QuestionCandidatesDto,
  RandomSelectionDto,
  SettingsDto,
  SubmitAssessmentReviewDto,
  UpdateAssessmentDto,
  UpdateAssessmentQuestionDto,
  UpdateSectionDto,
} from "./assessment.dto";

const assessmentInclude = {
  versions: {
    orderBy: { versionNumber: "desc" as const },
    include: {
      sections: { orderBy: { displayOrder: "asc" as const }, include: { questions: { orderBy: { displayOrder: "asc" as const } } } },
    },
  },
};

/** Implements M5 assessment metadata, versioning, configuration, and M4 question pinning. */
@Injectable()
export class AssessmentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssessmentService.name);
  private publicationTimer?: NodeJS.Timeout;
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly questions: QuestionConsumersService,
    private readonly workflow: ExternalWorkflowService,
  ) {}

  /** Starts the idempotent scheduled-publication poller used by the existing M4 pattern. */
  onModuleInit() {
    this.publicationTimer = setInterval(() => void this.publishDueAssessments(), 60_000);
    void this.publishDueAssessments();
  }
  /** Stops the scheduled-publication poller during application shutdown. */
  onModuleDestroy() {
    if (this.publicationTimer) clearInterval(this.publicationTimer);
  }

  /** Creates the assessment identity and its initial draft version atomically. */
  async create(dto: CreateAssessmentDto, actor: InternalPrincipal, requestId: string) {
    const assessment = await this.prisma.$transaction(async (tx) => {
      const item = await tx.assessment.create({
        data: {
          code: dto.code.trim(),
          title: dto.title.trim(),
          description: dto.description,
          assessmentType: dto.assessmentType,
          examId: dto.examId,
          examCycleId: dto.examCycleId,
          productKey: dto.productKey,
          scopeType: dto.scopeType ?? "EXAM",
          scopeId: dto.scopeId,
          createdBy: actor.id,
          updatedBy: actor.id,
        },
      });
      const version = await tx.assessmentVersion.create({ data: { assessmentId: item.id, versionNumber: 1, createdBy: actor.id } });
      await tx.assessment.update({ where: { id: item.id }, data: { currentDraftVersionId: version.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_CREATED,
          resourceType: "assessment",
          resourceId: item.id,
          requestId,
          result: "SUCCESS",
        },
        tx,
      );
      return tx.assessment.findUniqueOrThrow({ where: { id: item.id }, include: assessmentInclude });
    });
    return { data: assessment };
  }
  /** Lists active assessments with bounded pagination and common M5 filters. */
  async list(query: ListAssessmentsDto) {
    const page = query.page || 1,
      pageSize = Math.min(query.pageSize || 20, 100);
    const where: Prisma.AssessmentWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.assessmentType ? { assessmentType: query.assessmentType } : {}),
      ...(query.examId ? { examId: query.examId } : {}),
      ...(query.examCycleId ? { examCycleId: query.examCycleId } : {}),
      ...(query.search
        ? { OR: [{ title: { contains: query.search, mode: "insensitive" } }, { code: { contains: query.search, mode: "insensitive" } }] }
        : {}),
    };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.assessment.count({ where }),
      this.prisma.assessment.findMany({
        where,
        include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  }
  /** Loads an assessment and all configuration versions for authoring. */
  async get(id: string) {
    const data = await this.prisma.assessment.findFirst({ where: { id, deletedAt: null }, include: assessmentInclude });
    if (!data) throw new NotFoundException("Assessment not found");
    return { data };
  }
  /** Updates metadata only; configuration remains owned by version endpoints. */
  async update(id: string, dto: UpdateAssessmentDto, actor: InternalPrincipal, requestId: string) {
    await this.requireAssessment(id);
    const data = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.assessment.update({ where: { id }, data: { ...dto, updatedBy: actor.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_UPDATED,
          resourceType: "assessment",
          resourceId: id,
          requestId,
          result: "SUCCESS",
        },
        tx,
      );
      return saved;
    });
    return { data };
  }
  /** Soft-deletes draft metadata while preserving version records for future attempt integrity. */
  async remove(id: string, actor: InternalPrincipal, requestId: string) {
    const item = await this.requireAssessment(id);
    if (item.status !== "DRAFT") throw new ConflictException("Only draft assessments can be deleted");
    const data = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.assessment.update({ where: { id }, data: { deletedAt: new Date(), updatedBy: actor.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_DELETED,
          resourceType: "assessment",
          resourceId: id,
          requestId,
          result: "SUCCESS",
        },
        tx,
      );
      return deleted;
    });
    return { data };
  }
  /** Clones an existing configuration into a new draft version. */
  async createVersion(id: string, dto: CreateVersionDto, actor: InternalPrincipal, requestId: string) {
    await this.requireAssessment(id);
    const data = await this.prisma.$transaction(async (tx) => {
      const versions = await tx.assessmentVersion.findMany({
        where: { assessmentId: id },
        orderBy: { versionNumber: "desc" },
        take: 1,
        include: { sections: { include: { questions: true } } },
      });
      const source = dto.sourceVersionId
        ? await tx.assessmentVersion.findFirst({
            where: { id: dto.sourceVersionId, assessmentId: id },
            include: { sections: { include: { questions: true } } },
          })
        : versions[0];
      if (dto.sourceVersionId && !source) throw new NotFoundException("Source version not found");
      const number = (versions[0]?.versionNumber ?? 0) + 1;
      const version = await tx.assessmentVersion.create({
        data: {
          assessmentId: id,
          versionNumber: number,
          createdBy: actor.id,
          changeSummary: dto.changeSummary,
          ...(source
            ? {
                durationSeconds: source.durationSeconds,
                maxAttempts: source.maxAttempts,
                randomizeQuestions: source.randomizeQuestions,
                randomizeOptions: source.randomizeOptions,
                allowPause: source.allowPause,
                allowNavigation: source.allowNavigation,
                allowBackNavigation: source.allowBackNavigation,
                showResultImmediately: source.showResultImmediately,
                resultReleaseAt: source.resultReleaseAt,
                availableFrom: source.availableFrom,
                availableUntil: source.availableUntil,
              }
            : {}),
        },
      });
      if (source)
        for (const section of source.sections) {
          const copy = await tx.assessmentSection.create({
            data: {
              versionId: version.id,
              code: section.code,
              title: section.title,
              displayOrder: section.displayOrder,
              questionSelectionMode: section.questionSelectionMode,
              questionCount: section.questionCount,
              durationSeconds: section.durationSeconds,
              marksPerQuestion: section.marksPerQuestion,
              negativeMarksPerQuestion: section.negativeMarksPerQuestion,
              scoringMethod: section.scoringMethod,
              selectionFilters: section.selectionFilters as Prisma.InputJsonValue,
            },
          });
          for (const q of section.questions)
            await tx.assessmentQuestion.create({
              data: {
                sectionId: copy.id,
                questionId: q.questionId,
                questionVersionId: q.questionVersionId,
                languageCode: q.languageCode,
                displayOrder: q.displayOrder,
                marks: q.marks,
                negativeMarks: q.negativeMarks,
                contentSnapshot: q.contentSnapshot as Prisma.InputJsonValue,
                answerSnapshot: q.answerSnapshot as Prisma.InputJsonValue,
              },
            });
        }
      await tx.assessment.update({ where: { id }, data: { currentDraftVersionId: version.id, updatedBy: actor.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_VERSION_CREATED,
          resourceType: "assessment",
          resourceId: id,
          requestId,
          result: "SUCCESS",
          metadata: { version_id: version.id, version_number: number },
        },
        tx,
      );
      return version;
    });
    return { data };
  }
  /** Lists immutable version metadata newest-first. */
  async versions(id: string) {
    await this.requireAssessment(id);
    return { data: await this.prisma.assessmentVersion.findMany({ where: { assessmentId: id }, orderBy: { versionNumber: "desc" } }) };
  }
  /** Returns one version with section/question counts and configuration. */
  async getVersion(id: string, versionId: string) {
    const data = await this.prisma.assessmentVersion.findFirst({
      where: { id: versionId, assessmentId: id },
      include: { sections: { include: { _count: { select: { questions: true } } }, orderBy: { displayOrder: "asc" } } },
    });
    if (!data) throw new NotFoundException("Assessment version not found");
    return { data };
  }
  /** Updates settings only while the selected version is a draft. */
  async updateSettings(id: string, versionId: string, dto: SettingsDto, actor: InternalPrincipal, requestId: string) {
    const v = await this.requireDraftVersion(id, versionId);
    const from = dto.availableFrom ? new Date(dto.availableFrom) : v.availableFrom,
      until = dto.availableUntil ? new Date(dto.availableUntil) : v.availableUntil;
    if (from && until && until <= from) throw new UnprocessableEntityException("availableUntil must be later than availableFrom");
    const data = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.assessmentVersion.update({
        where: { id: versionId },
        data: {
          ...dto,
          ...(dto.resultReleaseAt ? { resultReleaseAt: new Date(dto.resultReleaseAt) } : {}),
          ...(dto.availableFrom ? { availableFrom: new Date(dto.availableFrom) } : {}),
          ...(dto.availableUntil ? { availableUntil: new Date(dto.availableUntil) } : {}),
        },
      });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_SETTINGS_UPDATED,
          resourceType: "assessment_version",
          resourceId: versionId,
          requestId,
          result: "SUCCESS",
        },
        tx,
      );
      return saved;
    });
    return { data };
  }
  /** Creates one section in a draft assessment version. */
  async createSection(id: string, versionId: string, dto: CreateSectionDto) {
    await this.requireDraftVersion(id, versionId);
    if (dto.marksPerQuestion !== undefined && dto.marksPerQuestion < 0)
      throw new UnprocessableEntityException("marksPerQuestion must be non-negative");
    if (dto.negativeMarksPerQuestion !== undefined && dto.negativeMarksPerQuestion < 0)
      throw new UnprocessableEntityException("negativeMarksPerQuestion must be non-negative");
    if ((dto.questionSelectionMode ?? "FIXED") === "RANDOM" && (!dto.questionCount || !dto.selectionFilters))
      throw new UnprocessableEntityException("RANDOM sections require questionCount and selectionFilters");
    const displayOrder = dto.displayOrder ?? (await this.prisma.assessmentSection.count({ where: { versionId } })) + 1;
    const data = await this.prisma.assessmentSection.create({
      data: {
        versionId,
        code: dto.code,
        title: dto.title,
        displayOrder,
        questionSelectionMode: dto.questionSelectionMode ?? "FIXED",
        questionCount: dto.questionCount,
        selectionFilters: dto.selectionFilters as Prisma.InputJsonValue | undefined,
        durationSeconds: dto.durationSeconds,
        marksPerQuestion: dto.marksPerQuestion,
        negativeMarksPerQuestion: dto.negativeMarksPerQuestion,
        scoringMethod: dto.scoringMethod ?? "STANDARD",
      },
    });
    return { data };
  }
  /** Lists sections in presentation order. */
  async sections(id: string, versionId: string) {
    await this.getVersionForLifecycle(id, versionId);
    return { data: await this.prisma.assessmentSection.findMany({ where: { versionId }, orderBy: { displayOrder: "asc" } }) };
  }
  /** Updates one draft section. */
  async updateSection(id: string, versionId: string, sectionId: string, dto: UpdateSectionDto) {
    await this.requireDraftVersion(id, versionId);
    const existing = await this.requireSection(versionId, sectionId);
    const mode = dto.questionSelectionMode ?? existing.questionSelectionMode;
    const count = dto.questionCount ?? existing.questionCount;
    const mappedCount = await this.prisma.assessmentQuestion.count({ where: { sectionId } });
    if (mode === "RANDOM" && mappedCount)
      throw new ConflictException("Remove fixed question mappings before switching the section to RANDOM selection");
    if (mode === "FIXED" && count !== null && count !== undefined && mappedCount > count)
      throw new UnprocessableEntityException("questionCount cannot be less than the existing fixed mappings");
    if (dto.marksPerQuestion !== undefined && dto.marksPerQuestion < 0)
      throw new UnprocessableEntityException("marksPerQuestion must be non-negative");
    if (dto.negativeMarksPerQuestion !== undefined && dto.negativeMarksPerQuestion < 0)
      throw new UnprocessableEntityException("negativeMarksPerQuestion must be non-negative");
    if (mode === "RANDOM" && (dto.questionSelectionMode === "RANDOM" || dto.questionCount !== undefined)) {
      const filters = dto.selectionFilters ?? existing.selectionFilters;
      if (!filters) throw new UnprocessableEntityException("RANDOM sections require selectionFilters");
      const pool = await this.questions.searchCandidates({ ...(filters as object), page: 1, pageSize: 1 });
      if (!count || pool.pagination.total < count)
        throw new UnprocessableEntityException("The eligible published question pool is smaller than questionCount");
    }
    return {
      data: await this.prisma.assessmentSection.update({
        where: { id: sectionId },
        data: {
          ...dto,
          selectionFilters: dto.selectionFilters ? (dto.selectionFilters as Prisma.InputJsonValue) : undefined,
        },
      }),
    };
  }
  /** Deletes a section from a draft version. */
  async removeSection(id: string, versionId: string, sectionId: string) {
    await this.requireDraftVersion(id, versionId);
    await this.requireSection(versionId, sectionId);
    await this.prisma.$transaction(async (tx) => {
      await tx.assessmentQuestion.deleteMany({ where: { sectionId } });
      await tx.assessmentSection.delete({ where: { id: sectionId } });
    });
    return { data: { id: sectionId, deleted: true } };
  }
  /** Reorders all sections atomically after validating a complete, duplicate-free ID list. */
  async reorderSections(id: string, versionId: string, sectionIds: string[]) {
    await this.requireDraftVersion(id, versionId);
    const sections = await this.prisma.assessmentSection.findMany({ where: { versionId }, select: { id: true } });
    if (
      sections.length !== sectionIds.length ||
      new Set(sectionIds).size !== sectionIds.length ||
      sections.some((s) => !sectionIds.includes(s.id))
    )
      throw new UnprocessableEntityException("sectionIds must include every section exactly once");
    await this.prisma.$transaction(async (tx) => {
      for (const [i, sectionId] of sectionIds.entries())
        await tx.assessmentSection.update({ where: { id: sectionId }, data: { displayOrder: sections.length + i + 1 } });
      for (const [i, sectionId] of sectionIds.entries())
        await tx.assessmentSection.update({ where: { id: sectionId }, data: { displayOrder: i + 1 } });
    });
    return this.sections(id, versionId);
  }
  /** Adds pinned published M4 questions and keeps answer keys in a separate protected snapshot. */
  async addQuestions(id: string, versionId: string, sectionId: string, dto: AddQuestionsDto) {
    await this.requireDraftVersion(id, versionId);
    const section = await this.requireSection(versionId, sectionId);
    const current = await this.prisma.assessmentQuestion.count({ where: { sectionId } });
    const existing = await this.prisma.assessmentQuestion.findMany({ where: { sectionId }, select: { questionVersionId: true } });
    const submittedVersionIds = dto.questions.map((item) => item.questionVersionId);
    if (
      new Set(submittedVersionIds).size !== submittedVersionIds.length ||
      submittedVersionIds.some((versionId) => existing.some((item) => item.questionVersionId === versionId))
    )
      throw new ConflictException("A question version can only be mapped once per section");
    if (section.questionSelectionMode !== "FIXED")
      throw new ConflictException("Fixed question mappings cannot be added to a RANDOM section");
    if (section.questionCount !== null && current + dto.questions.length > section.questionCount)
      throw new UnprocessableEntityException("Question mappings exceed the configured section question count");
    const data = [];
    for (const [index, ref] of dto.questions.entries()) {
      const result = await this.questions.version(ref.questionId, ref.questionVersionId);
      const q = result.data as unknown as Record<string, unknown>;
      const languages = q.languages as Array<Record<string, unknown>>;
      const language = languages?.find((l) => l.languageCode === ref.languageCode || l.language_code === ref.languageCode);
      if (!language) throw new UnprocessableEntityException(`Question ${ref.questionId} has no ${ref.languageCode} translation`);
      const answers = language.answer ?? language.answerJson;
      if (!answers || typeof answers !== "object")
        throw new UnprocessableEntityException(`Published question ${ref.questionId} has no usable answer snapshot`);
      const content = { ...language };
      delete content.answer;
      delete content.answerJson;
      const saved = await this.prisma.assessmentQuestion.create({
        data: {
          sectionId,
          questionId: ref.questionId,
          questionVersionId: ref.questionVersionId,
          languageCode: ref.languageCode,
          displayOrder: current + index + 1,
          marks: section.marksPerQuestion ?? (q.defaultMarks as Prisma.Decimal | undefined),
          negativeMarks: section.negativeMarksPerQuestion ?? (q.defaultNegativeMarks as Prisma.Decimal | undefined),
          contentSnapshot: content as Prisma.InputJsonValue,
          answerSnapshot: answers as Prisma.InputJsonValue,
        },
      });
      await this.questions.registerUsage({
        question_id: ref.questionId,
        version_id: ref.questionVersionId,
        consumer_module: "ASSESSMENT",
        consumer_object_id: id,
        consumer_object_type: "ASSESSMENT",
      });
      data.push(saved);
    }
    return {
      data: data.map((question) => {
        const safe: Record<string, unknown> = { ...question };
        delete safe.answerSnapshot;
        return safe;
      }),
    };
  }
  /** Lists pinned questions without exposing protected answer snapshots. */
  async listQuestions(id: string, versionId: string, sectionId: string) {
    await this.requireSection(versionId, sectionId);
    const data = await this.prisma.assessmentQuestion.findMany({ where: { sectionId }, orderBy: { displayOrder: "asc" } });
    return {
      data: data.map((question) => {
        const safe: Record<string, unknown> = { ...question };
        delete safe.answerSnapshot;
        return safe;
      }),
    };
  }
  /** Updates grading values/order for a pinned question in a draft. */
  async updateQuestion(id: string, versionId: string, sectionId: string, questionId: string, dto: UpdateAssessmentQuestionDto) {
    await this.requireDraftVersion(id, versionId);
    await this.requireSection(versionId, sectionId);
    const data = await this.prisma.assessmentQuestion.updateMany({ where: { id: questionId, sectionId }, data: dto });
    if (!data.count) throw new NotFoundException("Assessment question not found");
    return { data: await this.listQuestions(id, versionId, sectionId) };
  }
  /** Removes a pinned question from a draft section. */
  async removeQuestion(id: string, versionId: string, sectionId: string, questionId: string) {
    await this.requireDraftVersion(id, versionId);
    await this.requireSection(versionId, sectionId);
    const result = await this.prisma.assessmentQuestion.deleteMany({ where: { id: questionId, sectionId } });
    if (!result.count) throw new NotFoundException("Assessment question not found");
    return { data: { id: questionId, deleted: true } };
  }
  /** Configures random question selection criteria for a draft section. */
  async setRandomSelection(id: string, versionId: string, sectionId: string, dto: RandomSelectionDto) {
    await this.requireDraftVersion(id, versionId);
    await this.requireSection(versionId, sectionId);
    const fixedMappings = await this.prisma.assessmentQuestion.count({ where: { sectionId } });
    if (fixedMappings) throw new ConflictException("Remove fixed question mappings before switching the section to RANDOM selection");
    const candidates = await this.questions.searchCandidates({ ...(dto.filters as object), page: 1, pageSize: 1 });
    if (candidates.pagination.total < dto.questionCount)
      throw new UnprocessableEntityException("The eligible published question pool is smaller than questionCount");
    return {
      data: await this.prisma.assessmentSection.update({
        where: { id: sectionId },
        data: { questionSelectionMode: "RANDOM", questionCount: dto.questionCount, selectionFilters: dto.filters as Prisma.InputJsonValue },
      }),
    };
  }
  /** Finds eligible published M4 content through its consumer adapter, never M4 tables directly. */
  async questionCandidates(id: string, versionId: string, query: QuestionCandidatesDto) {
    await this.requireDraftVersion(id, versionId);
    return this.questions.searchCandidates(query);
  }
  /** Samples a question pool for review without persisting selections. */
  async randomizePreview(id: string, versionId: string, sectionId: string, count: number, filters: QuestionCandidatesDto) {
    await this.requireDraftVersion(id, versionId);
    await this.requireSection(versionId, sectionId);
    const pool = await this.questions.searchCandidates({ ...filters, page: 1, pageSize: 100 });
    if (pool.pagination.total < count)
      throw new UnprocessableEntityException("Requested preview count exceeds the eligible published question pool");
    const candidates = [...pool.data];
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    if (candidates.length < count)
      throw new UnprocessableEntityException("The candidate page is too small for this preview; narrow the filters or page size");
    return { data: candidates.slice(0, count), preview: true, persisted: false, poolSize: pool.pagination.total };
  }
  /** Validates that a draft is complete enough to submit or publish, grouping findings by section. */
  async validateVersion(id: string, versionId: string, actor?: InternalPrincipal, requestId = "assessment-validation") {
    const version = await this.getVersionForLifecycle(id, versionId);
    const errors: Array<{ code: string; message: string; sectionId?: string }> = [];
    const warnings: Array<{ code: string; message: string; sectionId?: string }> = [];
    if (!version.durationSeconds || version.durationSeconds <= 0)
      errors.push({ code: "DURATION_REQUIRED", message: "A positive assessment duration is required." });
    if (!version.maxAttempts || version.maxAttempts <= 0)
      errors.push({ code: "MAX_ATTEMPTS_REQUIRED", message: "A positive maximum attempt count is required." });
    if (version.availableFrom && version.availableUntil && version.availableUntil <= version.availableFrom)
      errors.push({ code: "INVALID_AVAILABILITY_WINDOW", message: "Availability end must be later than availability start." });
    if (!version.sections.length) errors.push({ code: "SECTION_REQUIRED", message: "At least one section is required." });
    let totalQuestions = 0;
    let totalMarks = 0;
    for (const section of version.sections) {
      const sectionErrors: typeof errors = [];
      if (section.questionSelectionMode === "FIXED") {
        if (!section.questions.length)
          sectionErrors.push({
            code: "QUESTIONS_REQUIRED",
            message: "A fixed-selection section must contain questions.",
            sectionId: section.id,
          });
        if (section.questionCount && section.questions.length !== section.questionCount)
          sectionErrors.push({
            code: "QUESTION_COUNT_MISMATCH",
            message: "Mapped question count must match the configured section count.",
            sectionId: section.id,
          });
      } else {
        if (!section.questionCount || !section.selectionFilters)
          sectionErrors.push({
            code: "RANDOM_SELECTION_INCOMPLETE",
            message: "Random selection requires a question count and filters.",
            sectionId: section.id,
          });
        else {
          const pool = await this.questions.searchCandidates({ ...(section.selectionFilters as object), page: 1, pageSize: 1 });
          if (pool.pagination.total < section.questionCount)
            sectionErrors.push({
              code: "QUESTION_POOL_TOO_SMALL",
              message: "Eligible published questions do not satisfy the configured random selection count.",
              sectionId: section.id,
            });
        }
      }
      if (section.marksPerQuestion === null || Number(section.marksPerQuestion) < 0)
        sectionErrors.push({
          code: "MARKS_REQUIRED",
          message: "Section marks must be configured and non-negative.",
          sectionId: section.id,
        });
      if (section.negativeMarksPerQuestion !== null && Number(section.negativeMarksPerQuestion) < 0)
        sectionErrors.push({ code: "NEGATIVE_MARKS_INVALID", message: "Negative marks cannot be less than zero.", sectionId: section.id });
      errors.push(...sectionErrors);
      totalQuestions += section.questionSelectionMode === "FIXED" ? section.questions.length : (section.questionCount ?? 0);
      totalMarks +=
        (section.questionSelectionMode === "FIXED" ? section.questions.length : (section.questionCount ?? 0)) *
        Number(section.marksPerQuestion ?? 0);
      if (!section.durationSeconds && !version.durationSeconds)
        warnings.push({ code: "SECTION_DURATION_UNSET", message: "Section has no duration override.", sectionId: section.id });
    }
    const result = {
      data: {
        assessmentId: id,
        versionId,
        valid: errors.length === 0,
        errors,
        warnings,
        sectionFindings: version.sections.map((section) => ({
          sectionId: section.id,
          errors: errors.filter((finding) => finding.sectionId === section.id),
          warnings: warnings.filter((finding) => finding.sectionId === section.id),
        })),
        totals: { sections: version.sections.length, questions: totalQuestions, marks: totalMarks },
      },
    };
    if (actor)
      await this.audit.record({
        actorUserId: actor.id,
        action: AuditAction.ASSESSMENT_VALIDATED,
        resourceType: "assessment_version",
        resourceId: versionId,
        requestId,
        result: result.data.valid ? "SUCCESS" : "FAILURE",
        metadata: { valid: result.data.valid, error_count: errors.length, warning_count: warnings.length },
      });
    return result;
  }
  /** Returns a learner-safe preview without answer snapshots or attempt creation. */
  async previewVersion(id: string, versionId: string) {
    const version = await this.getVersionForLifecycle(id, versionId);
    return {
      data: {
        assessment: {
          id: version.assessment.id,
          code: version.assessment.code,
          title: version.assessment.title,
          assessmentType: version.assessment.assessmentType,
        },
        version: {
          id: version.id,
          versionNumber: version.versionNumber,
          durationSeconds: version.durationSeconds,
          allowPause: version.allowPause,
          allowNavigation: version.allowNavigation,
          allowBackNavigation: version.allowBackNavigation,
        },
        sections: version.sections.map((section) => ({
          id: section.id,
          code: section.code,
          title: section.title,
          displayOrder: section.displayOrder,
          questions: section.questions.map((question) => {
            const safe: Record<string, unknown> = { ...question };
            delete safe.answerSnapshot;
            return safe;
          }),
        })),
        preview: true,
        createsAttempt: false,
      },
    };
  }
  /** Submits a valid draft version through the shared M3 external-resource workflow. */
  async submitReview(id: string, versionId: string, dto: SubmitAssessmentReviewDto, actor: InternalPrincipal, requestId: string) {
    const validation = await this.validateVersion(id, versionId);
    if (!validation.data.valid)
      throw new UnprocessableEntityException({
        code: "ASSESSMENT_VALIDATION_FAILED",
        message: "The assessment version is not ready for review.",
        details: validation.data.errors,
      });
    const version = await this.requireDraftVersion(id, versionId);
    const workflowResult = await this.workflow.submit({
      resourceType: "ASSESSMENT_VERSION",
      resourceId: versionId,
      workflowType: "ASSESSMENT_REVIEW",
      actorUserId: actor.id,
      comments: dto.comments,
      requestId,
    });
    const workflow = workflowResult.data;
    const data = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.assessmentVersion.updateMany({
        where: { id: version.id, assessmentId: id, status: { in: ["DRAFT", "CHANGES_REQUESTED"] } },
        data: { status: "IN_REVIEW", workflowReferenceId: workflow.id, submittedAt: new Date() },
      });
      if (changed.count !== 1) throw new ConflictException("Assessment version changed while review submission was starting");
      await tx.assessment.update({ where: { id }, data: { status: "IN_REVIEW", updatedBy: actor.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_REVIEW_SUBMITTED,
          resourceType: "assessment_version",
          resourceId: versionId,
          requestId,
          result: "SUCCESS",
          metadata: { workflow_id: workflow.id, comments: dto.comments ?? null },
        },
        tx,
      );
      return { assessmentId: id, versionId, status: "IN_REVIEW", workflowId: workflow.id };
    });
    return { data };
  }
  /** Applies an M3 reviewer decision and mirrors the resulting lifecycle state in M5. */
  async workflowAction(id: string, versionId: string, dto: AssessmentWorkflowActionDto, actor: InternalPrincipal, requestId: string) {
    // The controller guard admits authenticated assessment operators; this check separates reviewer and approver authority by action.
    const requiredPermission = dto.action === "APPROVE" ? "assessment.approve" : "assessment.review";
    if (!actor.permissions.includes(requiredPermission))
      throw new ForbiddenException(`Permission ${requiredPermission} is required for this workflow action`);
    if (dto.action !== "APPROVE" && !dto.comments?.trim())
      throw new UnprocessableEntityException("Comments are required when requesting changes or rejecting a version");
    const version = await this.getVersionForLifecycle(id, versionId);
    if (version.status !== "IN_REVIEW" || !version.workflowReferenceId)
      throw new ConflictException("Only a version currently in review can receive a workflow decision");
    const nextStatus = dto.action === "APPROVE" ? "APPROVED" : dto.action === "REQUEST_CHANGES" ? "CHANGES_REQUESTED" : "REJECTED";
    await this.workflow.decide("ASSESSMENT_VERSION", versionId, nextStatus, actor.id, dto.comments, requestId);
    const data = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.assessmentVersion.updateMany({
        where: { id: versionId, assessmentId: id, status: "IN_REVIEW", workflowReferenceId: version.workflowReferenceId },
        data: { status: nextStatus, ...(dto.action === "APPROVE" ? { approvedAt: new Date() } : {}) },
      });
      if (changed.count !== 1) throw new ConflictException("Assessment version changed while the workflow decision was being recorded");
      const saved = await tx.assessmentVersion.findUniqueOrThrow({ where: { id: versionId } });
      await tx.assessment.update({ where: { id }, data: { status: nextStatus, updatedBy: actor.id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_REVIEW_DECIDED,
          resourceType: "assessment_version",
          resourceId: versionId,
          requestId,
          result: "SUCCESS",
          metadata: { action: dto.action, comments: dto.comments ?? null, workflow_id: version.workflowReferenceId },
        },
        tx,
      );
      return saved;
    });
    return { data };
  }
  /** Publishes an approved version now or records it for scheduled promotion. */
  async publish(id: string, versionId: string, dto: PublishAssessmentDto, actor: InternalPrincipal, requestId: string) {
    // Publication requires an approved, still-valid immutable version. A future schedule is stored for the idempotent poller.
    const version = await this.getVersionForLifecycle(id, versionId);
    if (version.assessment.status === "ARCHIVED") throw new ConflictException("Archived assessments cannot be published");
    if (version.status !== "APPROVED") throw new ConflictException("Only an approved assessment version can be published");
    const validation = await this.validateVersion(id, versionId);
    if (!validation.data.valid)
      throw new UnprocessableEntityException({
        code: "ASSESSMENT_VALIDATION_FAILED",
        message: "The assessment version is not ready to publish.",
        details: validation.data.errors,
      });
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt <= new Date()) throw new UnprocessableEntityException("scheduledAt must be in the future");
    const publication = await this.prisma.$transaction(async (tx) => {
      const nextVersionStatus = scheduledAt ? "SCHEDULED" : "PUBLISHED";
      const changed = await tx.assessmentVersion.updateMany({
        where: { id: versionId, assessmentId: id, status: "APPROVED" },
        data: { status: nextVersionStatus, ...(!scheduledAt ? { publishedAt: new Date() } : {}) },
      });
      if (changed.count !== 1) throw new ConflictException("Only an approved version can be published or scheduled");
      const record = await tx.assessmentPublication.create({
        data: {
          assessmentId: id,
          versionId,
          status: scheduledAt ? "SCHEDULED" : "PUBLISHED",
          scheduledAt,
          publishedAt: scheduledAt ? null : new Date(),
          publishedBy: actor.id,
        },
      });
      if (scheduledAt) {
        await tx.assessment.update({
          where: { id },
          data: { status: version.assessment.currentPublishedVersionId ? "PUBLISHED" : "SCHEDULED", updatedBy: actor.id },
        });
      } else {
        await this.promotePublishedVersion(tx, id, versionId, actor.id);
      }
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: scheduledAt ? AuditAction.ASSESSMENT_PUBLICATION_SCHEDULED : AuditAction.ASSESSMENT_PUBLISHED,
          resourceType: "assessment_version",
          resourceId: versionId,
          requestId,
          result: "SUCCESS",
          metadata: { publication_id: record.id, scheduled_at: scheduledAt?.toISOString() ?? null },
        },
        tx,
      );
      return record;
    });
    return { data: publication };
  }
  /** Archives an assessment and cancels scheduled publications without deleting attempt/result history. */
  async archive(id: string, actor: InternalPrincipal, requestId: string, reason?: string) {
    // Archiving preserves assessment/version history and cancels pending scheduled publications.
    const assessment = await this.requireAssessment(id);
    if (assessment.status === "ARCHIVED") throw new ConflictException("Assessment is already archived");
    const data = await this.prisma.$transaction(async (tx) => {
      const scheduledVersions = await tx.assessmentPublication.findMany({
        where: { assessmentId: id, status: "SCHEDULED" },
        select: { versionId: true },
      });
      await tx.assessmentPublication.updateMany({ where: { assessmentId: id, status: "SCHEDULED" }, data: { status: "CANCELLED" } });
      if (scheduledVersions.length)
        await tx.assessmentVersion.updateMany({
          where: { id: { in: scheduledVersions.map((item) => item.versionId) }, status: "SCHEDULED" },
          data: { status: "APPROVED" },
        });
      const changed = await tx.assessment.updateMany({
        where: { id, deletedAt: null, status: { not: "ARCHIVED" } },
        data: { status: "ARCHIVED", updatedBy: actor.id },
      });
      if (changed.count !== 1) throw new ConflictException("Assessment was archived or deleted while the archive was being recorded");
      const saved = await tx.assessment.findUniqueOrThrow({ where: { id } });
      await this.audit.record(
        {
          actorUserId: actor.id,
          action: AuditAction.ASSESSMENT_ARCHIVED,
          resourceType: "assessment",
          resourceId: id,
          requestId,
          result: "SUCCESS",
          metadata: { reason: reason?.trim() || null },
        },
        tx,
      );
      return saved;
    });
    return { data };
  }
  private async getVersionForLifecycle(id: string, versionId: string) {
    const version = await this.prisma.assessmentVersion.findFirst({
      where: { id: versionId, assessmentId: id },
      include: {
        assessment: true,
        sections: { orderBy: { displayOrder: "asc" }, include: { questions: { orderBy: { displayOrder: "asc" } } } },
      },
    });
    if (!version || version.assessment.deletedAt) throw new NotFoundException("Assessment version not found");
    return version;
  }
  private async promotePublishedVersion(tx: Prisma.TransactionClient, assessmentId: string, versionId: string, actorId: string) {
    const assessment = await tx.assessment.findUniqueOrThrow({ where: { id: assessmentId } });
    if (assessment.currentPublishedVersionId && assessment.currentPublishedVersionId !== versionId)
      await tx.assessmentVersion.update({ where: { id: assessment.currentPublishedVersionId }, data: { status: "SUPERSEDED" } });
    await tx.assessmentVersion.update({ where: { id: versionId }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await tx.assessment.update({
      where: { id: assessmentId },
      data: { status: "PUBLISHED", currentPublishedVersionId: versionId, currentDraftVersionId: null, updatedBy: actorId },
    });
  }
  /** Promotes due publications with a conditional claim so multiple app instances remain idempotent. */
  private async publishDueAssessments() {
    try {
      const due = await this.prisma.assessmentPublication.findMany({
        where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
        take: 100,
      });
      for (const publication of due) {
        const validation = await this.validateVersion(publication.assessmentId, publication.versionId);
        if (!validation.data.valid) {
          await this.prisma.assessmentPublication.updateMany({
            where: { id: publication.id, status: "SCHEDULED" },
            data: { status: "FAILED" },
          });
          continue;
        }
        await this.prisma.$transaction(async (tx) => {
          const claimed = await tx.assessmentPublication.updateMany({
            where: { id: publication.id, status: "SCHEDULED", scheduledAt: { lte: new Date() } },
            data: { status: "PUBLISHED", publishedAt: new Date() },
          });
          if (!claimed.count) return;
          await this.promotePublishedVersion(tx, publication.assessmentId, publication.versionId, publication.publishedBy);
          await this.audit.record(
            {
              actorUserId: publication.publishedBy,
              action: AuditAction.ASSESSMENT_PUBLISHED,
              resourceType: "assessment_version",
              resourceId: publication.versionId,
              requestId: "assessment-publication-scheduler",
              result: "SUCCESS",
              metadata: { scheduled: true, publication_id: publication.id },
            },
            tx,
          );
        });
      }
    } catch (error) {
      this.logger.error(`Scheduled assessment publication failed: ${String(error)}`);
    }
  }
  private async requireAssessment(id: string) {
    const item = await this.prisma.assessment.findFirst({ where: { id, deletedAt: null } });
    if (!item) throw new NotFoundException("Assessment not found");
    return item;
  }
  private async requireDraftVersion(id: string, versionId: string) {
    const version = await this.prisma.assessmentVersion.findFirst({ where: { id: versionId, assessmentId: id } });
    if (!version) throw new NotFoundException("Assessment version not found");
    if (version.status !== "DRAFT" && version.status !== "CHANGES_REQUESTED")
      throw new ConflictException("Only draft or changes-requested assessment versions can be edited");
    return version;
  }
  private async requireSection(versionId: string, sectionId: string) {
    const section = await this.prisma.assessmentSection.findFirst({ where: { id: sectionId, versionId } });
    if (!section) throw new NotFoundException("Assessment section not found");
    return section;
  }
}
