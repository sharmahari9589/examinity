import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import type { Prisma } from "../../generated/prisma/client";
import type { InternalPrincipal } from "../../auth/auth0.guard";
import { UpdateQuestionBankConfigurationDto } from "./configuration.dto";

const defaults: Record<string, Record<string, unknown>> = {
  "qbm.languages": { enabled: ["en-IN", "hi-IN"] },
  "qbm.option_limits": { minimum_mcq_options: 2, maximum_mcq_options: 6 },
  "qbm.marks_rules": { default_marks: 1, default_negative_marks: 0 },
  "qbm.duplicate_detection": { exact_match_enabled: true, similarity_warning_enabled: true },
  "qbm.import_limits": { maximum_rows: 10000, formats: ["CSV", "XLSX", "JSON"] },
  "qbm.publication_rules": { self_approval_enabled: false, direct_draft_publication_enabled: false },
  "qbm.review_rules": { assignment_required: true },
  "qbm.search_settings": { default_page_size: 25, maximum_page_size: 100 },
};

/** Reads and updates QBM settings through the shared platform configuration store. */
@Injectable()
export class QuestionBankConfigurationService {
  constructor(private readonly prisma: PrismaService) {}
  async list() {
    const rows = await this.prisma.configuration.findMany({ where: { configKey: { startsWith: "qbm." } }, orderBy: { configKey: "asc" } });
    const existing = new Map(rows.map((row) => [row.configKey, row]));
    return {
      data: Object.entries(defaults).map(([key, value]) => ({
        key,
        value: existing.get(key)?.valueJson ?? value,
        version: existing.get(key)?.version ?? 0,
      })),
    };
  }
  async update(dto: UpdateQuestionBankConfigurationDto, actor: InternalPrincipal) {
    const row = await this.prisma.configuration.upsert({
      where: { configKey: dto.key },
      create: {
        configKey: dto.key,
        settingName: dto.key,
        category: "QUESTION_BANK",
        valueJson: dto.value as Prisma.InputJsonValue,
        valueType: "OBJECT",
        description: dto.reason ?? null,
        isSensitive: false,
        isEditable: true,
        status: "ACTIVE",
        updatedBy: actor.id,
      },
      update: {
        valueJson: dto.value as Prisma.InputJsonValue,
        description: dto.reason ?? undefined,
        updatedBy: actor.id,
        version: { increment: 1 },
      },
    });
    return { data: { key: row.configKey, value: row.valueJson, version: row.version } };
  }
}
