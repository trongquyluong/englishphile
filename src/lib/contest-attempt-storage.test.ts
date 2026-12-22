import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ transaction: vi.fn(), query: vi.fn(), contest: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), check: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/answer-checking", () => ({ checkQuestionAnswer: mocks.check }));

import { submitContestAttempt, type ContestWithProblems } from "@/lib/contests";
import { CONTEST_ATTEMPT_LIMITS } from "@/lib/dto/contest-attempt";

const contest = {
  id: "contest-1",
  status: "LIVE",
  durationMinutes: null,
  endsAt: null,
  problems: [{ id: "cp1", problemId: "p1", section: "Use of English", problem: {
    title: "Problem", skillType: "USE_OF_ENGLISH", questionType: "MCQ", contentStatus: "PUBLISHED",
    questions: [{ id: "q1", type: "MCQ", skillType: "USE_OF_ENGLISH", metadata: null,
      contentStatus: "PUBLISHED", prompt: "Presented prompt", rootWord: null,
      answer: { correctOptionId: "A", sentinel: "CANONICAL_SENTINEL" }, explanation: "EXPLANATION_SENTINEL" }],
  } }],
  sections: [],
} as unknown as ContestWithProblems;

describe("contest finalization storage boundary with mocked repository", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    vi.clearAllMocks();
    mocks.query.mockResolvedValue([{ id: "contest-1" }]);
    mocks.contest.mockResolvedValue(contest);
    mocks.transaction.mockImplementation(async (callback) => callback({
      $queryRaw: mocks.query, contest: { findUnique: mocks.contest },
      contestAttempt: { findFirst: mocks.findFirst, updateMany: mocks.updateMany, findUniqueOrThrow: mocks.findUniqueOrThrow },
    }));
    mocks.findFirst.mockResolvedValue({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date() });
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.findUniqueOrThrow.mockResolvedValue({ id: "attempt-1", status: "SUBMITTED" });
    mocks.check.mockReturnValue({ isCorrect: true, correctAnswer: "CANONICAL_SENTINEL", feedback: "EXPLANATION_SENTINEL" });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("finalizes an owned attempt with the versioned allowlisted JSON", async () => {
    await submitContestAttempt(contest, "attempt-1", "user-1", { p1: { q1: "learner" } });
    expect(mocks.findFirst).toHaveBeenCalledWith({ where: { id: "attempt-1", contestId: "contest-1", userId: "user-1" } });
    const stored = mocks.updateMany.mock.calls[0][0].data.answersJson;
    expect(stored.version).toBe(2);
    expect(stored.containsListening).toBe(false);
    expect(stored.problems[0].results[0]).toEqual(expect.objectContaining({
      questionId: "q1", studentAnswer: "learner", isCorrect: true,
      reviewKey: { correctAnswer: "A", correctOptionId: "A" },
    }));
    expect(JSON.stringify(stored)).not.toContain("CANONICAL_SENTINEL");
    expect(JSON.stringify(stored)).not.toContain("EXPLANATION_SENTINEL");
  });

  it.each([0, 1, 2])("stores keys for linked and standalone contest questions at score %i/2", async (score) => {
    const current = {
      ...contest, sections: [{
        id: "section-1", title: "Đọc hiểu", skillType: "READING", metadata: null,
        audioUrl: null, transcript: null,
        questions: [{ id: "q2", type: "READING_MCQ", metadata: null, answerJson: { correctOptionId: "C" } }],
      }],
    } as unknown as ContestWithProblems;
    mocks.contest.mockResolvedValue(current);
    mocks.check.mockReturnValueOnce({ isCorrect: score >= 1, correctAnswer: "A", feedback: "" })
      .mockReturnValueOnce({ isCorrect: score === 2, correctAnswer: "C", feedback: "" });
    await submitContestAttempt(current, "attempt-1", "user-1", score ? { p1: { q1: "A" } } : {},
      score === 2 ? { "section-1": { q2: "C" } } : {});
    const stored = mocks.updateMany.mock.calls[0][0].data.answersJson;
    expect(stored.score).toBe(score);
    expect(stored.problems[0].results[0].reviewKey).toEqual({ correctAnswer: "A", correctOptionId: "A" });
    expect(stored.sectionResults[0].results[0].reviewKey).toEqual({ correctAnswer: "C", correctOptionId: "C" });
    if (score < 2) expect(stored.sectionResults[0].results[0].studentAnswer).toBe("");
  });

  it("preserves ownership and conditional replay guards", async () => {
    mocks.findFirst.mockResolvedValueOnce(null);
    await expect(submitContestAttempt(contest, "attempt-1", "other-user", {}, {})).rejects.toThrow();
    expect(mocks.updateMany).not.toHaveBeenCalled();

    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date() });
    mocks.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(submitContestAttempt(contest, "attempt-1", "user-1", { p1: { q1: "learner" } })).rejects.toThrow();
    expect(mocks.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("rejects an excessive server-derived presentation snapshot before persistence", async () => {
    const oversizedContest = {
      ...contest,
      problems: [{
        ...contest.problems[0],
        problem: {
          ...contest.problems[0].problem,
          questions: [{ ...contest.problems[0].problem.questions[0], prompt: "p".repeat(CONTEST_ATTEMPT_LIMITS.maxPromptBytes + 1) }],
        },
      }],
    } as ContestWithProblems;
    mocks.contest.mockResolvedValueOnce(oversizedContest);
    await expect(submitContestAttempt(oversizedContest, "attempt-1", "user-1", { p1: { q1: "learner" } })).rejects.toThrow("Contest result could not be safely stored.");
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("does not let oversized discarded checker material block finalization", async () => {
    mocks.check.mockReturnValueOnce({
      isCorrect: true,
      correctAnswer: { deeplyDiscarded: "c".repeat(CONTEST_ATTEMPT_LIMITS.maxStoredBytes + 1) },
      feedback: "f".repeat(CONTEST_ATTEMPT_LIMITS.maxStoredBytes + 1),
    });
    await expect(submitContestAttempt(contest, "attempt-1", "user-1", { p1: { q1: "learner" } })).resolves.toEqual({
      id: "attempt-1",
      status: "SUBMITTED",
    });
    const stored = mocks.updateMany.mock.calls[0][0].data.answersJson;
    expect(stored.problems[0].results[0]).toEqual(expect.objectContaining({ studentAnswer: "learner", isCorrect: true }));
    expect(JSON.stringify(stored)).not.toContain("deeplyDiscarded");
  });
});
