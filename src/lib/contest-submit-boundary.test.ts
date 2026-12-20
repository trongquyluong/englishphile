import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ transaction: vi.fn(), query: vi.fn(), contest: vi.fn(), attempt: vi.fn(), update: vi.fn(), result: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: mocks.transaction,
  contestAttempt: { findFirst: mocks.attempt, updateMany: mocks.update, findUniqueOrThrow: mocks.result },
} }));
import { contestQuestionVersion, ContestSubmissionConflict, submitContestAttempt, type ContestWithProblems } from "@/lib/contests";

function fixture(answer = "A", skillType = "READING") {
  return {
    id: "contest", durationMinutes: null, endsAt: null, problems: [],
    sections: [{ id: "section", title: "Reading", skillType, audioUrl: null, transcript: null, metadata: null,
      questions: [{ id: "question", updatedAt: new Date("2026-01-01"), type: "MCQ", prompt: "Question", rootWord: null, optionsJson: null,
        answerJson: { correctOptionId: answer }, explanation: null, metadata: null }] }],
  } as unknown as ContestWithProblems;
}

describe("contest submission current-content boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    vi.stubEnv("SESSION_SECRET", "synthetic-contest-submit-unit-secret");
    mocks.query.mockResolvedValue([{ id: "contest" }]);
    mocks.attempt.mockResolvedValue({ id: "attempt", status: "IN_PROGRESS", startedAt: new Date(), questionVersion: contestQuestionVersion(fixture()) });
    mocks.update.mockResolvedValue({ count: 1 });
    mocks.result.mockResolvedValue({ id: "attempt", status: "SUBMITTED" });
    mocks.transaction.mockImplementation(async (callback) => callback({
      $queryRaw: mocks.query, contest: { findUnique: mocks.contest },
      contestAttempt: { findFirst: mocks.attempt, updateMany: mocks.update, findUniqueOrThrow: mocks.result },
    }));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rechecks current contest before any write when previously safe content becomes Listening", async () => {
    mocks.contest.mockResolvedValue(fixture("A", "LISTENING"));
    await expect(submitContestAttempt(fixture(), "attempt", "user", {}, {})).rejects.toThrow();
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("scores the current transactional rows instead of a stale caller snapshot", async () => {
    mocks.contest.mockResolvedValue(fixture("B"));
    await submitContestAttempt(fixture("A"), "attempt", "user", {}, { section: { question: "A" } });
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ score: 0, total: 1 }) }));
  });

  it("keeps Listening submission available when the learner flag is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.contest.mockResolvedValue(fixture("A", "LISTENING"));
    await expect(submitContestAttempt(fixture("A", "LISTENING"), "attempt", "user", {}, { section: { question: "A" } })).resolves.toBeDefined();
    expect(mocks.update).toHaveBeenCalledOnce();
  });

  it("fails without writes when the contest disappeared or the attempt belongs to another learner", async () => {
    mocks.query.mockResolvedValueOnce([]);
    await expect(submitContestAttempt(fixture(), "attempt", "user", {}, {})).rejects.toThrow();
    mocks.contest.mockResolvedValueOnce(fixture());
    mocks.attempt.mockResolvedValueOnce(null);
    await expect(submitContestAttempt(fixture(), "attempt", "other", {}, {})).rejects.toThrow();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("maps a serialization conflict to a controlled retryable failure without retrying", async () => {
    mocks.transaction.mockRejectedValueOnce(Object.assign(new Error("conflict"), { code: "P2034" }));
    await expect(submitContestAttempt(fixture(), "attempt", "user", {}, {})).rejects.toBeInstanceOf(ContestSubmissionConflict);
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("propagates unrelated failures unchanged", async () => {
    const error = Object.assign(new Error("other"), { code: "OTHER" });
    mocks.transaction.mockRejectedValueOnce(error);
    await expect(submitContestAttempt(fixture(), "attempt", "user", {}, {})).rejects.toBe(error);
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });
});
