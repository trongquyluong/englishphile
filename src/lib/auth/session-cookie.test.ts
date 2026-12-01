import crypto from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), cookieGet: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookieGet }) }));

import { getCurrentUser, getUserFromSessionCookie } from "@/lib/auth/session";

const secret = "synthetic-session-test-secret";
function signedCookie(expiresAt: number, key = secret) {
  const body = Buffer.from(JSON.stringify({ userId: "synthetic-user", expiresAt })).toString("base64url");
  return `${body}.${crypto.createHmac("sha256", key).update(body).digest("base64url")}`;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", secret);
  mocks.findUnique.mockReset();
  mocks.cookieGet.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

it("rejects missing, malformed, expired, and forged signed sessions without database lookup", async () => {
  for (const value of [undefined, "bad", signedCookie(Date.now() - 1000), signedCookie(Date.now() + 60000, "wrong")]) {
    expect(await getUserFromSessionCookie(value)).toBeNull();
  }
  expect(mocks.findUnique).not.toHaveBeenCalled();
});

it("uses the same signed-cookie verification and database user lookup as the current-user loader", async () => {
  const user = { id: "synthetic-user", role: "ADMIN" };
  const value = signedCookie(Date.now() + 60000);
  mocks.findUnique.mockResolvedValue(user);
  mocks.cookieGet.mockReturnValue({ value });
  expect(await getUserFromSessionCookie(value)).toEqual(user);
  expect(await getCurrentUser()).toEqual(user);
  expect(mocks.findUnique).toHaveBeenCalledTimes(2);
  expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "synthetic-user" } }));
});
