import { ConflictException, ForbiddenException, UnprocessableEntityException } from "@nestjs/common";
import { describe, expect, jest, test } from "@jest/globals";
import { AssessmentService } from "./assessment.service";

function makeService() {
  const prisma = {
    assessment: { findFirst: jest.fn(), update: jest.fn(), findUniqueOrThrow: jest.fn() },
    assessmentVersion: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    assessmentSection: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    assessmentQuestion: { count: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(async (callback: (tx: unknown) => unknown) =>
      typeof callback === "function" ? callback(prisma) : Promise.all(callback as Promise<unknown>[]),
    ),
  };
  const audit = { record: jest.fn() };
  const consumers = { version: jest.fn(), searchCandidates: jest.fn() };
  const workflow = { submit: jest.fn(), decide: jest.fn() };
  return { service: new AssessmentService(prisma as never, audit as never, consumers as never, workflow as never), prisma };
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
    await expect(service.updateSettings("assessment-id", "version-id", {}, { id: "actor" } as never, "request")).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  test("allows a reviewer-returned version to be corrected", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({
      id: "version-id",
      status: "CHANGES_REQUESTED",
      availableFrom: null,
      availableUntil: null,
    } as never);
    prisma.assessmentVersion.update.mockResolvedValue({ id: "version-id", status: "CHANGES_REQUESTED" } as never);
    const result = await service.updateSettings(
      "assessment-id",
      "version-id",
      { durationSeconds: 900 },
      { id: "editor" } as never,
      "request",
    );
    expect(result.data.status).toBe("CHANGES_REQUESTED");
  });

  test("requires section reorder payload to contain each section exactly once", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "DRAFT" } as never);
    prisma.assessmentSection.findFirst.mockResolvedValue({
      id: "section-id",
      questionSelectionMode: "FIXED",
      questionCount: null,
    } as never);
    prisma.assessmentSection.findMany.mockResolvedValue([{ id: "section-a" }, { id: "section-b" }] as never);
    await expect(service.reorderSections("assessment-id", "version-id", ["section-a", "section-a"])).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });

  test("rejects an availability window that ends before it starts", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({
      id: "version-id",
      status: "DRAFT",
      availableFrom: null,
      availableUntil: null,
    } as never);
    await expect(
      service.updateSettings(
        "assessment-id",
        "version-id",
        { availableFrom: "2026-12-20T00:00:00Z", availableUntil: "2026-12-19T00:00:00Z" },
        { id: "actor" } as never,
        "request",
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  test("rejects repeated question versions before creating fixed mappings", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "DRAFT" } as never);
    prisma.assessmentSection.findFirst.mockResolvedValue({ id: "section-id" } as never);
    prisma.assessmentSection.findMany.mockResolvedValue([] as never);
    prisma.assessmentQuestion.count.mockResolvedValue(0 as never);
    prisma.assessmentQuestion.findMany.mockResolvedValue([] as never);
    const ref = { questionId: "question-id", questionVersionId: "question-version-id", languageCode: "en-IN" };
    await expect(service.addQuestions("assessment-id", "version-id", "section-id", { questions: [ref, ref] })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.assessmentQuestion.create).not.toHaveBeenCalled();
  });

  test("rejects random selection when the published candidate pool is too small", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({ id: "version-id", status: "DRAFT" } as never);
    prisma.assessmentSection.findFirst.mockResolvedValue({ id: "section-id" } as never);
    prisma.assessmentSection.findMany.mockResolvedValue([] as never);
    prisma.assessmentQuestion.count.mockResolvedValue(0 as never);
    const consumers = (service as unknown as { questions: { searchCandidates: ReturnType<typeof jest.fn> } }).questions;
    consumers.searchCandidates.mockResolvedValue({ data: [], pagination: { total: 1 } });
    await expect(
      service.setRandomSelection("assessment-id", "version-id", "section-id", { mode: "RANDOM", questionCount: 3 }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  test("does not expose answer snapshots in learner preview", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({
      id: "version-id",
      versionNumber: 1,
      durationSeconds: 600,
      allowPause: false,
      allowNavigation: true,
      allowBackNavigation: true,
      assessment: { id: "assessment-id", code: "A1", title: "Sample", assessmentType: "MOCK" },
      sections: [
        {
          id: "section-id",
          code: "S1",
          title: "Section",
          displayOrder: 1,
          questions: [{ id: "mapping-id", contentSnapshot: { stem: "Q" }, answerSnapshot: { correct: "A" } }],
        },
      ],
    } as never);
    const result = await service.previewVersion("assessment-id", "version-id");
    expect(result.data.sections[0].questions[0]).not.toHaveProperty("answerSnapshot");
    expect(result.data.createsAttempt).toBe(false);
  });

  test("requires the approval permission for an approve action", async () => {
    const { service } = makeService();
    await expect(
      service.workflowAction(
        "assessment-id",
        "version-id",
        { action: "APPROVE" },
        { id: "actor", permissions: ["assessment.review"] } as never,
        "request",
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  test("allows a reviewer to request changes without approval permission", async () => {
    const { service, prisma } = makeService();
    prisma.assessmentVersion.findFirst.mockResolvedValue({
      id: "version-id",
      status: "IN_REVIEW",
      workflowReferenceId: "workflow-id",
      assessment: { id: "assessment-id" },
    } as never);
    const workflow = (service as unknown as { workflow: { decide: ReturnType<typeof jest.fn> } }).workflow;
    workflow.decide.mockResolvedValue({ data: { id: "workflow-id" } });
    prisma.assessmentVersion.updateMany.mockResolvedValue({ count: 1 } as never);
    prisma.assessmentVersion.findUniqueOrThrow.mockResolvedValue({ id: "version-id", status: "CHANGES_REQUESTED" } as never);
    prisma.assessment.update.mockResolvedValue({ id: "assessment-id", status: "CHANGES_REQUESTED" } as never);
    const result = await service.workflowAction(
      "assessment-id",
      "version-id",
      { action: "REQUEST_CHANGES", comments: "Please revise" },
      { id: "reviewer", permissions: ["assessment.review"] } as never,
      "request",
    );
    expect(result.data.status).toBe("CHANGES_REQUESTED");
    expect(workflow.decide).toHaveBeenCalledWith(
      "ASSESSMENT_VERSION",
      "version-id",
      "CHANGES_REQUESTED",
      "reviewer",
      "Please revise",
      "request",
    );
  });
});
