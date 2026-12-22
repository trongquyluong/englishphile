import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-key" }));
const fixtureRevision = "fixture-rendered";
function renderedVersion(...ids: string[]) {
  return practiceQuestionSetVersion(ids.map(id => ({ id, reviewRevision: fixtureRevision })), "synthetic-key");
}

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  validateRequestOrigin: vi.fn(),
  checkConfiguredRateLimit: vi.fn(),
  findQuestions: vi.fn(),
  createSubmission: vi.fn(),
  findProblemStatus: vi.fn(),
  findPublishedQuestions: vi.fn(),
  upsertProblemStatus: vi.fn(),
  checkQuestionAnswer: vi.fn(),
  getSubmissionStatus: vi.fn(),
  getProblemStatusFromSubmission: vi.fn(),
  transaction: vi.fn(),
  boundaryProblems: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.validateRequestOrigin,
  getOriginErrorMessage: () => "Nguồn yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: mocks.checkConfiguredRateLimit,
  RATE_LIMITS: { RANDOM_PRACTICE: (userId: string) => ({ key: `random:${userId}` }) },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    question: { findMany: mocks.findQuestions },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/lib/answer-checking", async (original) => ({
  ...await original<typeof import("@/lib/answer-checking")>(),
  checkQuestionAnswer: mocks.checkQuestionAnswer,
  getSubmissionStatus: mocks.getSubmissionStatus,
  getProblemStatusFromSubmission: mocks.getProblemStatusFromSubmission,
}));

import { POST } from "@/app/api/practice/random/route";

