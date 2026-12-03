import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";

const mocks = vi.hoisted(() => ({ attempt: vi.fn(), questions: vi.fn(), problems: vi.fn(), transaction: vi.fn(), dto: vi.fn(), rubrics: vi.fn(), claim: vi.fn(), score: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", async () => {
  const { emulateProblemAvailabilityQuery: adapt } = await import("@/lib/listening-learner-test-support");
  return { prisma: { diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions },
    problem: { findMany: adapt(mocks.problems) }, $transaction: mocks.transaction } };
});
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: {}, normalizeLearnerOptions: vi.fn(), toLearnerQuestionDTO: mocks.dto }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/answer-checking", () => ({ checkQuestionAnswer: mocks.score, getAcceptedAnswers: vi.fn(), normalizeAnswer: vi.fn() }));
vi.mock("@/lib/diagnostic-scoring", () => ({ calculateDiagnosticScore: (results: Array<{ isCorrect: boolean | null }>) => ({ score: results.filter((result) => result.isCorrect === true).length, total: results.filter((result) => result.isCorrect !== null).length, estimatedLevel: "B2", skillBreakdown: [], topicBreakdown: [], weakAreas: [] }), diagnosticLevelExplanation: vi.fn(), skillStatusLabel: vi.fn() }));
import { getDiagnosticQuestionsForAttempt, getLearnerDiagnosticResult, scoreDiagnosticAttempt } from "@/lib/diagnostic";

const now = new Date("2026-01-01T00:00:00Z");
const syntheticKey = "synthetic-diagnostic-proof-key";
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, child]) => [key, canonical(child)]));
  return value;
}
function signedAttempt() {
  const recommendationJson = { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] };
  const attempt = { id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
    score: 1, total: 1, estimatedLevel: "B2", skillBreakdownJson: [], topicBreakdownJson: [], recommendationJson };
  const payload = { attemptId: "a1", userId: "u1", status: attempt.status, completedAt: now.toISOString(),
    startedAt: now.toISOString(), createdAt: now.toISOString(), updatedAt: now.toISOString(), score: 1, total: 1,
    estimatedLevel: "B2", skillBreakdownJson: [], topicBreakdownJson: [], recommendationJson };
  const signature = createHmac("sha256", syntheticKey).update("englishphile:diagnostic-safety:v1\0").update(JSON.stringify(canonical(payload))).digest("base64url");
  return { ...attempt, recommendationJson: { ...recommendationJson, listeningSafetyProof: { version: 1, signature } } };
}
// The production presentation select always returns this nullable JSON field.
const row = { id: "q1", problemId: "p1", type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2", metadata: null, problem: {
  diagnosticWeight: 1, problemTopics: [], skillType: "MULTIPLE_CHOICE", questionType: "MCQ",
  questions: [{ id: "q1", skillType: "MULTIPLE_CHOICE", type: "MCQ", metadata: null }],
} };

function useResumeTransaction() {
  mocks.transaction.mockImplementation(async (callback) => callback({
    diagnosticAttempt: { findFirst: mocks.attempt },
    question: { findMany: mocks.questions },
    problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) },
  }));
}

