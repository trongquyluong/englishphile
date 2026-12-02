import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ transaction: vi.fn(), query: vi.fn(), contest: vi.fn(), remove: vi.fn(), create: vi.fn(), cookieSet: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: mocks.cookieSet }) }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-only-test-secret" }));
vi.mock("@/lib/security/access-code", () => ({ verifyAccessCode: () => true, constantTimeEquals: () => true }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
import { authorizeContestAccess } from "@/lib/security/access-grant";

const unsafe = { problems: [], sections: [{ skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [] }] };
describe("private contest access grant Listening boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks(); vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.query.mockResolvedValue([{ id: "c1", visibility: "PRIVATE", accessCode: "synthetic" }]);
    mocks.contest.mockResolvedValue(unsafe);
    mocks.create.mockResolvedValue({ id: "synthetic-grant" });
    mocks.transaction.mockImplementation(async (callback) => callback({ $queryRaw: mocks.query, contest: { findUnique: mocks.contest }, contestAccessGrant: { deleteMany: mocks.remove, create: mocks.create } }));
  });
  afterEach(() => vi.unstubAllEnvs());
  it("rejects a disabled Listening contest under the lock before grant writes or cookies", async () => {
    await expect(authorizeContestAccess("u1", "c1", "synthetic")).resolves.toEqual({ authorized: false });
    expect(mocks.remove).not.toHaveBeenCalled(); expect(mocks.create).not.toHaveBeenCalled(); expect(mocks.cookieSet).not.toHaveBeenCalled();
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });
  it("allows a non-Listening private contest while the learner flag is disabled", async () => {
    mocks.contest.mockResolvedValue({ problems: [], sections: [{ skillType: "READING", audioUrl: null, transcript: null, metadata: null, questions: [] }] });
    await expect(authorizeContestAccess("u1", "c1", "synthetic")).resolves.toMatchObject({ authorized: true });
    expect(mocks.create).toHaveBeenCalledOnce(); expect(mocks.cookieSet).toHaveBeenCalledOnce();
  });
  it("allows an explicitly enabled contest through the normal workflow", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await expect(authorizeContestAccess("u1", "c1", "synthetic")).resolves.toMatchObject({ authorized: true });
    expect(mocks.create).toHaveBeenCalledOnce(); expect(mocks.cookieSet).toHaveBeenCalledOnce();
  });
});
