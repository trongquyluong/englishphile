vi.mock("server-only", () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ transaction: vi.fn(), query: vi.fn(), contest: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), check: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/answer-checking", () => ({ checkQuestionAnswer: mocks.check }));

import { ContestSnapshotUnavailable, contestQuestionVersion, submitContestAttempt, type ContestWithProblems } from "@/lib/contests";
import { CONTEST_ATTEMPT_LIMITS } from "@/lib/dto/contest-attempt";

const contest = {
  id: "contest-1",
  status: "LIVE",
  durationMinutes: null,
  endsAt: null,
  problems: [{ id: "cp1", problemId: "p1", section: "Use of English", problem: {
    title: "Problem", skillType: "USE_OF_ENGLISH", questionType: "MCQ", contentStatus: "PUBLISHED",
    questions: [{ id: "q1", type: "MCQ", skillType: "USE_OF_ENGLISH", metadata: null,
      contentStatus: "PUBLISHED", updatedAt: new Date("2026-12-11T08:00:00Z"), prompt: "Presented prompt", rootWord: null,
      answer: { correctOptionId: "A", sentinel: "CANONICAL_SENTINEL" }, explanation: "EXPLANATION_SENTINEL" }],
  } }],
  sections: [],
} as unknown as ContestWithProblems;

describe("contest finalization storage boundary with mocked repository", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    vi.stubEnv("SESSION_SECRET", "synthetic-contest-storage-unit-secret");
    vi.resetAllMocks();
    mocks.query.mockResolvedValue([{ id: "contest-1" }]);
    mocks.contest.mockResolvedValue(contest);
    mocks.transaction.mockImplementation(async (callback) => callback({
      $queryRaw: mocks.query, contest: { findUnique: mocks.contest, findUniqueOrThrow: mocks.contest },
      contestAttempt: { findFirst: mocks.findFirst, update: mocks.update, updateMany: mocks.updateMany, findUniqueOrThrow: mocks.findUniqueOrThrow },
    }));
    mocks.findFirst.mockResolvedValue({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date(), questionVersion: contestQuestionVersion(contest) });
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
        audioUrl: null, transcript: null, passageText: "Read [74].\n\nRemoved paragraphs (A–C):\nA. First\nB. Second\nC. Third",
        questions: [{ id: "q2", updatedAt: new Date("2026-12-11T08:00:00Z"), type: "READING_MCQ", prompt: "Gap [74]", metadata: null, answerJson: { correctOptionId: "C" } }],
      }],
    } as unknown as ContestWithProblems;
    mocks.contest.mockResolvedValue(current);
    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date(), questionVersion: contestQuestionVersion(current) });
    mocks.check.mockReturnValueOnce({ isCorrect: score >= 1, correctAnswer: "A", feedback: "" })
      .mockReturnValueOnce({ isCorrect: score === 2, correctAnswer: "C", feedback: "" });
    await submitContestAttempt(current, "attempt-1", "user-1", score ? { p1: { q1: "A" } } : {},
      score === 2 ? { "section-1": { q2: "C" } } : {});
    const stored = mocks.updateMany.mock.calls[0][0].data.answersJson;
    expect(stored.score).toBe(score);
    expect(stored.problems[0].results[0].reviewKey).toEqual({ correctAnswer: "A", correctOptionId: "A" });
    expect(stored.sectionResults[0].results[0].reviewKey).toEqual({ correctAnswer: "C", correctOptionId: "C" });
    expect(stored.sectionResults[0].results[0].presentation.passage).toContain("Removed paragraphs");
    if (score < 2) expect(stored.sectionResults[0].results[0].studentAnswer).toBe("");
  });

  it("preserves ownership and conditional replay guards", async () => {
    mocks.findFirst.mockResolvedValueOnce(null);
    await expect(submitContestAttempt(contest, "attempt-1", "other-user", {}, {})).rejects.toThrow();
    expect(mocks.updateMany).not.toHaveBeenCalled();

    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date(), questionVersion: contestQuestionVersion(contest) });
    mocks.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(submitContestAttempt(contest, "attempt-1", "user-1", { p1: { q1: "learner" } })).rejects.toThrow();
    expect(mocks.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("leaves an expired pre-migration attempt without a snapshot unsubmitted", async () => {
    const timedContest = { ...contest, durationMinutes: 1 };
    const startedAt = new Date("2026-12-12T08:00:00Z");
    mocks.contest.mockResolvedValue(timedContest);
    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt, deadline: null, draftFields: null });
    mocks.query.mockResolvedValueOnce([{ id: "contest-1" }]).mockResolvedValueOnce([{ id: "p1" }]).mockResolvedValueOnce([{ now: new Date("2026-12-12T08:02:00Z") }]);

    await expect(submitContestAttempt(timedContest, "attempt-1", "user-1", {}, {}, { operation: "read" })).rejects.toBeInstanceOf(ContestSnapshotUnavailable);
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("grades an explicitly empty timed snapshot at its deadline", async () => {
    const timedContest = { ...contest, durationMinutes: 1 };
    const startedAt = new Date("2026-12-12T08:00:00Z");
    const deadline = new Date("2026-12-12T08:01:00Z");
    mocks.contest.mockResolvedValue(timedContest);
    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt, deadline, draftFields: {}, questionVersion: contestQuestionVersion(timedContest) });
    mocks.query.mockResolvedValueOnce([{ id: "contest-1" }]).mockResolvedValueOnce([{ id: "p1" }]).mockResolvedValueOnce([{ now: new Date("2026-12-12T08:02:00Z") }]);
    mocks.check.mockReturnValueOnce({ isCorrect: false });

    await submitContestAttempt(timedContest, "attempt-1", "user-1", {}, {}, { operation: "read" });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ submittedAt: deadline, score: 0, total: 1 }),
    }));
  });

  it("records an expired version mismatch without grading or replacing saved answers", async () => {
    const timedContest = { ...contest, durationMinutes: 1 };
    const attempt = {
      id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date("2026-12-12T08:00:00Z"),
      deadline: new Date("2026-12-12T08:01:00Z"), draftFields: { "answer:p1:q1": "A" },
      questionVersion: "previous-version", draftRevision: 1, submittedAt: null, answersJson: null, score: null, total: null,
    };
    const changed = { ...attempt, status: "CONTENT_CHANGED" };
    mocks.contest.mockResolvedValue(timedContest);
    mocks.findFirst.mockResolvedValueOnce(attempt).mockResolvedValueOnce(changed);
    mocks.query.mockResolvedValueOnce([{ id: "contest-1" }]).mockResolvedValueOnce([{ id: "p1" }]).mockResolvedValueOnce([{ now: new Date("2026-12-12T08:02:00Z") }]);
    mocks.update.mockResolvedValueOnce(changed);

    await expect(submitContestAttempt(timedContest, "attempt-1", "user-1", {}, {}, { operation: "read" })).resolves.toEqual(changed);
    await expect(submitContestAttempt(timedContest, "attempt-1", "user-1", {}, {}, { operation: "read" })).resolves.toEqual(changed);
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ where: { id: "attempt-1" }, data: { status: "CONTENT_CHANGED" } });
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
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
    mocks.contest.mockResolvedValue(oversizedContest);
    mocks.findFirst.mockResolvedValueOnce({ id: "attempt-1", status: "IN_PROGRESS", startedAt: new Date(), questionVersion: contestQuestionVersion(oversizedContest) });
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
