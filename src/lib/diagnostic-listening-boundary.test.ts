import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ attempt: vi.fn(), questions: vi.fn(), problems: vi.fn(), transaction: vi.fn(), dto: vi.fn(), rubrics: vi.fn(), claim: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions },
  problem: { findMany: mocks.problems }, $transaction: mocks.transaction,
} }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: {}, normalizeLearnerOptions: vi.fn(), toLearnerQuestionDTO: mocks.dto }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/answer-checking", () => ({ checkQuestionAnswer: () => ({ isCorrect: true }), getAcceptedAnswers: vi.fn(), normalizeAnswer: vi.fn() }));
vi.mock("@/lib/diagnostic-scoring", () => ({ calculateDiagnosticScore: () => ({ score: 1, total: 1, estimatedLevel: "B2", skillBreakdown: [], topicBreakdown: [] }), diagnosticLevelExplanation: vi.fn(), skillStatusLabel: vi.fn() }));
import { getDiagnosticQuestionsForAttempt, scoreDiagnosticAttempt } from "@/lib/diagnostic";

const now = new Date("2026-01-01T00:00:00Z");
const row = { id: "q1", problemId: "p1", type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2", problem: { diagnosticWeight: 1, problemTopics: [] } };

describe("diagnostic attempt Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.attempt.mockResolvedValue({ id: "a1", status: "IN_PROGRESS", startedAt: now, completedAt: null, createdAt: now, updatedAt: now, recommendationJson: { questionIds: ["q1"] } });
    mocks.questions.mockResolvedValue([row]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "LISTENING", questionType: "LISTENING_MCQ", questions: [] }]);
    mocks.transaction.mockRejectedValue(new Error("transaction reached"));
    mocks.dto.mockReturnValue({ id: "q1" });
    mocks.rubrics.mockResolvedValue(new Map());
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("refuses to resume an existing unsafe attempt without silently shortening it", async () => {
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeNull();
    expect(mocks.dto).not.toHaveBeenCalled();
  });

  it("refuses to score an existing unsafe attempt before its transaction", async () => {
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("keeps safe active attempts usable while disabled", async () => {
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }]);
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeTruthy();
    expect(mocks.dto).toHaveBeenCalledOnce();
  });

  it("allows existing Listening attempts when learner access is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeTruthy();
    expect(mocks.problems).not.toHaveBeenCalled();
  });

  it("rechecks current content inside the scoring transaction before claiming the attempt", async () => {
    mocks.problems.mockResolvedValueOnce([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }])
      .mockResolvedValueOnce([{ id: "p1", skillType: "LISTENING", questionType: "LISTENING_MCQ", questions: [] }]);
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.questions }, problem: { findMany: mocks.problems }, diagnosticAttempt: { updateMany: mocks.claim } }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.claim).not.toHaveBeenCalled();
  });
});
