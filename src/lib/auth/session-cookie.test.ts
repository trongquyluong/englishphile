import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), cookieGet: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookieGet }) }));

import {
  createSessionCookieValue,
  getCurrentUser,
  getUserFromSessionCookie,
  isSessionVersionValid,
} from "@/lib/auth/session";

const secret = "synthetic-session-test-secret";

function signedCookie(payload: Record<string, unknown>, key = secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${crypto.createHmac("sha256", key).update(body).digest("base64url")}`;
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", secret);
  mocks.findUnique.mockReset();
  mocks.cookieGet.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("signed session cookie and per-account sessionVersion revocation", () => {
  it("rejects missing, malformed, expired, forged, and invalid-sv signed sessions without database lookup", async () => {
    for (const value of [
      undefined,
      "bad",
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() - 1000 }),
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() + 60000 }, "wrong"),
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() + 60000, sv: 0 }),
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() + 60000, sv: -1 }),
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() + 60000, sv: 1.5 }),
      signedCookie({ userId: "synthetic-user", expiresAt: Date.now() + 60000, sv: "1" }),
    ]) {
      expect(await getUserFromSessionCookie(value)).toBeNull();
    }
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("uses the same signed-cookie verification and database user lookup as the current-user loader", async () => {
    const dbUser = {
      id: "synthetic-user",
      email: "admin@example.test",
      username: "admin",
      displayName: "Admin",
      fullName: "Admin",
      role: "ADMIN" as const,
      emailVerifiedAt: null,
      sessionVersion: 1,
      createdAt: new Date("2026-07-01T00:00:00Z"),
    };
    const expectedUser = {
      id: dbUser.id,
      email: dbUser.email,
      username: dbUser.username,
      displayName: dbUser.displayName,
      fullName: dbUser.fullName,
      role: dbUser.role,
      emailVerifiedAt: dbUser.emailVerifiedAt,
      createdAt: dbUser.createdAt,
    };
    const value = createSessionCookieValue("synthetic-user", 1);
    mocks.findUnique.mockResolvedValue(dbUser);
    mocks.cookieGet.mockReturnValue({ value });

    expect(await getUserFromSessionCookie(value)).toEqual(expectedUser);
    expect(await getCurrentUser()).toEqual(expectedUser);
    expect(mocks.findUnique).toHaveBeenCalledTimes(2);
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "synthetic-user" } }));
  });

  it("keeps legacy cookies without sv valid during rollout at sessionVersion=1 and revokes them at sessionVersion>=2", async () => {
    const legacyCookie = signedCookie({ userId: "legacy-user", expiresAt: Date.now() + 60000 });
    const baseUser = {
      id: "legacy-user",
      email: "legacy@example.test",
      username: "legacy",
      displayName: "Legacy",
      fullName: "Legacy",
      role: "STUDENT" as const,
      emailVerifiedAt: null,
      createdAt: new Date("2026-07-01T00:00:00Z"),
    };

    mocks.findUnique.mockResolvedValueOnce({ ...baseUser, sessionVersion: 1 });
    expect(await getUserFromSessionCookie(legacyCookie)).toMatchObject({ id: "legacy-user", emailVerifiedAt: null });

    mocks.findUnique.mockResolvedValueOnce({ ...baseUser, sessionVersion: 2 });
    expect(await getUserFromSessionCookie(legacyCookie)).toBeNull();
  });

  it("rejects versioned cookies from prior session versions after revocation", async () => {
    const oldCookie = createSessionCookieValue("learner-1", 1);
    const newCookie = createSessionCookieValue("learner-1", 2);
    const dbUser = {
      id: "learner-1",
      email: "learner@example.test",
      username: "learner",
      displayName: "Learner",
      fullName: "Learner",
      role: "STUDENT" as const,
      emailVerifiedAt: new Date("2026-07-02T00:00:00Z"),
      sessionVersion: 2,
      createdAt: new Date("2026-07-01T00:00:00Z"),
    };

    mocks.findUnique.mockResolvedValue(dbUser);
    expect(await getUserFromSessionCookie(oldCookie)).toBeNull();
    expect(await getUserFromSessionCookie(newCookie)).toMatchObject({ id: "learner-1" });
    expect(isSessionVersionValid(undefined, 1)).toBe(true);
    expect(isSessionVersionValid(undefined, 2)).toBe(false);
    expect(isSessionVersionValid(2, 2)).toBe(true);
    expect(isSessionVersionValid(1, 2)).toBe(false);
  });
});
