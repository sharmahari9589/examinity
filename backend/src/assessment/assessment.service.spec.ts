import { ConflictException, UnprocessableEntityException } from "@nestjs/common";
import { describe, expect, jest, test } from "@jest/globals";
import { AssessmentService } from "./assessment.service";

function makeService() {
  const prisma = {
    assessment: { findFirst: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    assessmentVersion: { findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    assessmentSection: { findMany: jest.fn(), count: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(async (callback: (tx: unknown) => unknown) => typeof callback === "function" ? callback(prisma) : Promise.all(callback as Promise<unknown>[])),
  };
  const audit = { record: jest.fn() };
  const consumers = { version: jest.fn() };
  return { service: new AssessmentService(prisma as never, audit as never, consumers as never), prisma };
}

describe("AssessmentService Day 1/2 rules", () => {
  test("rejects metadata operations for a missing assessment", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findFirst.mockResolvedValue(null as never);
    await expect(service.get("assessment-id")).rejects.toThrow("Assessment not found");
  });

  test("prevents deletion unless assessment is a draft", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findFirst.mockResolvedValue({ id: "assessment-id", status: "PUBLISHED" } as never);
    await expect(service.remove("assessment-id", { id: "actor" } as never, "request")).rejects.toBeInstanceOf(ConflictException);
  });

  test("does not allow changes to a published version", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "PUBLISHED" } as never);
    await expect(service.updateSettings("assessment-id", "version-id", {}, { id: "actor" } as never, "request")).rejects.toBeInstanceOf(ConflictException);
  });

  test("requires section reorder payload to contain each section exactly once", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "DRAFT" } as never);
    prisma.assessmentSection.findMany.mockResolvedValue([{ id: "section-a" }, { id: "section-b" }] as never);
    await expect(service.reorderSections("assessment-id", "version-id", ["section-a", "section-a"])).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  test("rejects an availability window that ends before it starts", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "DRAFT", availableFrom: null, availableUntil: null } as never);
    await expect(service.updateSettings("assessment-id", "version-id", { availableFrom: "2026-12-20T00:00:00Z", availableUntil: "2026-12-19T00:00:00Z" }, { id: "actor" } as never, "request")).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});

