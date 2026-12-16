import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { RegisterQuestionUsageDto } from "./consumers.dto";

const include = { languages: true, classifications: true, mediaReferences: true };

/** Resolves published question versions and tracks downstream product usage. */
@Injectable()
export class QuestionConsumersService {
  constructor(private readonly prisma: PrismaService) {}
  async current(questionId: string) {
    const question = await this.prisma.questionBankQuestion.findFirst({
      where: { id: questionId, status: "PUBLISHED", deletedAt: null, currentPublishedVersionId: { not: null } },
      include: { versions: { where: { status: "PUBLISHED" }, include } },
    });
    const version = question?.versions.find((item) => item.id === question.currentPublishedVersionId);
    if (!version) throw new NotFoundException({ code: "PUBLISHED_QUESTION_NOT_FOUND", message: "No published question is available." });
    return { data: version };
  }
  async version(questionId: string, versionId: string) {
    const version = await this.prisma.questionBankVersion.findFirst({
      where: { id: versionId, questionId, publications: { some: { publicationStatus: { in: ["PUBLISHED", "RETIRED"] } } } },
      include,
    });
    if (!version)
      throw new NotFoundException({
        code: "PUBLISHED_QUESTION_VERSION_NOT_FOUND",
        message: "The published historical version was not found.",
      });
    return { data: version };
  }
  async bulkResolve(references: { question_id: string; version_id: string }[]) {
    return {
      data: await Promise.all(
        references.map((reference) => this.version(reference.question_id, reference.version_id).then((result) => result.data)),
      ),
    };
  }
  /** Provides eligible published question versions to downstream assessment composition. */
  async searchPublishedCandidates(query: {
    query?: string;
    question_type?: string;
    difficulty?: string;
    language_code?: string;
    exam_id?: string;
    exam_cycle_id?: string;
    subject_id?: string;
    topic_id?: string;
    chapter_id?: string;
    year?: number;
    tag?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, query.page ?? 1),
      limit = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const versionWhere = {
      status: "PUBLISHED",
      ...(query.question_type ? { questionType: query.question_type } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.year ? { questionYear: query.year } : {}),
      ...(query.tag ? { tagMappings: { some: { tag: { name: { contains: query.tag, mode: "insensitive" as const } } } } } : {}),
      ...(query.language_code ? { languages: { some: { languageCode: query.language_code } } } : {}),
      ...(query.exam_id || query.exam_cycle_id || query.subject_id || query.topic_id || query.chapter_id
        ? {
            classifications: {
              some: {
                ...(query.exam_id ? { examId: query.exam_id } : {}),
                ...(query.exam_cycle_id ? { examCycleId: query.exam_cycle_id } : {}),
                ...(query.subject_id ? { subjectId: query.subject_id } : {}),
                ...(query.topic_id ? { topicId: query.topic_id } : {}),
                ...(query.chapter_id ? { chapterId: query.chapter_id } : {}),
              },
            },
          }
        : {}),
    };
    const where = {
      status: "PUBLISHED",
      deletedAt: null,
      currentPublishedVersionId: { not: null },
      versions: { some: versionWhere },
      ...(query.query
        ? {
            OR: [
              { questionCode: { contains: query.query.trim(), mode: "insensitive" as const } },
              {
                versions: {
                  some: { ...versionWhere, languages: { some: { stem: { path: ["text"], string_contains: query.query.trim() } } } },
                },
              },
            ],
          }
        : {}),
    };
    const [total, records] = await Promise.all([
      this.prisma.questionBankQuestion.count({ where }),
      this.prisma.questionBankQuestion.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: { versions: { where: versionWhere, include } },
      }),
    ]);
    const data = records
      .map((record) => {
        const version = record.versions.find((item) => item.id === record.currentPublishedVersionId);
        if (!version) return null;
        return {
          question_id: record.id,
          question_code: record.questionCode,
          version_id: version.id,
          question_type: version.questionType,
          difficulty: version.difficulty,
          default_language: version.defaultLanguage,
          languages: version.languages.map((language) => {
            const safe: Record<string, unknown> = { ...language };
            delete safe.answer;
            delete safe.explanation;
            delete safe.solution;
            return safe;
          }),
          classifications: version.classifications,
        };
      })
      .filter(Boolean);
    return { data, pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } };
  }
  async registerUsage(dto: RegisterQuestionUsageDto) {
    await this.version(dto.question_id, dto.version_id);
    const usage = await this.prisma.questionBankUsage.upsert({
      where: {
        questionVersionId_consumerModule_consumerObjectId_consumerObjectType: {
          questionVersionId: dto.version_id,
          consumerModule: dto.consumer_module,
          consumerObjectId: dto.consumer_object_id,
          consumerObjectType: dto.consumer_object_type,
        },
      },
      create: {
        questionId: dto.question_id,
        questionVersionId: dto.version_id,
        consumerModule: dto.consumer_module,
        consumerObjectId: dto.consumer_object_id,
        consumerObjectType: dto.consumer_object_type,
      },
      update: { usageStatus: "ACTIVE", lastReferencedAt: new Date() },
    });
    return { data: usage };
  }
  async usage(questionId: string) {
    const question = await this.prisma.questionBankQuestion.findFirst({ where: { id: questionId, deletedAt: null } });
    if (!question) throw new NotFoundException({ code: "QUESTION_NOT_FOUND", message: "The question was not found." });
    return { data: await this.prisma.questionBankUsage.findMany({ where: { questionId }, orderBy: { lastReferencedAt: "desc" } }) };
  }
}
