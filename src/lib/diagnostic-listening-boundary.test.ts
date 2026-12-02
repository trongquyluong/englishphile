import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ attempt: vi.fn(), questions: vi.fn(), problems: vi.fn(), transaction: vi.fn(), dto: vi.fn(), rubrics: vi.fn(), claim: vi.fn(), score: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions },
  problem: { findMany: mocks.problems }, $transaction: mocks.transaction,
} }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: {}, normalizeLearnerOptions: vi.fn(), toLearnerQuestionDTO: mocks.dto }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/answer-checking", () => ({ checkQuestionAnswer: mocks.score, getAcceptedAnswers: vi.fn(), normalizeAnswer: vi.fn() }));
vi.mock("@/lib/diagnostic-scoring", () => ({ calculateDiagnosticScore: (results: Array<{ isCorrect: boolean | null }>) => ({ score: results.filter((result) => result.isCorrect === true).length, total: results.filter((result) => result.isCorrect !== null).length, estimatedLevel: "B2", skillBreakdown: [], topicBreakdown: [] }), diagnosticLevelExplanation: vi.fn(), skillStatusLabel: vi.fn() }));
import { getDiagnosticQuestionsForAttempt, getLearnerDiagnosticResult, scoreDiagnosticAttempt } from "@/lib/diagnostic";

const now = new Date("2026-01-01T00:00:00Z");
const row = { id: "q1", problemId: "p1", type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2", problem: { diagnosticWeight: 1, problemTopics: [] } };

describe("diagnostic attempt Listening boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.attempt.mockResolvedValue({ id: "a1", status: "IN_PROGRESS", startedAt: now, completedAt: null, createdAt: now, updatedAt: now, recommendationJson: { questionIds: ["q1"] } });
    mocks.questions.mockResolvedValue([row]);
    mocks.score.mockReturnValue({ isCorrect: true });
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
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.questions }, problem: { findMany: mocks.problems }, diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim } }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("scores the current question inside the serializable transaction instead of stale pre-transaction data", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const current = { ...row, answer: { correctOptionId: "B" } };
    mocks.claim.mockResolvedValue({ count: 0 });
    mocks.score.mockReturnValue({ isCorrect: false });
    mocks.transaction.mockImplementation(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue([current]) },
      problem: { findMany: mocks.problems },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
    }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.score).toHaveBeenCalledWith(current, "x");
    expect(mocks.claim).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ score: 0, total: 1 }) }));
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("does not claim an attempt if a recorded question disappears before scoring", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.transaction.mockImplementation(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue([]) },
      problem: { findMany: mocks.problems },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
    }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("hides a completed historical result whose recorded question belonged to Listening", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "LISTENING", difficulty: "B2", isCorrect: true }] } });
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("keeps a verified non-Listening completed result visible", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toMatchObject({ id: "a1" });
  });

  it("preserves an archived non-Listening result with complete matching historical classification", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockImplementation(async (query) => query.where.contentStatus ? [] : [{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toMatchObject({ id: "a1" });
  });

  it.each(["deleted", "mismatched parent", "mixed Listening"])("hides an ambiguous %s historical result", async (kind) => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue(kind === "deleted" ? [] : [{ id: "q1", problemId: kind === "mismatched parent" ? "p2" : "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: kind === "mixed Listening" ? [{ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null, updatedAt: now }] : [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("hides history if current content changed after completion", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: new Date(now.getTime() + 1) }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("does not infer historic safety when a parent was archived after completion", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: new Date(now.getTime() + 1), questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("fails closed for incomplete historical metadata while disabled", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: mocks.problems } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now, recommendationJson: { questionIds: ["q1"] } });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("keeps historical Listening results visible when the mode is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now, recommendationJson: { questionIds: ["q1"], results: [] } });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toMatchObject({ id: "a1" });
  });
});
