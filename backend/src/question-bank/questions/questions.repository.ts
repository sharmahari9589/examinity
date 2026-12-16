import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";

export const questionDetailInclude = {
  versions: {
    orderBy: { versionNumber: "desc" as const },
    include: { languages: { orderBy: { languageCode: "asc" as const } }, classifications: { orderBy: { createdAt: "asc" as const } } },
  },
};

@Injectable()
export class QuestionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findDetail(id: string) {
    return this.prisma.questionBankQuestion.findFirst({ where: { id, deletedAt: null }, include: questionDetailInclude });
  }
}
