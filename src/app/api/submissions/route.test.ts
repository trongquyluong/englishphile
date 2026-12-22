import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  validateRequestOrigin: vi.fn(),
  checkConfiguredRateLimit: vi.fn(),
  findQuestions: vi.fn(),
  createSubmission: vi.fn(),
  findSubmission: vi.fn(),
  findProblemStatus: vi.fn(),
  upsertProblemStatus: vi.fn(),
  completeRecommendations: vi.fn(),
  checkQuestionAnswer: vi.fn(),
  transaction: vi.fn(),
  practiceSnapshotTranscripts: vi.fn(),
  boundaryProblems: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-test-key" }));

vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.validateRequestOrigin,
  getOriginErrorMessage: () => "Nguồn yêu cầu không hợp lệ.",
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: mocks.checkConfiguredRateLimit,
  RATE_LIMITS: { SUBMISSION: (userId: string) => ({ key: `submission:${userId}` }) },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    question: { findMany: mocks.findQuestions },
    problem: { findMany: (...args: Parameters<ReturnType<typeof emulateProblemAvailabilityQuery>>) => emulateProblemAvailabilityQuery(mocks.boundaryProblems)(...args) },
    submission: { findUnique: mocks.findSubmission },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/recommendations", () => ({
  markRecommendationsCompletedForProblem: mocks.completeRecommendations,
}));

vi.mock("@/lib/answer-checking", async (original) => ({
  ...await original<typeof import("@/lib/answer-checking")>(),
  checkQuestionAnswer: mocks.checkQuestionAnswer,
  getSubmissionStatus: () => "ACCEPTED",
  getProblemStatusFromSubmission: () => "SOLVED",
}));

vi.mock("@/lib/listening-transcript-review", () => ({
  practiceSnapshotTranscripts: mocks.practiceSnapshotTranscripts,
}));

import * as submissionRoute from "@/app/api/submissions/route";
import { PRACTICE_INPUT_LIMITS } from "@/lib/security/submission-input";

const { POST } = submissionRoute;
const renderedRevision = "fixture-rendered";
const renderedVersion = practiceQuestionSetVersion([{ id: "question-1", reviewRevision: renderedRevision }], "synthetic-test-key");

