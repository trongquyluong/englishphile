import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(), create: vi.fn(), revoke: vi.fn(), get: vi.fn(), set: vi.fn(), delete: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $queryRaw: mocks.lookup,
  authSession: { create: mocks.create, updateMany: mocks.revoke },
} }));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: mocks.get, set: mocks.set, delete: mocks.delete,
}) }));

import { clearSession, getCurrentUser, getUserFromSessionCookie, setSession } from "@/lib/auth/session";

const secret = "synthetic-session-test-secret";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SESSION_SECRET", secret);
});
afterEach(() => vi.unstubAllEnvs());

describe("database-backed sessions", () => {
  it.each([undefined, "bad", "a".repeat(4097), ...[undefined, 1].map((sv) => {
    const body = Buffer.from(JSON.stringify({ userId: "synthetic", expiresAt: Date.now() + 60_000, sv })).toString("base64url");
    return body + "." + createHmac("sha256", secret).update(body).digest("base64url");
  })])("rejects unsupported credentials without a DB lookup", async (value) => {
    expect(await getUserFromSessionCookie(value)).toBeNull();
    expect(mocks.lookup).not.toHaveBeenCalled();
  });

  it("stores only a digest, reads current identity, and revokes before clearing the cookie", async () => {
    await setSession("synthetic", 3);
    const cookie = mocks.set.mock.calls[0][0];
    const tokenHash = mocks.create.mock.calls[0][0].data.tokenHash;
    expect(cookie).toMatchObject({ name: "englishphile_session", httpOnly: true, sameSite: "lax", path: "/" });
    expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(mocks.create.mock.calls)).not.toContain(cookie.value);
    mocks.get.mockReturnValue({ value: cookie.value });
    mocks.lookup.mockResolvedValue([{ id: "synthetic", role: "STUDENT", emailVerifiedAt: null }]);
    expect(await getCurrentUser()).toMatchObject({ id: "synthetic", role: "STUDENT" });
    expect(mocks.lookup.mock.calls[0][1]).toBe(tokenHash);

    await clearSession();
    expect(mocks.revoke).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash, revokedAt: null } }));
    expect(mocks.revoke.mock.invocationCallOrder[0]).toBeLessThan(mocks.delete.mock.invocationCallOrder[0]);
  });
});
