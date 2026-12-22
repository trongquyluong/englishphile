import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";
import { createHmac } from "node:crypto";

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
  getPracticeListeningTranscriptReviews: vi.fn(),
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
    problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
    submission: { findUnique: mocks.findSubmission },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/recommendations", () => ({
  markRecommendationsCompletedForProblem: mocks.completeRecommendations,
}));

vi.mock("@/lib/answer-checking", () => ({
  checkQuestionAnswer: mocks.checkQuestionAnswer,
  getSubmissionStatus: () => "ACCEPTED",
  getProblemStatusFromSubmission: () => "SOLVED",
}));

vi.mock("@/lib/listening-transcript-review", () => ({
  getPracticeListeningTranscriptReviews: mocks.getPracticeListeningTranscriptReviews,
}));

import * as submissionRoute from "@/app/api/submissions/route";
import { PRACTICE_INPUT_LIMITS } from "@/lib/security/submission-input";
import { questionSetVersion } from "@/lib/question-set-version";

const { POST } = submissionRoute;
const renderedAt = new Date("2026-01-01T00:00:00.000Z");
const renderedVersion = createHmac("sha256", "synthetic-test-key").update("englishphile:question-revision:v1\0").update(JSON.stringify([["question-1", renderedAt.toISOString()]])).digest("hex");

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
      { id: "question-1", type: "SHORT_ANSWER", skillType: "READING", metadata: null, orderIndex: 0, contentStatus: "PUBLISHED", updatedAt: renderedAt },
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
    mocks.getPracticeListeningTranscriptReviews.mockResolvedValue([]);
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
    mocks.transaction.mockRejectedValueOnce({ code: "P2002" });
    const second = await POST(request());
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(await first.json());
    expect(mocks.createSubmission).toHaveBeenCalledTimes(1);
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
        problem: { contentStatus: "PUBLISHED" },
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
    expect(persisted.answers).toEqual({ version: 2, containsListening: false, reviewKeys: [{ questionId: "question-1", correctAnswer: "H10_CANONICAL_SENTINEL" }] });
    expect(persisted.submissionAnswers.create[0]).toEqual(expect.objectContaining({ questionId: "question-1", studentAnswer: "answer", feedback: "Chính xác." }));
    expect(JSON.stringify(persisted.submissionAnswers)).not.toContain("H10_CANONICAL_SENTINEL");
    expect(JSON.stringify(persisted)).not.toContain("H10_EXPLANATION_SENTINEL");
    const payload = await response.json();
    expect(payload).toEqual({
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
    expect(mocks.getPracticeListeningTranscriptReviews).not.toHaveBeenCalled();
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
    expect(mocks.getPracticeListeningTranscriptReviews).not.toHaveBeenCalled();
    expect(committed).toEqual([]);
  });

  it("has no GET disclosure path", () => {
    expect("GET" in submissionRoute).toBe(false);
    expect(mocks.getPracticeListeningTranscriptReviews).not.toHaveBeenCalled();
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
    expect(mocks.getPracticeListeningTranscriptReviews).not.toHaveBeenCalled();
  });

  it("reveals one transcript only after the transaction commits and the owned submission is re-read", async () => {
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
    mocks.getPracticeListeningTranscriptReviews.mockImplementationOnce(async (input) => {
      events.push("re-read");
      expect(events).toEqual(["committed", "re-read"]);
      expect(input).toEqual({ submissionId: "submission-1", userId: "user-1" });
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
    expect(mocks.getPracticeListeningTranscriptReviews).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["foreign submission"],
    ["non-Listening submission"],
  ])("returns no transcript for a %s rejected by the persisted projection", async () => {
    mocks.getPracticeListeningTranscriptReviews.mockResolvedValueOnce([]);
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));

    expect(response.status).toBe(200);
    expect((await response.json()).listeningTranscripts).toEqual([]);
  });

  it("keeps the saved submission successful when transcript projection fails and logs no details", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.getPracticeListeningTranscriptReviews.mockRejectedValueOnce(
      new Error("SECRET_TRANSCRIPT_PROJECTION_FAILURE"),
    );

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

    expect(payload.answers).toEqual([{
      questionId: "question-1",
      isCorrect: false,
      feedback: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    }]);
    expect(JSON.stringify(payload)).not.toContain("H10_EXPLANATION_SENTINEL");
  });

  it.each([0, 1, 3])("releases every Gym display key after a score of %i/3, including omitted answers", async (score) => {
    const questions = ["B", "C", "D"].map((key, index) => ({
      id: `gap-${index}`, orderIndex: index, updatedAt: renderedAt,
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
      body: JSON.stringify({ problemId: "problem-1", questionSetVersion: questionSetVersion(questions, "synthetic-test-key"), answers }),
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
        orderIndex: 0,
        contentStatus: "PUBLISHED",
        updatedAt: renderedAt,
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
    expect(payload.answers).toEqual([{
      questionId: "question-1",
      isCorrect: true,
      feedback: "Chính xác.",
      explanation: "Dùng giới từ on trước ngày cụ thể.",
      correctAnswer: "H10_CANONICAL_SENTINEL",
    }]);
    expect(JSON.stringify(payload)).not.toContain("H10_EXPLANATION_SENTINEL");
  });

  it.each([
    ["added", [{ id: "question-1", type: "MULTIPLE_CHOICE", updatedAt: renderedAt }, { id: "question-2", type: "MULTIPLE_CHOICE", updatedAt: renderedAt }]],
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
    const current = [{ id: "question-1", type: "MULTIPLE_CHOICE", updatedAt: renderedAt, answer: { value: "current" } }];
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
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("rejects an edited answer at the same question ID inside the transaction before any write", async () => {
    const rendered = [{ id: "question-1", type: "MULTIPLE_CHOICE", updatedAt: new Date("2026-01-01T00:00:00.000Z"), answer: { value: "old" } }];
    const changed = [{ ...rendered[0], updatedAt: new Date("2026-01-02T00:00:00.000Z"), answer: { value: "new" } }];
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
    mocks.findQuestions.mockResolvedValueOnce([{ id: "question-1", updatedAt: new Date("2026-01-02T00:00:00.000Z"), prompt: "Changed" }]);
    const response = await POST(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify({ problemId: "problem-1", questionSetVersion: renderedVersion, answers: { "question-1": "answer" } }),
    }));
    expect(response.status).toBe(409);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createSubmission).not.toHaveBeenCalled();
  });
});
