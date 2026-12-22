import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), queryRaw: vi.fn(), contest: vi.fn(), existing: vi.fn(), create: vi.fn(), findAttempt: vi.fn(), updateAttempt: vi.fn(), loadAttempt: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, contestAttempt: { findFirst: mocks.findAttempt, updateMany: mocks.updateAttempt, findUniqueOrThrow: mocks.loadAttempt } } }));
import { createContestAttempt, submitContestAttempt, type ContestWithProblems } from "@/lib/contests";

const unsafe = { id: "c1", status: "LIVE", contestType: "PRACTICE_CONTEST", visibility: "PUBLIC", durationMinutes: null, endsAt: null, problems: [], sections: [{ id: "s1", title: "Listening", skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [{ id: "q1", updatedAt: new Date(), type: "MCQ", metadata: null }] }] };
describe("contest mutation Listening boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    vi.stubEnv("SESSION_SECRET", "synthetic-contest-unit-test-secret");
    mocks.queryRaw.mockResolvedValue([{ id: "c1" }]);
    mocks.contest.mockResolvedValue(unsafe);
    mocks.existing.mockResolvedValue(null);
    mocks.create.mockResolvedValue({ id: "a1" });
    mocks.findAttempt.mockResolvedValue({ id: "a1", status: "IN_PROGRESS", startedAt: new Date() });
    mocks.updateAttempt.mockResolvedValue({ count: 1 });
    mocks.loadAttempt.mockResolvedValue({ id: "a1", status: "SUBMITTED" });
    mocks.transaction.mockImplementation(async (callback) => callback({ $queryRaw: mocks.queryRaw, contest: { findUnique: mocks.contest }, contestAttempt: { findFirst: mocks.existing, create: mocks.create }, contestAccessGrant: { findUnique: vi.fn() } }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("rechecks current contest content inside the start transaction before creating or resuming", async () => {
    const result = await createContestAttempt({ id: "c1" }, "u1");
    expect(result.ok).toBe(false);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.existing).not.toHaveBeenCalled();
  });

  it("rejects direct submission of a Listening contest before any mutation", async () => {
    await expect(submitContestAttempt(unsafe as unknown as ContestWithProblems, "a1", "u1", {}, {})).rejects.toThrow();
    expect(mocks.updateAttempt).not.toHaveBeenCalled();
  });

  it("keeps safe contest starts available while disabled", async () => {
    mocks.contest.mockResolvedValue({ ...unsafe, sections: [{ id: "s1", skillType: "READING", audioUrl: null, transcript: null, metadata: null, questions: [{ id: "q1", updatedAt: new Date(), type: "MCQ", metadata: null }] }] });
    const result = await createContestAttempt({ id: "c1" }, "u1");
    expect(result.ok).toBe(true);
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it("preserves contest start behavior when learner access is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const result = await createContestAttempt({ id: "c1" }, "u1");
    expect(result.ok).toBe(true);
    expect(mocks.contest).toHaveBeenCalledOnce();
    expect(mocks.create).toHaveBeenCalledOnce();
  });
});
