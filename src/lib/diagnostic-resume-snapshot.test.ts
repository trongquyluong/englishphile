import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  outsideAttempt: vi.fn(),
  outsideQuestions: vi.fn(),
  insideAttempt: vi.fn(),
  insideQuestions: vi.fn(),
  insideProblems: vi.fn(),
  rubrics: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: mocks.transaction,
  diagnosticAttempt: { findFirst: mocks.outsideAttempt },
  question: { findMany: mocks.outsideQuestions },
} }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));

import { getDiagnosticQuestionsForAttempt } from "@/lib/diagnostic";

const stamp = new Date("2026-01-01T00:00:00Z");
const attempt = { id: "attempt-synthetic", status: "IN_PROGRESS", startedAt: stamp,
  completedAt: null, score: null, total: null, estimatedLevel: null, createdAt: stamp, updatedAt: stamp,
  recommendationJson: { questionIds: ["q1"] } };
const safeQuestion = { id: "q1", problemId: "p1", type: "MCQ", skillType: "MULTIPLE_CHOICE",
  difficulty: "B2", prompt: "Synthetic prompt", passage: null, options: [{ id: "A", text: "Synthetic" }],
  rootWord: null, keyword: null, targetSentence: null, lineNumber: null, metadata: null,
  orderIndex: 0, problem: { title: "Synthetic problem" } };
const safeParent = { id: "p1", skillType: "MULTIPLE_CHOICE", questionType: "MCQ", questions: [safeQuestion] };
const section = { id: "use-of-english-core", title: "Synthetic section", description: "", scored: true,
  optional: false, targetCount: 1, questionIds: ["q1"] };

describe("diagnostic resume consistent snapshot", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.outsideAttempt.mockRejectedValue(new Error("unexpected outside attempt read"));
    mocks.outsideQuestions.mockRejectedValue(new Error("unexpected outside question read"));
    mocks.insideAttempt.mockResolvedValue(attempt);
    mocks.insideQuestions.mockImplementation(async (query) => query.select?.problem?.select?.title
      ? [safeQuestion] : [{ id: "q1", problemId: "p1" }]);
    mocks.insideProblems.mockResolvedValue([safeParent]);
    mocks.rubrics.mockResolvedValue(new Map());
    mocks.transaction.mockImplementation(async (callback) => callback({
      diagnosticAttempt: { findFirst: mocks.insideAttempt },
      question: { findMany: mocks.insideQuestions },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.insideProblems) },
    }));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("reads owned attempt, safety and rendered rows in one repeatable-read snapshot", async () => {
    const result = await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic");
    expect(result?.questions.map((item) => item.id)).toEqual(["q1"]);
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
    expect(mocks.insideAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "attempt-synthetic", userId: "owner-synthetic" } }));
    expect(mocks.outsideAttempt).not.toHaveBeenCalled();
    expect(mocks.outsideQuestions).not.toHaveBeenCalled();
    expect(mocks.rubrics).toHaveBeenCalledWith(["q1"], expect.objectContaining({ question: expect.anything() }));
  });

  it("fails closed when the exact rendered row is Listening despite a safe boundary read", async () => {
    mocks.insideQuestions.mockImplementation(async (query) => query.select?.problem?.select?.title
      ? [{ ...safeQuestion, skillType: "LISTENING", type: "LISTENING_MCQ" }] : [{ id: "q1", problemId: "p1" }]);
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic")).toBeNull();
    expect(mocks.rubrics).not.toHaveBeenCalled();
  });

  it("fails closed rather than shortening a snapshot when a rendered row disappears", async () => {
    mocks.insideQuestions.mockImplementation(async (query) => query.select?.problem?.select?.title
      ? [] : [{ id: "q1", problemId: "p1" }]);
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic")).toBeNull();
  });

  it("rejects duplicate recorded IDs instead of accepting an incomplete set", async () => {
    mocks.insideAttempt.mockResolvedValue({ ...attempt, recommendationJson: { questionIds: ["q1", "q1"] } });
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic")).toBeNull();
  });

  it("rejects malformed recorded IDs instead of dropping them during sanitization", async () => {
    mocks.insideAttempt.mockResolvedValue({ ...attempt, recommendationJson: { questionIds: ["q1", 7] } });
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic")).toBeNull();
    expect(mocks.insideQuestions).not.toHaveBeenCalled();
  });

  it.each([
    ["omitted", [{ ...section, questionIds: [] }]],
    ["duplicate", [{ ...section, questionIds: ["q1", "q1"] }]],
    ["extra", [{ ...section, questionIds: ["q1", "q2"] }]],
    ["malformed ID", [{ ...section, questionIds: ["q1", 7] }]],
    ["unknown section", [section, { ...section, id: "unknown", questionIds: [] }]],
    ["duplicate section", [section, { ...section, questionIds: [] }]],
    ["non-array sections", "invalid"],
  ])("rejects %s sections instead of hiding or repeating questions", async (_case, sections) => {
    mocks.insideAttempt.mockResolvedValue({ ...attempt, recommendationJson: { questionIds: ["q1"], sections } });
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic")).toBeNull();
  });

  it.each(["0", "1"])("keeps a complete section partition when Listening is %s", async (enabled) => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", enabled);
    mocks.insideAttempt.mockResolvedValue({ ...attempt, recommendationJson: { questionIds: ["q1"], sections: [section] } });
    const result = await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic");
    expect(result?.sections.flatMap((item) => item.questionIds)).toEqual(["q1"]);
  });

  it("rebuilds an absent legacy section list from the complete rendered question set", async () => {
    const result = await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic");
    expect(result?.sections.flatMap((item) => item.questionIds)).toEqual(["q1"]);
  });

  it("preserves enabled-mode Listening while still requiring the exact snapshot", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.insideQuestions.mockResolvedValue([{ ...safeQuestion, skillType: "LISTENING", type: "LISTENING_MCQ" }]);
    const result = await getDiagnosticQuestionsForAttempt("attempt-synthetic", "owner-synthetic");
    expect(result?.questions.map((item) => item.id)).toEqual(["q1"]);
    expect(mocks.insideProblems).not.toHaveBeenCalled();
  });

  it("returns null for an unowned or missing attempt without reading questions", async () => {
    mocks.insideAttempt.mockResolvedValue(null);
    expect(await getDiagnosticQuestionsForAttempt("attempt-synthetic", "other-synthetic")).toBeNull();
    expect(mocks.insideQuestions).not.toHaveBeenCalled();
  });
});
