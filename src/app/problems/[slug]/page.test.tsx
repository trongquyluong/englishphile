import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const mocks = vi.hoisted(() => ({ user: vi.fn(), findProblem: vi.fn(), findHistory: vi.fn(), findSafetyQuestions: vi.fn(), transaction: vi.fn(), toDTO: vi.fn(), rubrics: vi.fn(), getSubmissionResult: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => true }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-test-key" }));
vi.mock("@/lib/prisma", () => ({ prisma: { problem: { findUnique: mocks.findProblem }, question: { findMany: mocks.findSafetyQuestions }, submission: { findMany: mocks.findHistory }, $transaction: mocks.transaction } }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: { id: true }, toLearnerProblemDTO: mocks.toDTO }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/learner-submission-review", () => ({ getLearnerSubmissionResult: mocks.getSubmissionResult }));
import ProblemDetailPage from "@/app/problems/[slug]/page";

describe("problem page admin question scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.mockResolvedValue({ id: "synthetic-admin" });
    mocks.findHistory.mockResolvedValue([]);
    mocks.findSafetyQuestions.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (callback) => callback({ problem: { findUnique: mocks.findProblem }, question: { findMany: mocks.findSafetyQuestions } }));
    mocks.rubrics.mockResolvedValue(new Map());
    mocks.getSubmissionResult.mockResolvedValue(null);
    mocks.toDTO.mockImplementation((value) => value);
  });
  it("renders only published questions on a published problem even for an admin", async () => {
    const updatedAt = new Date("2026-01-01T00:00:00.000Z");
    mocks.findProblem.mockResolvedValue({ contentStatus: "PUBLISHED", skillType: "READING", questionType: "READING_MCQ", questions: [{ id: "published", skillType: "READING", type: "READING_MCQ", metadata: null, contentStatus: "PUBLISHED", updatedAt }, { id: "draft", skillType: "READING", type: "READING_MCQ", metadata: null, contentStatus: "DRAFT", updatedAt }] });
    const tree = await ProblemDetailPage({ params: Promise.resolve({ slug: "example" }) });
    expect(mocks.toDTO.mock.calls[0][0].questions.map((question: { id: string }) => question.id)).toEqual(["published"]);
    const children = tree.props.children as Array<{ props: { questionSetVersion?: string } }>;
    expect(children[1].props.questionSetVersion).toBe(createHmac("sha256", "synthetic-test-key").update("englishphile:question-revision:v1\0").update(JSON.stringify([["published", updatedAt.toISOString()]])).digest("hex"));
  });
  it("keeps non-published admin problem as a non-persisting preview", async () => {
    mocks.findProblem.mockResolvedValue({ contentStatus: "DRAFT", skillType: "READING", questionType: "READING_MCQ", questions: [{ id: "draft", skillType: "READING", type: "READING_MCQ", metadata: null, contentStatus: "DRAFT", updatedAt: new Date("2026-01-01T00:00:00.000Z") }] });
    const tree = await ProblemDetailPage({ params: Promise.resolve({ slug: "example" }) });
    const children = tree.props.children as Array<{ props: { previewMode?: boolean } }>;
    expect(children[1].props.previewMode).toBe(true);
    expect(mocks.toDTO.mock.calls[0][0].questions).toHaveLength(1);
  });
  it("loads an owned saved submission when requested by query parameter on a published problem", async () => {
    const savedResult = {
      submissionId: "sub-own-1",
      status: "ACCEPTED",
      score: 1,
      total: 1,
      answers: [{ questionId: "published", isCorrect: true, feedback: "Chính xác.", explanation: "Lời giải." }],
      listeningTranscripts: [],
    };
    mocks.getSubmissionResult.mockResolvedValueOnce(savedResult);
    mocks.findProblem.mockResolvedValue({
      id: "prob-1",
      contentStatus: "PUBLISHED",
      skillType: "READING",
      questionType: "READING_MCQ",
      questions: [{ id: "published", skillType: "READING", type: "READING_MCQ", metadata: null, contentStatus: "PUBLISHED", updatedAt: new Date("2026-01-01T00:00:00.000Z") }],
    });
    const tree = await ProblemDetailPage({
      params: Promise.resolve({ slug: "example" }),
      searchParams: Promise.resolve({ submission: "sub-own-1" }),
    });
    expect(mocks.getSubmissionResult).toHaveBeenCalledWith({
      practiceReview: true,
      submissionId: "sub-own-1",
      userId: "synthetic-admin",
      problemId: "prob-1",
    });
    const children = tree.props.children as Array<{ props: { initialResult?: unknown } }>;
    expect(children[1].props.initialResult).toEqual(savedResult);
  });
});