describe("independent-practice submission route runtime", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.boundaryProblems.mockImplementation(async (query: { where: { AND: [{ id: { in: string[] } }] } }) => query.where.AND[0].id.in.map((id) => ({ id, skillType: "READING", questionType: "READING_MCQ", questions: [] })));
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.getCurrentUser.mockResolvedValue({
      id: "user-1",
      email: "student@example.test",
      role: "STUDENT",
    });
    mocks.checkConfiguredRateLimit.mockResolvedValue({ status: "allowed" });
    mocks.findQuestions.mockResolvedValue([
      { id: "question-1", type: "SHORT_ANSWER", orderIndex: 0, contentStatus: "PUBLISHED", reviewRevision: renderedRevision },
    ]);
    mocks.checkQuestionAnswer.mockReturnValue({
      isCorrect: true,
      feedback: "H10_EXPLANATION_SENTINEL",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    });
    mocks.createSubmission.mockResolvedValue({ id: "submission-1" });
    mocks.findSubmission.mockResolvedValue(null);
    mocks.findProblemStatus.mockResolvedValue(null);
    mocks.upsertProblemStatus.mockResolvedValue({ id: "progress-1" });
    mocks.completeRecommendations.mockResolvedValue(undefined);
    mocks.practiceSnapshotTranscripts.mockReturnValue([]);
    mocks.transaction.mockImplementation(async (callback) => callback({
      question: { findMany: mocks.findQuestions },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
      submission: { create: mocks.createSubmission },
      userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
      learningRecommendation: { updateMany: vi.fn() },
    }));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("returns the saved result when a committed request is retried after its response is lost", async () => {
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    let stored: Record<string, unknown> | null = null;
    mocks.createSubmission.mockImplementation(async ({ data }) => {
      stored = { id: data.id, userId: data.userId, problemId: data.problemId, mode: data.mode, status: data.status, score: data.score, total: data.total, answers: data.answers, submissionAnswers: data.submissionAnswers.create };
      return { id: data.id };
    });
    mocks.findSubmission.mockImplementation(async () => stored);
    const request = () => new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) });
    const first = await POST(request());
    expect(first.status).toBe(200);
    const retried = await POST(request());
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual(await first.json());
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
    expect(mocks.upsertProblemStatus).toHaveBeenCalledTimes(1);
    const different = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify({ ...body, answers: { "question-1": "different" } }) }));
    expect(different.status).toBe(409);
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
  });

  it("returns the winning result after a concurrent unique-key conflict", async () => {
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    let winner: Record<string, unknown> | null = null;
    mocks.createSubmission.mockImplementation(async ({ data }) => {
      winner = { id: data.id, userId: data.userId, problemId: data.problemId, mode: data.mode, status: data.status, score: data.score, total: data.total, answers: data.answers, submissionAnswers: data.submissionAnswers.create };
      return { id: data.id };
    });
    const request = () => new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) });
    const first = await POST(request());
    mocks.findSubmission.mockResolvedValueOnce(null).mockImplementation(async () => winner);
    mocks.transaction.mockRejectedValueOnce({ code: "P2002", meta: { modelName: "Submission", target: ["id"] } });
    const second = await POST(request());
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(await first.json());
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
  });

  it("retries the entire transaction on P2034 and succeeds on a fresh transaction", async () => {
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    let attempts = 0;
    const txCallback = async (callback: (tx: unknown) => Promise<unknown>) => {
      attempts += 1;
      const result = await callback({
        question: { findMany: mocks.findQuestions },
        problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
        submission: { create: mocks.createSubmission },
        userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
        learningRecommendation: { updateMany: vi.fn() },
      });
      if (attempts <= 2) {
        throw { code: "P2034" };
      }
      return result;
    };
    mocks.transaction.mockImplementation(txCallback);

    const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
    expect(response.status).toBe(200);
    expect(mocks.transaction).toHaveBeenCalledTimes(3);
    // Pre-tx read (1) + 3 inside-tx re-checks = 4 reads of current questions
    expect(mocks.findQuestions).toHaveBeenCalledTimes(4);
    expect(mocks.boundaryProblems).toHaveBeenCalledTimes(3);
    expect(consoleWarn).toHaveBeenCalledWith("SUBMISSION_TX_RETRY", { retries: 2, exhausted: false });
    consoleWarn.mockRestore();
  });

  it("re-checks questionSetVersion inside the retried transaction after P2034 and rejects stale content", async () => {
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    const changedQuestion = [{ id: "question-1", type: "MCQ", orderIndex: 0, contentStatus: "PUBLISHED", reviewRevision: "fixture-changed" }];
    mocks.transaction
      .mockRejectedValueOnce({ code: "P2034" })
      .mockImplementationOnce(async (callback) => callback({
        question: { findMany: vi.fn().mockResolvedValue(changedQuestion) },
        problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
        submission: { create: mocks.createSubmission },
        userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
        learningRecommendation: { updateMany: vi.fn() },
      }));

    const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "QUESTION_SET_CHANGED" });
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });

  it("returns a retryable 503 error when P2034 exhausts the retry limit", async () => {
    vi.useFakeTimers();
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
      mocks.transaction.mockRejectedValue({ code: "P2034" });

      const pending = POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
      await vi.runAllTimersAsync();
      const response = await pending;

      expect(response.status).toBe(503);
      expect(response.headers.get("retry-after")).toBe("1");
      expect(await response.json()).toMatchObject({
        code: "SUBMISSION_RETRYABLE",
        retryable: true,
        error: expect.stringContaining("giữ nguyên"),
      });
      expect(mocks.transaction).toHaveBeenCalledTimes(7); // 1 initial + 6 retries
      expect(consoleWarn).toHaveBeenCalledWith("SUBMISSION_TX_RETRY", { retries: 6, exhausted: true });
    } finally {
      consoleWarn.mockRestore();
      vi.useRealTimers();
    }
  });

  it("stops retrying P2034 early when total retry time budget is exceeded", async () => {
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const nowSpy = vi.spyOn(Date, "now");
    let current = 1_000;
    nowSpy.mockImplementation(() => {
      const value = current;
      current += 2_500;
      return value;
    });
    try {
      const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
      mocks.transaction.mockRejectedValue({ code: "P2034" });

      const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
      expect(response.status).toBe(503);
      expect(mocks.transaction.mock.calls.length).toBeLessThan(7);
      expect(consoleWarn).toHaveBeenCalledWith("SUBMISSION_TX_RETRY", expect.objectContaining({ exhausted: true }));
    } finally {
      nowSpy.mockRestore();
      consoleWarn.mockRestore();
    }
  });

  it("does not start a new retry transaction if the retry-start deadline expires during backoff wakeup", async () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-05T00:00:00.000Z");
    vi.setSystemTime(startMs);
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.999);
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
      mocks.transaction.mockImplementationOnce(async () => {
        // Leaves 15 ms before the 4_000 ms retry-start deadline when scheduling backoff.
        vi.setSystemTime(startMs + 3_985);
        throw { code: "P2034" };
      });

      const pending = POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
      await vi.runAllTimersAsync();
      const response = await pending;

      expect(response.status).toBe(503);
      expect(response.headers.get("retry-after")).toBe("1");
      expect(await response.json()).toMatchObject({
        code: "SUBMISSION_RETRYABLE",
        retryable: true,
        error: expect.stringContaining("giữ nguyên"),
      });
      expect(mocks.transaction).toHaveBeenCalledTimes(1);
      expect(consoleWarn).toHaveBeenCalledWith("SUBMISSION_TX_RETRY", { retries: 0, exhausted: true });
    } finally {
      randomSpy.mockRestore();
      consoleWarn.mockRestore();
      vi.useRealTimers();
    }
  });

  it("still starts the retry transaction when budget remains after backoff wakeup", async () => {
    vi.useFakeTimers();
    const startMs = Date.parse("2026-12-05T00:00:00.000Z");
    vi.setSystemTime(startMs);
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.999);
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
      mocks.transaction.mockImplementationOnce(async () => {
        // Leaves 500 ms before the 4_000 ms deadline; after 20 ms backoff, 480 ms still remains.
        vi.setSystemTime(startMs + 3_500);
        throw { code: "P2034" };
      });

      const pending = POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
      await vi.runAllTimersAsync();
      const response = await pending;

      expect(response.status).toBe(200);
      expect(mocks.transaction).toHaveBeenCalledTimes(2);
      expect(consoleWarn).toHaveBeenCalledWith("SUBMISSION_TX_RETRY", { retries: 1, exhausted: false });
    } finally {
      randomSpy.mockRestore();
      consoleWarn.mockRestore();
      vi.useRealTimers();
    }
  });

  it("replays the committed result immediately when P2034 occurs after a concurrent duplicate attempt committed", async () => {
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    let winner: Record<string, unknown> | null = null;
    mocks.createSubmission.mockImplementationOnce(async ({ data }) => {
      winner = { id: data.id, userId: data.userId, problemId: data.problemId, mode: data.mode, status: data.status, score: data.score, total: data.total, answers: data.answers, submissionAnswers: data.submissionAnswers.create };
      return { id: data.id };
    });
    const first = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
    expect(first.status).toBe(200);

    mocks.findSubmission.mockResolvedValueOnce(null).mockImplementationOnce(async () => winner);
    mocks.transaction.mockRejectedValueOnce({ code: "P2034" });

    const second = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(await first.json());
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
  });

  it("retries UserProblemStatus unique-key races in a new transaction instead of treating them as duplicate attempts", async () => {
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    mocks.transaction.mockRejectedValueOnce({ code: "P2002", meta: { modelName: "UserProblemStatus", target: ["userId", "problemId"] } });

    const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }));
    expect(response.status).toBe(200);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
    consoleWarn.mockRestore();
  });

  it("does not mask unrelated P2002 unique violations as duplicate submission replays", async () => {
    const body = { problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" }, attemptId: "7a2b383b-49ac-45a9-9846-66435c4ef31c" };
    const unrelatedError = { code: "P2002", meta: { modelName: "OtherTable", target: ["slug"] } };
    mocks.transaction.mockRejectedValueOnce(unrelatedError);

    await expect(POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) }))).rejects.toEqual(unrelatedError);
    expect(mocks.findSubmission).toHaveBeenCalledTimes(1); // Only initial pre-check; no replay polling
  });

  it("keeps legacy clients without attemptId compatible and retries rolled-back P2034 without replaying", async () => {
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.transaction.mockRejectedValueOnce({ code: "P2034" });

    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(mocks.findSubmission).not.toHaveBeenCalled();
    consoleWarn.mockRestore();
  });

  it("rejects a problem containing a Listening child before any write when Listening is disabled", async () => {
    mocks.boundaryProblems.mockResolvedValue([{ id: "problem-1", skillType: "READING", questionType: "READING_MCQ", questions: [{ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null }] }]);
    const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }) }));
    expect(response.status).toBe(404);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
  });

  it("does not apply the Listening boundary after explicit learner opt-in", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const response = await POST(new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }) }));
    expect(response.status).toBe(200);
    expect(mocks.boundaryProblems).not.toHaveBeenCalled();
  });

  it("persists a normal single-problem submission and learner progress", async () => {
    const response = await POST(
      new Request("http://localhost/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          problemId: "problem-1",
          questionSetVersion: renderedVersion,
          answers: { "question-1": "answer" },
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.findQuestions).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        problemId: "problem-1",
        contentStatus: "PUBLISHED",
        problem: expect.objectContaining({ contentStatus: "PUBLISHED", gymRetirementReason: null }),
      }),
    }));
    expect(mocks.createSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "user-1",
          problemId: "problem-1",
          mode: "SINGLE_PROBLEM",
          submissionAnswers: expect.objectContaining({ create: expect.any(Array) }),
        }),
      }),
    );
    expect(mocks.upsertProblemStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "SOLVED", attempts: 1 }),
      }),
    );
    expect(mocks.completeRecommendations).toHaveBeenCalledWith("user-1", "problem-1", expect.any(Object));
    const persisted = mocks.createSubmission.mock.calls[0][0].data;
    expect(persisted.answers).toEqual({ version: 1 });
    expect(persisted.submissionAnswers.create[0]).toEqual(expect.objectContaining({ questionId: "question-1", studentAnswer: "answer", feedback: "Chính xác." }));
    expect(persisted.submissionAnswers.create[0].reviewSnapshot).toMatchObject({ revision: renderedRevision, correctAnswer: "H10_CANONICAL_SENTINEL" });
    expect(JSON.stringify(persisted)).not.toContain("H10_EXPLANATION_SENTINEL");
    const payload = await response.json();
    expect(payload).toMatchObject({
      submissionId: "submission-1",
      status: "ACCEPTED",
      score: 1,
      total: 1,
      answers: [{ questionId: "question-1", isCorrect: true, feedback: "Chính xác.", correctAnswer: "H10_CANONICAL_SENTINEL" }],
      listeningTranscripts: [],
    });
    expect(JSON.stringify(payload)).not.toContain("H10_EXPLANATION_SENTINEL");
  });

  it("rejects foreign answer IDs before opening a write transaction", async () => {
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "ok", foreign: "no" } }),
    }));
    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.practiceSnapshotTranscripts).not.toHaveBeenCalled();
    expect(JSON.stringify(await response.json())).not.toContain("foreign");
  });

  it("rejects an unversioned client before reading or writing questions", async () => {
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", answers: {} }),
    }));
    expect(response.status).toBe(400);
    expect(mocks.findQuestions).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("stops an oversized streamed body with zero repository writes", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(PRACTICE_INPUT_LIMITS.maxBodyBytes));
        controller.enqueue(new Uint8Array([1]));
        controller.close();
      },
    });
    const request = new Request("http://localhost/api/submissions", {
      method: "POST",
      headers: { "content-length": "1" },
      body: stream,
      duplex: "half",
    } as RequestInit & { duplex: "half" });
    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(mocks.findQuestions).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });

  it("surfaces a transaction failure without a separately committed submission", async () => {
    const pending: string[] = [];
    const committed: string[] = [];
    mocks.createSubmission.mockImplementationOnce(async () => {
      pending.push("submission-1");
      return { id: "submission-1" };
    });
    mocks.upsertProblemStatus.mockImplementationOnce(async () => {
      pending.push("progress-1");
      return { id: "progress-1" };
    });
    mocks.completeRecommendations.mockImplementationOnce(async () => {
      pending.push("recommendation-1");
      throw new Error("later recommendation failure");
    });
    mocks.transaction.mockImplementationOnce(async (callback) => {
      try {
        const result = await callback({
          question: { findMany: mocks.findQuestions },
          problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
          submission: { create: mocks.createSubmission },
          userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
          learningRecommendation: { updateMany: vi.fn() },
        });
        committed.push(...pending);
        return result;
      } catch (error) {
        pending.length = 0;
        throw error;
      }
    });
    await expect(POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }))).rejects.toThrow("later recommendation failure");
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
    expect(mocks.upsertProblemStatus).toHaveBeenCalledTimes(1);
    expect(mocks.completeRecommendations).toHaveBeenCalledTimes(1);
    expect(mocks.practiceSnapshotTranscripts).not.toHaveBeenCalled();
    expect(committed).toEqual([]);
  });

  it("has no GET disclosure path", () => {
    expect("GET" in submissionRoute).toBe(false);
    expect(mocks.practiceSnapshotTranscripts).not.toHaveBeenCalled();
  });

  it("does not load transcripts for rejected-origin or unauthenticated requests", async () => {
    mocks.validateRequestOrigin.mockResolvedValueOnce({ valid: false });
    const rejectedOrigin = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
    }));
    expect(rejectedOrigin.status).toBe(403);

    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const unauthenticated = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
    }));
    expect(unauthenticated.status).toBe(401);
    expect(mocks.practiceSnapshotTranscripts).not.toHaveBeenCalled();
  });

  it("projects transcripts only after the snapshot transaction commits", async () => {
    const events: string[] = [];
    mocks.transaction.mockImplementationOnce(async (callback) => {
      const result = await callback({
        question: { findMany: mocks.findQuestions },
        problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
        submission: { create: mocks.createSubmission },
        userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
        learningRecommendation: { updateMany: vi.fn() },
      });
      events.push("committed");
      return result;
    });
    mocks.practiceSnapshotTranscripts.mockImplementationOnce((status, answers) => {
      events.push("project");
      expect(events).toEqual(["committed", "project"]);
      expect(status).toBe("ACCEPTED");
      expect(answers).toMatchObject([{ questionId: "question-1", reviewSnapshot: { revision: renderedRevision } }]);
      return [{ partLabel: "Phần 1", languageTag: "en", transcript: "Persisted transcript" }];
    });

    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));

    expect(response.status).toBe(200);
    expect((await response.json()).listeningTranscripts).toEqual([
      { partLabel: "Phần 1", languageTag: "en", transcript: "Persisted transcript" },
    ]);
    expect(mocks.practiceSnapshotTranscripts).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["foreign submission"],
    ["non-Listening submission"],
  ])("returns no transcript for a %s rejected by the persisted projection", async () => {
    mocks.practiceSnapshotTranscripts.mockReturnValueOnce([]);
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));

    expect(response.status).toBe(200);
    expect((await response.json()).listeningTranscripts).toEqual([]);
  });

  it("keeps the saved submission successful when transcript projection fails and logs no details", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.practiceSnapshotTranscripts.mockImplementationOnce(() => { throw new Error("SECRET_TRANSCRIPT_PROJECTION_FAILURE"); });

    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));

    expect(response.status).toBe(200);
    expect((await response.json()).listeningTranscripts).toEqual([]);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith("LISTENING_TRANSCRIPT_REVIEW_FAILED");
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("SECRET_TRANSCRIPT_PROJECTION_FAILURE");
    consoleError.mockRestore();
  });

  it("releases the graded key after an incorrect submission", async () => {
    mocks.checkQuestionAnswer.mockReturnValue({
      isCorrect: false,
      feedback: "H10_EXPLANATION_SENTINEL",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    });

    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        problemId: "arbitrary-published-problem",
        questionSetVersion: renderedVersion,
        answers: { "question-1": "guess" },
      }),
    }));
    const payload = await response.json();

    expect(payload.answers).toMatchObject([{
      questionId: "question-1",
      isCorrect: false,
      feedback: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    }]);
    expect(JSON.stringify(payload)).not.toContain("H10_EXPLANATION_SENTINEL");
  });

  it.each([0, 1, 3])("releases every Gym display key after a score of %i/3, including omitted answers", async (score) => {
    const questions = ["B", "C", "D"].map((key, index) => ({
      id: `gap-${index}`, orderIndex: index, reviewRevision: renderedRevision,
      type: "READING_MCQ", skillType: "READING", metadata: null,
      contentStatus: "PUBLISHED", answer: { correctOptionId: key },
    }));
    mocks.findQuestions.mockResolvedValue(questions);
    mocks.checkQuestionAnswer.mockImplementation((question, choice) => ({
      isCorrect: choice === question.answer.correctOptionId, feedback: "INTERNAL_FEEDBACK",
      correctAnswer: question.answer.correctOptionId,
    }));
    const answers = Object.fromEntries(questions.slice(0, score).map((question) => [question.id, question.answer.correctOptionId]));
    if (score === 1) answers["gap-1"] = "A";
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: practiceQuestionSetVersion(questions, "synthetic-test-key"), answers }),
    }));
    expect(response.status).toBe(200);
    const saved = await response.json();
    expect(saved.score).toBe(score);
    expect(saved.answers.map(({ correctAnswer, correctOptionId }: { correctAnswer: string; correctOptionId: string }) => [correctAnswer, correctOptionId]))
      .toEqual([["B", "B"], ["C", "C"], ["D", "D"]]);
    expect(JSON.stringify(saved)).not.toContain("INTERNAL_FEEDBACK");
  });

  it("returns authored explanations and the display-only key after submission", async () => {
    mocks.findQuestions.mockResolvedValue([
      {
        id: "question-1",
        type: "SHORT_ANSWER",
        orderIndex: 0,
        contentStatus: "PUBLISHED",
        reviewRevision: renderedRevision,
        explanation: "  Dùng giới từ on trước ngày cụ thể.  ",
      },
    ]);
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        problemId: "problem-1",
        questionSetVersion: renderedVersion,
        answers: { "question-1": "answer" },
      }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.answers).toMatchObject([{
      questionId: "question-1",
      isCorrect: true,
      feedback: "Chính xác.",
      explanation: "Dùng giới từ on trước ngày cụ thể.",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    }]);
    expect(JSON.stringify(payload)).not.toContain("H10_EXPLANATION_SENTINEL");
  });

  it.each([
    ["added", [{ id: "question-1", type: "MULTIPLE_CHOICE", reviewRevision: renderedRevision }, { id: "question-2", type: "MULTIPLE_CHOICE", reviewRevision: renderedRevision }]],
    ["withdrawn", []],
  ])("rejects a question %s after render before any write", async (_change, currentQuestions) => {
    mocks.transaction.mockImplementationOnce(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue(currentQuestions) },
      submission: { create: mocks.createSubmission },
      userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
      learningRecommendation: { updateMany: vi.fn() },
    }));
    const questionSetVersion = renderedVersion;
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ code: "QUESTION_SET_CHANGED", error: expect.stringContaining("tải lại") });
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
    expect(mocks.completeRecommendations).not.toHaveBeenCalled();
  });

  it("scores and persists the matching rendered set from transaction rows", async () => {
    const current = [{ id: "question-1", type: "MULTIPLE_CHOICE", reviewRevision: renderedRevision, answer: { value: "current" } }];
    mocks.transaction.mockImplementationOnce(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue(current) },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
      submission: { create: mocks.createSubmission },
      userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
      learningRecommendation: { updateMany: vi.fn() },
    }));
    const questionSetVersion = renderedVersion;
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(200);
    expect(mocks.checkQuestionAnswer).toHaveBeenCalledWith(current[0], "answer");
    expect(mocks.createSubmission).toHaveBeenCalledOnce();
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  });

  it("rejects an edited answer at the same question ID inside the transaction before any write", async () => {
    const rendered = [{ id: "question-1", type: "MULTIPLE_CHOICE", reviewRevision: renderedRevision, answer: { value: "old" } }];
    const changed = [{ ...rendered[0], reviewRevision: "fixture-changed", answer: { value: "new" } }];
    mocks.findQuestions.mockResolvedValueOnce(rendered);
    mocks.transaction.mockImplementationOnce(async (callback) => callback({
      question: { findMany: vi.fn().mockResolvedValue(changed) },
      submission: { create: mocks.createSubmission },
      userProblemStatus: { findUnique: mocks.findProblemStatus, upsert: mocks.upsertProblemStatus },
      learningRecommendation: { updateMany: vi.fn() },
    }));
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(409);
    expect(mocks.createSubmission).not.toHaveBeenCalled();
    expect(mocks.upsertProblemStatus).not.toHaveBeenCalled();
    expect(mocks.completeRecommendations).not.toHaveBeenCalled();
  });

  it("rejects an edited question at the same ID before starting a transaction", async () => {
    mocks.findQuestions.mockResolvedValueOnce([{ id: "question-1", reviewRevision: "fixture-changed", prompt: "Changed" }]);
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(409);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });
});