describe("random-practice route Phase 1D-A runtime regressions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.boundaryProblems.mockImplementation(async (query: { where: { AND: [{ id: { in: string[] } }] } }) => query.where.AND[0].id.in.map((id) => ({ id, skillType: "READING", questionType: "READING_MCQ", questions: [] })));
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1", role: "STUDENT" });
    mocks.checkConfiguredRateLimit.mockResolvedValue({ status: "allowed" });
    mocks.findQuestions.mockResolvedValue([{
      id: "arbitrary-published-question",
      type: "SHORT_ANSWER",
      problemId: "problem-1",
      orderIndex: 0,
      reviewRevision: fixtureRevision,
      contentStatus: "PUBLISHED",
    }]);
    mocks.checkQuestionAnswer.mockReturnValue({
      isCorrect: false,
      feedback: "H10_RANDOM_EXPLANATION_SENTINEL",
      correctAnswer: "H10_RANDOM_CANONICAL_SENTINEL",
    });
    mocks.getSubmissionStatus.mockReturnValue("WRONG_ANSWER");
    mocks.getProblemStatusFromSubmission.mockReturnValue("ATTEMPTED");
    mocks.findPublishedQuestions.mockResolvedValue([{ id: "arbitrary-published-question", problemId: "problem-1" }]);
    mocks.createSubmission.mockResolvedValue({ id: "submission-1" });
    mocks.findProblemStatus.mockResolvedValue(null);
    mocks.upsertProblemStatus.mockResolvedValue({ id: "progress-1" });
    mocks.transaction.mockImplementation(async (callback) => callback({
      submission: { create: mocks.createSubmission },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
      question: { findMany: (query: { select?: unknown }) => query.select ? mocks.findPublishedQuestions(query) : mocks.findQuestions(query).then((rows: Record<string, unknown>[]) => rows.map(row => ({ reviewRevision: fixtureRevision, ...row }))) },
      userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
    }));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects a mixed Listening parent before any random-practice write when disabled", async () => {
    mocks.boundaryProblems.mockResolvedValue([{ id: "problem-1", skillType: "READING", questionType: "READING_MCQ", questions: [{ skillType: "READING", type: "READING_MCQ", metadata: { audioUrl: "/legacy.mp3" } }] }]);
    const response = await POST(new Request("http://localhost/api/practice/random", { method: "POST", body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "guess" } }) }));
    expect(response.status).toBe(404);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
  });

  it("rejects the whole mixed session before writing any parent when one parent is Listening", async () => {
    mocks.findQuestions.mockResolvedValue([
      { id: "q1", problemId: "p1", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
      { id: "q2", problemId: "p2", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
    ]);
    mocks.boundaryProblems.mockResolvedValue([
      { id: "p1", skillType: "READING", questionType: "READING_MCQ", questions: [] },
      { id: "p2", skillType: "LISTENING", questionType: "LISTENING_MCQ", questions: [] },
    ]);
    const response = await POST(new Request("http://localhost/api/practice/random", { method: "POST", body: JSON.stringify({ questionIds: ["q1", "q2"], questionSetVersion: renderedVersion(...["q1", "q2"]), answers: { q1: "a", q2: "b" } }) }));
    expect(response.status).toBe(404);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
  });

  it("fails closed before writes if a parent cannot be resolved", async () => {
    mocks.boundaryProblems.mockResolvedValue([]);
    const response = await POST(new Request("http://localhost/api/practice/random", { method: "POST", body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "guess" } }) }));
    expect(response.status).toBe(404);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });

  it("allows normal random-practice behavior after explicit learner opt-in", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const response = await POST(new Request("http://localhost/api/practice/random", { method: "POST", body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "guess" } }) }));
    expect(response.status).toBe(200);
    expect(mocks.boundaryProblems).not.toHaveBeenCalled();
  });

  it("returns the display key after committing the result for a wrong response", async () => {
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]),
        answers: { "arbitrary-published-question": "guess" },
      }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({
      status: "WRONG_ANSWER",
      score: 0,
      total: 1,
      answers: [{
        questionId: "arbitrary-published-question",
        isCorrect: false,
        feedback: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
        correctAnswer: "H10_RANDOM_CANONICAL_SENTINEL",
      }],
    });
    expect(JSON.stringify(payload)).not.toContain("H10_RANDOM_EXPLANATION_SENTINEL");
    expect(mocks.createSubmission).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ mode: "RANDOM_PRACTICE", userId: "user-1" }),
    }));
    expect(mocks.upsertProblemStatus).toHaveBeenCalled();
    const persisted = mocks.createSubmission.mock.calls[0][0].data;
    expect(persisted.answers).toEqual({ version: 1 });
    expect(persisted.submissionAnswers.create).toEqual([expect.objectContaining({ questionId: "arbitrary-published-question", studentAnswer: "guess" })]);
    expect(persisted.submissionAnswers.create[0].reviewSnapshot).toMatchObject({ revision: fixtureRevision, correctAnswer: "H10_RANDOM_CANONICAL_SENTINEL" });
    expect(JSON.stringify(persisted)).not.toContain("H10_RANDOM_EXPLANATION_SENTINEL");
  });

  it("rejects a mixed fetched/foreign set with zero writes", async () => {
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["arbitrary-published-question", "foreign"], questionSetVersion: renderedVersion(...["arbitrary-published-question", "foreign"]), answers: { "arbitrary-published-question": "ok", foreign: "no" } }),
    }));
    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });

  it.each([0, 1, 3])("releases every Random Practice key after a score of %i/3 across saved groups", async (score) => {
    const questions = ["B", "C", "D"].map((key, index) => ({
      id: `gap-${index}`, orderIndex: index, problemId: index === 2 ? "p2" : "p1",
      type: "READING_MCQ", skillType: "READING", metadata: null,
      contentStatus: "PUBLISHED", reviewRevision: fixtureRevision, answer: { correctOptionId: key },
    }));
    mocks.findQuestions.mockResolvedValue(questions);
    mocks.checkQuestionAnswer.mockImplementation((question, choice) => ({
      isCorrect: choice === question.answer.correctOptionId, feedback: "INTERNAL_FEEDBACK",
      correctAnswer: question.answer.correctOptionId,
    }));
    const answers = Object.fromEntries(questions.slice(0, score).map((question) => [question.id, question.answer.correctOptionId]));
    if (score === 1) answers["gap-1"] = "A";
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST", body: JSON.stringify({ questionIds: questions.map(({ id }) => id), questionSetVersion: renderedVersion(...questions.map(({ id }) => id)), answers }),
    }));
    expect(response.status).toBe(200);
    const saved = await response.json();
    expect(saved.score).toBe(score);
    expect(saved.answers.map(({ correctAnswer }: { correctAnswer: string }) => correctAnswer)).toEqual(["B", "C", "D"]);
    expect(mocks.createSubmission.mock.calls.map(([request]) => request.data.submissionAnswers.create.map((entry: { reviewSnapshot: { correctAnswer: string } }) => entry.reviewSnapshot.correctAnswer)))
      .toEqual([["B", "C"], ["D"]]);
  });

  it("partitions answers into their actual problem submissions", async () => {
    mocks.findQuestions.mockResolvedValue([
      { id: "q1", problemId: "p1", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
      { id: "q2", problemId: "p2", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
    ]);
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["q1", "q2"], questionSetVersion: renderedVersion(...["q1", "q2"]), answers: { q1: "a1", q2: "a2" } }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.findQuestions).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: { in: ["q1", "q2"] },
        contentStatus: "PUBLISHED",
        problem: expect.objectContaining({ contentStatus: "PUBLISHED", gymRetirementReason: null }),
      }),
    }));
    expect(mocks.createSubmission).toHaveBeenCalledTimes(2);
    expect(mocks.createSubmission.mock.calls[0][0].data.submissionAnswers.create).toHaveLength(1);
    expect(mocks.createSubmission.mock.calls[1][0].data.submissionAnswers.create).toHaveLength(1);
    expect(mocks.createSubmission.mock.calls[0][0].data.submissionAnswers.create[0]).toMatchObject({ questionId: "q1", reviewSnapshot: { revision: fixtureRevision } });
    expect(mocks.createSubmission.mock.calls[1][0].data.submissionAnswers.create[0]).toMatchObject({ questionId: "q2", reviewSnapshot: { revision: fixtureRevision } });
  });

  it("simulates rollback of all problem groups when a later progress write fails", async () => {
    mocks.findQuestions.mockResolvedValue([
      { id: "q1", problemId: "p1", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
      { id: "q2", problemId: "p2", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" },
    ]);
    const pending: string[] = [];
    const committed: string[] = [];
    mocks.createSubmission.mockImplementation(async ({ data }) => {
      pending.push(`submission:${data.problemId}`);
      return { id: `submission:${data.problemId}` };
    });
    mocks.upsertProblemStatus
      .mockImplementationOnce(async () => { pending.push("progress:p1"); return { id: "progress:p1" }; })
      .mockImplementationOnce(async () => { throw new Error("later progress failure"); });
    mocks.transaction.mockImplementationOnce(async (callback) => {
      try {
        const result = await callback({
          submission: { create: mocks.createSubmission },
          problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
          question: { findMany: (query: { select?: unknown }) => query.select ? mocks.findPublishedQuestions(query) : mocks.findQuestions(query).then((rows: Record<string, unknown>[]) => rows.map(row => ({ reviewRevision: fixtureRevision, ...row }))) },
          userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
        });
        committed.push(...pending);
        return result;
      } catch (error) {
        pending.length = 0;
        throw error;
      }
    });

    await expect(POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["q1", "q2"], questionSetVersion: renderedVersion(...["q1", "q2"]), answers: { q1: "a1", q2: "a2" } }),
    }))).rejects.toThrow("later progress failure");
    expect(mocks.createSubmission).toHaveBeenCalledTimes(2);
    expect(committed).toEqual([]);
  });

  it("records a correct sampled question without marking its partially sampled problem solved", async () => {
    mocks.getSubmissionStatus.mockReturnValue("ACCEPTED");
    mocks.getProblemStatusFromSubmission.mockReturnValue("SOLVED");
    mocks.checkQuestionAnswer.mockReturnValue({ isCorrect: true });
    mocks.findPublishedQuestions.mockResolvedValue([
      { id: "arbitrary-published-question", problemId: "problem-1" },
      { id: "other-published-question", problemId: "problem-1" },
    ]);
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "a" } }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
    expect(mocks.upsertProblemStatus).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ status: "ATTEMPTED", bestScore: null, attempts: 1 }),
      update: expect.objectContaining({ status: "ATTEMPTED", bestScore: undefined }),
    }));
  });

  it("preserves an existing solved status and full-problem best score on a partial attempt", async () => {
    mocks.findProblemStatus.mockResolvedValue({ status: "SOLVED", bestScore: 0.8 });
    mocks.findPublishedQuestions.mockResolvedValue([
      { id: "arbitrary-published-question", problemId: "problem-1" },
      { id: "other-published-question", problemId: "problem-1" },
    ]);
    await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "a" } }),
    }));
    expect(mocks.upsertProblemStatus).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({ status: "SOLVED", bestScore: 0.8 }),
    }));
  });

  it("retains full-problem scoring when every currently published question was selected", async () => {
    mocks.getSubmissionStatus.mockReturnValue("ACCEPTED");
    mocks.getProblemStatusFromSubmission.mockReturnValue("SOLVED");
    mocks.checkQuestionAnswer.mockReturnValue({ isCorrect: true });
    await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "a" } }),
    }));
    expect(mocks.findPublishedQuestions).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ contentStatus: "PUBLISHED", problem: expect.objectContaining({ contentStatus: "PUBLISHED", gymRetirementReason: null }) }),
    }));
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
    expect(mocks.upsertProblemStatus).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ status: "SOLVED", bestScore: 1 }),
    }));
  });

  it("rechecks publication inside the transaction and writes nothing if a selected question was withdrawn", async () => {
    mocks.findQuestions.mockResolvedValueOnce([{ id: "arbitrary-published-question", problemId: "problem-1", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED" }]).mockResolvedValueOnce([]);
    const response = await POST(new Request("http://localhost/api/practice/random", {
      method: "POST",
      body: JSON.stringify({ questionIds: ["arbitrary-published-question"], questionSetVersion: renderedVersion(...["arbitrary-published-question"]), answers: { "arbitrary-published-question": "a" } }),
    }));
    expect(response.status).toBe(409);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
  });

  it("rejects the transaction's revised question instead of scoring with a newer key", async () => {
    const before = { id: "arbitrary-published-question", problemId: "problem-1", type: "MCQ", orderIndex: 0, reviewRevision: fixtureRevision, contentStatus: "PUBLISHED", answer: { value: "old" } };
    const current = { ...before, reviewRevision: "changed-revision", answer: { value: "new" } };
    mocks.findQuestions.mockResolvedValueOnce([before]).mockResolvedValueOnce([current]);
    const result = await POST(new Request("http://localhost/api/practice/random", { method: "POST", body: JSON.stringify({ questionIds: [before.id], questionSetVersion: renderedVersion(...[before.id]), answers: { [before.id]: "a" } }) }));
    expect(result.status).toBe(409);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });
});
