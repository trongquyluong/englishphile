import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emulateProblemAvailabilityQuery } from "@/lib/listening-learner-test-support";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  findSubmission: vi.fn(),
  boundaryProblems: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findFirst: mocks.findSubmission },
    problem: { findMany: emulateProblemAvailabilityQuery(mocks.boundaryProblems) },
  },
}));

import { GET } from "@/app/api/submissions/[id]/route";

describe("GET /api/submissions/[id] learner submission reopening", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.getCurrentUser.mockResolvedValue({ id: "learner-1", role: "STUDENT" });
    mocks.boundaryProblems.mockResolvedValue([
      { id: "problem-1", skillType: "READING", questionType: "READING_MCQ", questions: [] },
    ]);
  });

  afterEach(() => vi.unstubAllEnvs());

  it("returns 401 with no-store when unauthenticated", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const response = await GET(new Request("http://localhost/api/submissions/sub-1"), {
      params: Promise.resolve({ id: "sub-1" }),
    });
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.findSubmission).not.toHaveBeenCalled();
  });

  it("scopes strictly to the authenticated user and returns 404 for foreign or missing submissions (even for ADMIN)", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "admin-1", role: "ADMIN" });
    mocks.findSubmission.mockResolvedValueOnce(null);
    const response = await GET(new Request("http://localhost/api/submissions/other-user-sub"), {
      params: Promise.resolve({ id: "other-user-sub" }),
    });
    expect(response.status).toBe(404);
    expect(mocks.findSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "other-user-sub", userId: "admin-1" },
      }),
    );
  });

  it("returns snapshot explanations and preserves legacy responses without current answer material", async () => {
    mocks.findSubmission.mockResolvedValueOnce({
      id: "sub-1",
      problemId: "problem-1",
      status: "PARTIAL",
      score: 1,
      total: 2,
      problem: { contentStatus: "PUBLISHED" },
      submissionAnswers: [
        {
          questionId: "q-1",
          isCorrect: true,
          studentAnswer: "A",
          reviewSnapshot: { version: 1, revision: "fixture", orderIndex: 0, explanation: "  Giải thích câu 1.  " },
        },
        {
          questionId: "q-2",
          isCorrect: false,
          studentAnswer: "B",
          reviewSnapshot: null,
          question: { contentStatus: "PUBLISHED", updatedAt: new Date("2026-08-01"), explanation: "Revised hidden explanation", answer: { correctOptionId: "UNPROVEN_KEY" } },
        },
      ],
    });
    const response = await GET(new Request("http://localhost/api/submissions/sub-1"), {
      params: Promise.resolve({ id: "sub-1" }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const payload = await response.json();
    expect(payload).toEqual({
      submissionId: "sub-1",
      status: "PARTIAL",
      score: 1,
      total: 2,
      answers: [
        {
          questionId: "q-1",
          isCorrect: true,
          feedback: "Chính xác.",
          explanation: "Giải thích câu 1.",
          studentAnswer: "A",
        },
        {
          questionId: "q-2",
          isCorrect: false,
          feedback: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
          reviewUnavailable: true,
          studentResponse: "B",
        },
      ],
      listeningTranscripts: [],
    });
    expect(JSON.stringify(payload)).not.toContain("Revised hidden explanation");
    expect(JSON.stringify(payload)).not.toContain("UNPROVEN_KEY");
    expect(JSON.stringify(payload)).not.toContain("correctAnswer");
  });

  it.each(["SINGLE_PROBLEM", "RANDOM_PRACTICE"])("reopens a wrong and a blank %s result with the original keys after an edit", async (mode) => {
    mocks.findSubmission.mockResolvedValueOnce({
      id: "sub-1", problemId: "problem-1", mode, status: "WRONG_ANSWER", score: 0, total: 2,
      createdAt: new Date("2026-08-09"), problem: { contentStatus: "PUBLISHED" },
      submissionAnswers: [
        { questionId: "wrong", isCorrect: false, studentAnswer: "A", reviewSnapshot: { version: 1, revision: "graded", correctAnswer: "B", correctOptionId: "B" },
          question: { updatedAt: new Date("2026-08-10"), contentStatus: "PUBLISHED", type: "MCQ", answer: { correctOptionId: "EDITED_KEY" } } },
        { questionId: "blank", isCorrect: false, studentAnswer: "", reviewSnapshot: { version: 1, revision: "graded", correctAnswer: "D", correctOptionId: "D" } },
      ],
    });
    const response = await GET(new Request("http://localhost/api/submissions/sub-1"), { params: Promise.resolve({ id: "sub-1" }) });
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.answers).toMatchObject([
      { questionId: "wrong", studentAnswer: "A", correctAnswer: "B", correctOptionId: "B" },
      { questionId: "blank", studentAnswer: "", correctAnswer: "D", correctOptionId: "D" },
    ]);
    expect(JSON.stringify(payload)).not.toContain("EDITED_KEY");
  });

  it("returns 404 for Listening submissions when Listening learner access is disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.findSubmission.mockResolvedValueOnce({
      id: "sub-listen",
      problemId: "problem-listen",
      status: "ACCEPTED",
      score: 1,
      total: 1,
      problem: { contentStatus: "PUBLISHED" },
      submissionAnswers: [
        {
          questionId: "q-listen",
          isCorrect: true,
          question: { contentStatus: "PUBLISHED", explanation: "Audio explanation" },
        },
      ],
    });
    mocks.boundaryProblems.mockResolvedValueOnce([
      { id: "problem-listen", skillType: "LISTENING", questionType: "LISTENING_MCQ", questions: [] },
    ]);

    const response = await GET(new Request("http://localhost/api/submissions/sub-listen"), {
      params: Promise.resolve({ id: "sub-listen" }),
    });
    expect(response.status).toBe(404);
  });
});