describe("diagnostic attempt Listening boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    vi.stubEnv("SESSION_SECRET", syntheticKey);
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
    useResumeTransaction();
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeNull();
    expect(mocks.dto).not.toHaveBeenCalled();
  });

  it("refuses to score an existing unsafe attempt before its transaction", async () => {
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("keeps safe active attempts usable while disabled", async () => {
    useResumeTransaction();
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }]);
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeTruthy();
    expect(mocks.dto).toHaveBeenCalledOnce();
  });

  it("allows existing Listening attempts when learner access is enabled", async () => {
    useResumeTransaction();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await expect(getDiagnosticQuestionsForAttempt("a1", "u1")).resolves.toBeTruthy();
    expect(mocks.problems).not.toHaveBeenCalled();
  });

  it("rechecks current content inside the scoring transaction before claiming the attempt", async () => {
    mocks.problems.mockResolvedValueOnce([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }])
      .mockResolvedValueOnce([{ id: "p1", skillType: "LISTENING", questionType: "LISTENING_MCQ", questions: [] }]);
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) }, diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim } }));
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
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
    }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.score).toHaveBeenCalledWith(current, "x");
    expect(mocks.claim).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ score: 0, total: 1 }) }));
    expect(Object.hasOwn(mocks.claim.mock.calls[0][0].data.recommendationJson, "listeningSafetyProof")).toBe(true);
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("does not claim an attempt if a recorded question disappears before scoring", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.transaction.mockImplementation(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue([]) },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
    }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    expect(mocks.claim).not.toHaveBeenCalled();
  });

  it("hides a completed historical result whose recorded question belonged to Listening", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "LISTENING", difficulty: "B2", isCorrect: true }] } });
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("keeps a signed safe completed result visible even after current content is deleted", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue(signedAttempt());
    mocks.questions.mockResolvedValue([]);
    mocks.problems.mockResolvedValue([]);
    const result = await getLearnerDiagnosticResult("a1", "u1");
    expect(result).toMatchObject({ id: "a1" });
    expect(result).not.toHaveProperty("listeningSafetyProof");
    expect(JSON.stringify(result)).not.toContain(signedAttempt().recommendationJson.listeningSafetyProof.signature);
  });

  it("fails closed for unsigned archived history even if current rows appear safe", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockImplementation(async (query) => query.where.contentStatus ? [] : [{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it.each(["deleted sibling", "same-millisecond edit", "preserved timestamp"])("does not infer safety from an unsigned %s", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    const { listeningSafetyProof: _proof, ...legacy } = signedAttempt().recommendationJson;
    void _proof;
    mocks.attempt.mockResolvedValue({ ...signedAttempt(), recommendationJson: legacy });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("rejects a signed result if a displayed score or owner is changed", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    mocks.attempt.mockResolvedValue({ ...signedAttempt(), score: 0 });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
    mocks.attempt.mockResolvedValue(signedAttempt());
    await expect(getLearnerDiagnosticResult("a1", "other")).resolves.toBeNull();
  });

  it.each(["startedAt", "createdAt", "updatedAt"] as const)("rejects a signed result if its %s summary is changed", async (field) => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    mocks.attempt.mockResolvedValue({ ...signedAttempt(), [field]: new Date(now.getTime() + 1) });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it.each([
    ["status", { status: "NEEDS_REVIEW" }],
    ["completion time", { completedAt: new Date(now.getTime() + 1) }],
    ["total", { total: 2 }],
    ["level", { estimatedLevel: "C1" }],
    ["skill summary", { skillBreakdownJson: [{ skillType: "READING", correct: 0 }] }],
    ["topic summary", { topicBreakdownJson: [{ topicId: "other" }] }],
  ])("rejects a signed result if its %s changes", async (_field, change) => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    mocks.attempt.mockResolvedValue({ ...signedAttempt(), ...change });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("fails closed when the proof key has changed", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    mocks.attempt.mockResolvedValue(signedAttempt());
    vi.stubEnv("SESSION_SECRET", "different-synthetic-proof-key");
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("rejects a signed result if recorded classification or proof version changes", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt } }));
    const attempt = signedAttempt();
    mocks.attempt.mockResolvedValue({ ...attempt, recommendationJson: { ...attempt.recommendationJson, results: [{ ...attempt.recommendationJson.results[0], skillType: "LISTENING" }] } });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
    mocks.attempt.mockResolvedValue({ ...attempt, recommendationJson: { ...attempt.recommendationJson, listeningSafetyProof: { ...attempt.recommendationJson.listeningSafetyProof, version: 2 } } });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("creates a non-disclosing proof only after the disabled-mode safety check and can verify it on result read", async () => {
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] }]);
    mocks.claim.mockResolvedValue({ count: 0 });
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) }, diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim } }));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).rejects.toThrow();
    const data = mocks.claim.mock.calls[0][0].data;
    expect(data.recommendationJson.listeningSafetyProof).toMatchObject({ version: 1, signature: expect.stringMatching(/^[A-Za-z0-9_-]+$/) });
    expect(Object.keys(data.recommendationJson.listeningSafetyProof).sort()).toEqual(["signature", "version"]);
    mocks.attempt.mockResolvedValue({ id: "a1", startedAt: now, createdAt: now, updatedAt: now, ...data });
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toMatchObject({ id: "a1" });
  });

  it("retains an enabled-mode safe result after Listening is disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const safe = { ...row, skillType: "READING", type: "READING_MCQ", problem: { ...row.problem, skillType: "READING", questionType: "READING_MCQ",
      questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null }] } };
    mocks.questions.mockResolvedValue([safe]);
    mocks.claim.mockResolvedValue({ count: 1 });
    const tx = { question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems), findFirst: vi.fn().mockResolvedValue(null) },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
      learningRecommendation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      userProblemStatus: { findMany: vi.fn().mockResolvedValue([]) } };
    mocks.transaction.mockImplementation(async (callback) => callback(tx));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).resolves.toBeUndefined();
    const data = mocks.claim.mock.calls[0][0].data;
    expect(data.recommendationJson).toHaveProperty("listeningSafetyProof");
    mocks.attempt.mockResolvedValue({ id: "a1", startedAt: now, createdAt: now, ...data });
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toMatchObject({ id: "a1" });
  });

  it.each([
    ["Listening", "LISTENING", "LISTENING_MCQ"],
    ["mixed sibling", "READING", "READING_MCQ"],
  ])("allows enabled %s completion without issuing a safety proof", async (_label, skillType, type) => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const unsafe = { ...row, skillType, type, problem: { ...row.problem, skillType, questionType: type,
      questions: [{ id: "q1", skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null }] } };
    mocks.questions.mockResolvedValue([unsafe]);
    mocks.claim.mockResolvedValue({ count: 1 });
    const tx = { question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems), findFirst: vi.fn().mockResolvedValue(null) },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
      learningRecommendation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      userProblemStatus: { findMany: vi.fn().mockResolvedValue([]) } };
    mocks.transaction.mockImplementation(async (callback) => callback(tx));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).resolves.toBeUndefined();
    const data = mocks.claim.mock.calls[0][0].data;
    expect(data.recommendationJson).not.toHaveProperty("listeningSafetyProof");
  });

  it("does not sign an enabled result if selected and sibling classifications disagree", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const unsafe = { ...row, skillType: "LISTENING", type: "LISTENING_MCQ" };
    mocks.questions.mockResolvedValue([unsafe]);
    mocks.claim.mockResolvedValue({ count: 1 });
    const tx = { question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems), findFirst: vi.fn().mockResolvedValue(null) },
      diagnosticAttempt: { findFirst: mocks.attempt, updateMany: mocks.claim },
      learningRecommendation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      userProblemStatus: { findMany: vi.fn().mockResolvedValue([]) } };
    mocks.transaction.mockImplementation(async (callback) => callback(tx));
    await expect(scoreDiagnosticAttempt("a1", "u1", { q1: "x" })).resolves.toBeUndefined();
    expect(Object.hasOwn(mocks.claim.mock.calls[0][0].data.recommendationJson, "listeningSafetyProof")).toBe(false);
  });

  it.each(["deleted", "mismatched parent", "mixed Listening"])("hides an ambiguous %s historical result", async (kind) => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue(kind === "deleted" ? [] : [{ id: "q1", problemId: kind === "mismatched parent" ? "p2" : "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: kind === "mixed Listening" ? [{ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null, updatedAt: now }] : [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("hides history if current content changed after completion", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: new Date(now.getTime() + 1) }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: now, questions: [] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("does not infer historic safety when a parent was archived after completion", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
    mocks.attempt.mockResolvedValue({ id: "a1", status: "COMPLETED", startedAt: now, completedAt: now, createdAt: now, updatedAt: now,
      recommendationJson: { questionIds: ["q1"], results: [{ questionId: "q1", problemId: "p1", skillType: "READING", difficulty: "B2", isCorrect: true }] } });
    mocks.questions.mockResolvedValue([{ id: "q1", problemId: "p1", skillType: "READING", updatedAt: now }]);
    mocks.problems.mockResolvedValue([{ id: "p1", skillType: "READING", questionType: "READING_MCQ", updatedAt: new Date(now.getTime() + 1), questions: [{ id: "q1", skillType: "READING", type: "READING_MCQ", metadata: null, updatedAt: now }] }]);
    await expect(getLearnerDiagnosticResult("a1", "u1")).resolves.toBeNull();
  });

  it("fails closed for incomplete historical metadata while disabled", async () => {
    mocks.transaction.mockImplementation(async (callback) => callback({ diagnosticAttempt: { findFirst: mocks.attempt }, question: { findMany: mocks.questions }, problem: { findMany: emulateProblemAvailabilityQuery(mocks.problems) } }));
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
