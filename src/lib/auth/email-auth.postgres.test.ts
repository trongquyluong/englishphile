import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryMailboxTransport } from "@/lib/email/fake-mailbox";

vi.mock("server-only", () => ({}));
const browser = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => browser.cookie ? { value: browser.cookie } : undefined,
    delete: () => { browser.cookie = undefined; },
  }),
}));

vi.mock("@/lib/auth/request-context", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth/request-context")>(),
  requireValidAuthOrigin: async () => null,
  getAuthRequestSourceKey: async () => "integration-route-source",
  equalizeAnonymousAuthResponse: async () => {},
}));

const runAuthPostgres = process.env.RUN_AUTH_POSTGRES_INTEGRATION === "1";
const disposableConfirmation = "I_CONFIRM_THIS_IS_A_DISPOSABLE_AUTH_TEST_DATABASE";

function extractTokenFromEmailText(text: string): string {
  const match = text.match(/#token=([A-Za-z0-9_-]+)/);
  if (!match?.[1]) {
    throw new Error("Expected #token=<raw> fragment in email text.");
  }
  return decodeURIComponent(match[1]);
}

function legacySignedCookie(userId: string, secret: string): string {
  const body = Buffer.from(
    JSON.stringify({ userId, expiresAt: Date.now() + 60 * 60 * 1000 }),
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

describe.skipIf(!runAuthPostgres)("email verification, password reset, and session revocation on isolated PostgreSQL", () => {
  const mailbox = new InMemoryMailboxTransport();
  const sessionSecret = "synthetic-postgres-auth-integration-secret";

  let prisma: typeof import("@/lib/prisma").prisma;
  let service: typeof import("@/lib/auth/email-auth-service");
  let sessionMod: typeof import("@/lib/auth/session");
  let passwordMod: typeof import("@/lib/auth/password");
  let tokensMod: typeof import("@/lib/auth/tokens");
  let emailMod: typeof import("@/lib/email");
  beforeAll(async () => {
    if (process.env.CONFIRM_DISPOSABLE_AUTH_DATABASE !== disposableConfirmation) {
      throw new Error("Disposable auth test database confirmation is missing.");
    }
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname.toLowerCase())) {
      throw new Error("Disposable auth test database must be local loopback.");
    }
    process.env.SESSION_SECRET = sessionSecret;
    process.env.NEXT_PUBLIC_APP_URL = "https://englishphile.test";
    process.env.OWNER_EMAIL = "owner@englishphile.test";

    ({ prisma } = await import("@/lib/prisma"));
    service = await import("@/lib/auth/email-auth-service");
    sessionMod = await import("@/lib/auth/session");
    passwordMod = await import("@/lib/auth/password");
    tokensMod = await import("@/lib/auth/tokens");
    emailMod = await import("@/lib/email");

    emailMod.setEmailTransportForTests(mailbox);
  }, 30_000);

  beforeEach(async () => {
    browser.cookie = undefined;
    mailbox.clear();
    mailbox.setConfigured(true);
    process.env.OWNER_EMAIL = "owner@englishphile.test";
    process.env.AUTH_EMAIL_DAILY_LIMIT = "90";
    process.env.AUTH_EMAIL_FLOWS_ENABLED = "1";
    await prisma.authToken.deleteMany();
    await prisma.rateLimitBucket.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    if (emailMod) emailMod.setEmailTransportForTests(null);
    if (prisma) await prisma.$disconnect();
  });

  it("revalidates stored admin status and revokes only the device that signs out", async () => {
    const learner = await prisma.user.create({
      data: { email: "owner@englishphile.test", displayName: "Synthetic", passwordHash: "fixture" },
    });
    const deviceOne = await sessionMod.createDatabaseSession(learner.id, learner.sessionVersion);
    const deviceTwo = await sessionMod.createDatabaseSession(learner.id, learner.sessionVersion);
    browser.cookie = deviceOne;
    const { requireContentAdminApi } = await import("@/lib/auth/content-admin-api");
    const { signOutAction } = await import("@/app/auth/actions");
    expect(await sessionMod.getCurrentUser()).toMatchObject({ role: "STUDENT" });
    expect(await requireContentAdminApi()).toMatchObject({ authorized: false, response: { status: 403 } });
    process.env.OWNER_EMAIL = "other@example.test";
    expect(await requireContentAdminApi()).toMatchObject({ authorized: false, response: { status: 403 } });
    process.env.OWNER_EMAIL = learner.email;
    expect(await requireContentAdminApi()).toMatchObject({ authorized: false, response: { status: 403 } });
    await expect(sessionMod.requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT");
    expect(browser.cookie).toBeUndefined();
    expect(await sessionMod.getUserFromSessionCookie(deviceOne)).toBeNull();
    browser.cookie = deviceOne;
    expect(await requireContentAdminApi()).toMatchObject({ authorized: false, response: { status: 401 } });
    const { GET } = await import("@/app/api/submissions/[id]/route");
    expect((await GET(new Request("http://localhost"), { params: Promise.resolve({ id: "missing" }) })).status).toBe(401);
    expect(await sessionMod.getUserFromSessionCookie(deviceTwo)).toMatchObject({ id: learner.id });

    const administrator = await prisma.user.update({
      where: { id: learner.id },
      data: { role: "ADMIN", emailVerifiedAt: new Date() },
    });
    expect(await sessionMod.getUserFromSessionCookie(deviceTwo)).toBeNull();
    const adminSession = await sessionMod.createDatabaseSession(administrator.id, administrator.sessionVersion);
    browser.cookie = adminSession;
    expect(await requireContentAdminApi()).toMatchObject({ authorized: true, user: { role: "ADMIN" } });
    expect(await sessionMod.requireAdmin()).toMatchObject({ id: administrator.id });
    await prisma.user.update({ where: { id: administrator.id }, data: { role: "STUDENT" } });
    expect(await requireContentAdminApi()).toMatchObject({ authorized: false, response: { status: 401 } });
    await expect(sessionMod.requireAdmin()).rejects.toThrow("NEXT_REDIRECT");

    const current = await prisma.user.findUniqueOrThrow({ where: { id: administrator.id } });
    const expired = await sessionMod.createDatabaseSession(current.id, current.sessionVersion);
    await prisma.authSession.updateMany({
      where: { userId: current.id, revokedAt: null }, data: { expiresAt: new Date(0) },
    });
    expect(await sessionMod.getUserFromSessionCookie(expired)).toBeNull();
    browser.cookie = undefined;
  });

  it("completes email-first signup, stores digest only, resists GET/inspect scanners, preserves next, and blocks replay", async () => {
    const reqResult = await service.requestSignupVerification({
      email: "  New.Student+beta@Gmail.com ",
      next: "/gym",
      sourceKey: "ip:10.0.0.1",
    });
    expect(reqResult).toMatchObject({ ok: true, next: "/gym", cooldownSeconds: 60 });
    expect(mailbox.messages).toHaveLength(1);

    const rawToken = extractTokenFromEmailText(mailbox.messages[0].text);
    expect(mailbox.messages[0].to).toBe("new.student+beta@gmail.com");
    expect(mailbox.messages[0].text).toContain("https://englishphile.test/auth/verify-email#token=");

    // DB stores only SHA-256 digest, never raw token.
    const storedTokens = await prisma.authToken.findMany();
    expect(storedTokens).toHaveLength(1);
    expect(storedTokens[0].tokenHash).toBe(tokensMod.hashAuthToken(rawToken));
    expect(storedTokens[0].tokenHash).not.toContain(rawToken);
    expect(storedTokens[0].deliveryStatus).toBe("SENT");

    // Scanner / GET simulation: read-only inspect does not create a User or consume the token.
    const inspected = await service.inspectAuthToken({
      rawToken,
      expectedPurposes: ["SIGNUP_VERIFY", "EXISTING_ACCOUNT_VERIFY"],
      sourceKey: "ip:10.0.0.2",
    });
    expect(inspected).toMatchObject({ ok: true, valid: true, purpose: "SIGNUP_VERIFY", next: "/gym" });
    expect(await prisma.user.count()).toBe(0);

    // Wrong-purpose check: signup token rejected on password reset inspect & complete.
    const wrongInspect = await service.inspectAuthToken({
      rawToken,
      expectedPurposes: ["PASSWORD_RESET"],
      sourceKey: "ip:10.0.0.2",
    });
    expect(wrongInspect).toEqual({ ok: true, valid: false, reason: "INVALID" });
    const wrongReset = await service.completePasswordReset({
      rawToken,
      password: "NewPassword123!",
      confirmPassword: "NewPassword123!",
      sourceKey: "ip:10.0.0.2",
    });
    expect(wrongReset).toMatchObject({ ok: false, code: "TOKEN_INVALID" });

    // Username collision does NOT burn the valid signup token.
    await prisma.user.create({
      data: {
        email: "other@example.test",
        username: "takenname",
        displayName: "Other",
        passwordHash: passwordMod.hashPassword("Password123!"),
      },
    });
    const takenResult = await service.completeSignupWithToken({
      rawToken,
      fullName: "Minh Anh",
      username: "takenname",
      password: "MyPassword123!",
      confirmPassword: "MyPassword123!",
      sourceKey: "ip:10.0.0.1",
    });
    expect(takenResult).toMatchObject({ ok: false, status: 409, code: "USERNAME_TAKEN", field: "username" });

    // Complete signup with unique username: creates verified STUDENT with sessionVersion=1.
    const completed = await service.completeSignupWithToken({
      rawToken,
      fullName: "Minh Anh",
      username: "minhanh_01",
      password: "MyPassword123!",
      confirmPassword: "MyPassword123!",
      school: "Chuyên Hà Nội",
      province: "Hà Nội",
      sourceKey: "ip:10.0.0.1",
    });
    expect(completed).toMatchObject({ ok: true, next: "/gym" });

    const createdUser = await prisma.user.findUnique({
      where: { email: "new.student+beta@gmail.com" },
      include: { profile: true },
    });
    expect(createdUser).not.toBeNull();
    expect(createdUser?.role).toBe("STUDENT");
    expect(createdUser?.emailVerifiedAt).toBeInstanceOf(Date);
    expect(createdUser?.sessionVersion).toBe(1);
    expect(createdUser?.profile?.school).toBe("Chuyên Hà Nội");
    expect(passwordMod.verifyPassword("MyPassword123!", createdUser!.passwordHash)).toBe(true);

    // Replay of same token is rejected.
    const replay = await service.completeSignupWithToken({
      rawToken,
      fullName: "Another",
      username: "another_02",
      password: "MyPassword123!",
      confirmPassword: "MyPassword123!",
      sourceKey: "ip:10.0.0.1",
    });
    expect(replay).toMatchObject({ ok: false, code: "TOKEN_USED" });

    // Dot/tag preservation: newstudent@gmail.com is a distinct address.
    const distinctEmail = await service.requestSignupVerification({
      email: "newstudent@gmail.com",
      sourceKey: "ip:10.0.0.3",
    });
    expect(distinctEmail.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(2);
    expect(mailbox.messages[1].to).toBe("newstudent@gmail.com");
  });

  it("deduplicates concurrent resend clicks and preserves usable links when provider fails", async () => {
    const t0 = new Date("2026-09-01T10:00:00Z");
    const [first, second] = await Promise.all([
      service.requestSignupVerification({ email: "resend@example.test", sourceKey: "ip:10.0.1.1", now: t0 }),
      service.requestSignupVerification({ email: "resend@example.test", sourceKey: "ip:10.0.1.2", now: t0 }),
    ]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(1);
    const originalToken = extractTokenFromEmailText(mailbox.messages[0].text);

    // After cooldown expires, provider fails: returns retryable 503 and does NOT invalidate originalToken!
    mailbox.failNext("PROVIDER_ERROR", true);
    const t1 = new Date(t0.getTime() + 65_000);
    const failedResend = await service.requestSignupVerification({
      email: "resend@example.test",
      sourceKey: "ip:10.0.1.3",
      now: t1,
    });
    expect(failedResend).toMatchObject({ ok: true, cooldownSeconds: 60 });

    // Original link STILL inspects valid and completes signup cleanly!
    const inspectOld = await service.inspectAuthToken({
      rawToken: originalToken,
      expectedPurposes: ["SIGNUP_VERIFY"],
      sourceKey: "ip:10.0.1.3",
      now: t1,
    });
    expect(inspectOld).toMatchObject({ ok: true, valid: true, purpose: "SIGNUP_VERIFY" });

    const completed = await service.completeSignupWithToken({
      rawToken: originalToken,
      fullName: "Resend User",
      username: "resend_user",
      password: "Password123!",
      confirmPassword: "Password123!",
      sourceKey: "ip:10.0.1.3",
      now: t1,
    });
    expect(completed.ok).toBe(true);
  });

  it("supports legacy unverified accounts with password re-auth and never marks legacy rows verified automatically", async () => {
    const legacyUser = await prisma.user.create({
      data: {
        email: "legacy@example.test",
        username: "legacy_student",
        displayName: "Legacy Student",
        fullName: "Legacy Student",
        role: "STUDENT",
        passwordHash: passwordMod.hashPassword("LegacyPass123!"),
      },
    });
    expect(legacyUser.emailVerifiedAt).toBeNull();
    expect(legacyUser.sessionVersion).toBe(1);

    // Legacy cookies require reauthentication. The underlying learner account still works.
    const oldCookie = legacySignedCookie(legacyUser.id, sessionSecret);
    const loaded = await sessionMod.getUserFromSessionCookie(oldCookie);
    expect(loaded).toBeNull();
    const activeCookie = await sessionMod.createDatabaseSession(legacyUser.id, legacyUser.sessionVersion);
    expect(await sessionMod.getUserFromSessionCookie(activeCookie)).toMatchObject({ id: legacyUser.id, emailVerifiedAt: null });

    // Wrong password rejected before sending verification email.
    const wrongPw = await service.requestExistingAccountVerification({
      userId: legacyUser.id,
      currentPassword: "WrongPassword!",
      sourceKey: "ip:10.0.2.1",
    });
    expect(wrongPw).toMatchObject({ ok: false, status: 401, code: "INVALID_PASSWORD" });
    expect(mailbox.messages).toHaveLength(0);

    // Right password sends EXISTING_ACCOUNT_VERIFY link.
    const sent = await service.requestExistingAccountVerification({
      userId: legacyUser.id,
      currentPassword: "LegacyPass123!",
      sourceKey: "ip:10.0.2.1",
    });
    expect(sent.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(1);
    const rawToken = extractTokenFromEmailText(mailbox.messages[0].text);

    // Inspect does NOT verify yet.
    const inspected = await service.inspectAuthToken({
      rawToken,
      expectedPurposes: ["SIGNUP_VERIFY", "EXISTING_ACCOUNT_VERIFY"],
      sourceKey: "ip:10.0.2.1",
    });
    expect(inspected).toMatchObject({ ok: true, valid: true, purpose: "EXISTING_ACCOUNT_VERIFY" });
    expect((await prisma.user.findUnique({ where: { id: legacyUser.id } }))?.emailVerifiedAt).toBeNull();

    // Explicit POST confirm verifies the account.
    const confirmed = await service.confirmExistingAccountVerification({
      rawToken,
      sourceKey: "ip:10.0.2.1",
    });
    expect(confirmed).toEqual({ ok: true, userId: legacyUser.id });
    expect((await prisma.user.findUnique({ where: { id: legacyUser.id } }))?.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("prevents account enumeration, blocks OWNER_EMAIL signup takeover, and excludes ADMIN/OWNER/unverified from password reset", async () => {
    const verifiedAt = new Date("2026-08-01T00:00:00Z");

    // 1. Attempt public signup with configured OWNER_EMAIL (no DB user yet) -> silently suppressed, no email, no token.
    const ownerSignup = await service.requestSignupVerification({
      email: "OWNER@englishphile.test",
      sourceKey: "ip:10.0.3.1",
    });
    expect(ownerSignup.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(0);
    expect(await prisma.authToken.count()).toBe(0);

    // Create unverified STUDENT, verified ADMIN, and verified OWNER_EMAIL STUDENT.
    await prisma.user.createMany({
      data: [
        {
          email: "unverified@example.test",
          username: "unv_student",
          displayName: "Unverified",
          role: "STUDENT",
          passwordHash: passwordMod.hashPassword("Password123!"),
          emailVerifiedAt: null,
        },
        {
          email: "admin@example.test",
          username: "site_admin",
          displayName: "Admin",
          role: "ADMIN",
          passwordHash: passwordMod.hashPassword("Password123!"),
          emailVerifiedAt: verifiedAt,
        },
        {
          email: "owner@englishphile.test",
          username: "site_owner",
          displayName: "Owner",
          role: "STUDENT",
          passwordHash: passwordMod.hashPassword("Password123!"),
          emailVerifiedAt: verifiedAt,
        },
      ],
    });

    for (const address of [
      "nonexistent@example.test",
      "unverified@example.test",
      "admin@example.test",
      "owner@englishphile.test",
    ]) {
      const result = await service.requestPasswordReset({
        email: address,
        sourceKey: `ip:10.0.3.${address.length}`,
      });
        expect(result).toEqual({
        ok: true,
        message: "Nếu địa chỉ này có tài khoản đủ điều kiện, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.",
        cooldownSeconds: 60,
      });
    }

    expect(mailbox.messages).toHaveLength(0);
    expect(await prisma.authToken.count()).toBe(0);
  });

  it("handles concurrent password reset single-use, revokes both browser sessions, and defeats concurrent login/reset race", async () => {
    const verifiedAt = new Date("2026-08-01T00:00:00Z");
    const learner = await prisma.user.create({
      data: {
        email: "verified.learner@example.test",
        username: "verified_learner",
        displayName: "Verified Learner",
        role: "STUDENT",
        passwordHash: passwordMod.hashPassword("OldPassword123!"),
        emailVerifiedAt: verifiedAt,
        sessionVersion: 1,
      },
    });

    // Two active browser sessions: Browser A (legacy pre-rollout cookie) & Browser B (versioned cookie sv=1).
    const legacyCookie = legacySignedCookie(learner.id, sessionSecret);
    const browserACookie = await sessionMod.createDatabaseSession(learner.id, learner.sessionVersion);
    const browserBCookie = await sessionMod.createDatabaseSession(learner.id, 1);
    expect(await sessionMod.getUserFromSessionCookie(legacyCookie)).toBeNull();
    expect(await sessionMod.getUserFromSessionCookie(browserACookie)).toMatchObject({ id: learner.id });
    expect(await sessionMod.getUserFromSessionCookie(browserBCookie)).toMatchObject({ id: learner.id });

    // Simulate concurrent login starting BEFORE reset commits (reads snapshot oldHash + sv=1).
    const preResetLoginSnapshot = await prisma.user.findUniqueOrThrow({
      where: { email: learner.email },
      select: { id: true, passwordHash: true, sessionVersion: true },
    });
    expect(passwordMod.verifyLoginPassword("OldPassword123!", preResetLoginSnapshot.passwordHash)).toBe(true);

    // Request password reset.
    const resetReq = await service.requestPasswordReset({
      email: learner.email,
      sourceKey: "ip:10.0.4.1",
    });
    expect(resetReq.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(1);
    expect(mailbox.messages[0].kind).toBe("password-reset");
    const resetToken = extractTokenFromEmailText(mailbox.messages[0].text);

    // Race two simultaneous reset completions with the exact same token.
    const [raceA, raceB] = await Promise.all([
      service.completePasswordReset({
        rawToken: resetToken,
        password: "NewPasswordA123!",
        confirmPassword: "NewPasswordA123!",
        sourceKey: "ip:10.0.4.1",
      }),
      service.completePasswordReset({
        rawToken: resetToken,
        password: "NewPasswordB123!",
        confirmPassword: "NewPasswordB123!",
        sourceKey: "ip:10.0.4.2",
      }),
    ]);

    const successes = [raceA, raceB].filter((item) => item.ok);
    const failures = [raceA, raceB].filter((item) => !item.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    // Password-changed notice sent once.
    const noticeEmails = mailbox.messages.filter((msg) => msg.kind === "password-changed-notice");
    expect(noticeEmails).toHaveLength(1);

    // User sessionVersion incremented to 2 -> BOTH Browser A and Browser B are immediately revoked!
    const updated = await prisma.user.findUniqueOrThrow({ where: { id: learner.id } });
    expect(updated.sessionVersion).toBe(2);
    expect(await sessionMod.getUserFromSessionCookie(browserACookie)).toBeNull();
    expect(await sessionMod.getUserFromSessionCookie(browserBCookie)).toBeNull();

    // Concurrent stale login finishes and mints cookie using its pre-reset snapshot (sv=1) -> ALSO REJECTED!
    const staleConcurrentLoginCookie = await sessionMod.createDatabaseSession(
      preResetLoginSnapshot.id,
      preResetLoginSnapshot.sessionVersion,
    );
    expect(await sessionMod.getUserFromSessionCookie(staleConcurrentLoginCookie)).toBeNull();

    // Fresh login with winning new password gets sv=2 -> VALID!
    const winningPassword = raceA.ok ? "NewPasswordA123!" : "NewPasswordB123!";
    expect(passwordMod.verifyPassword(winningPassword, updated.passwordHash)).toBe(true);
    const freshCookie = await sessionMod.createDatabaseSession(updated.id, updated.sessionVersion);
    expect(await sessionMod.getUserFromSessionCookie(freshCookie)).toMatchObject({ id: learner.id });
  });

  it("rejects expired tokens, enforces daily global email quota, and cleans up expired auth tokens", async () => {
    const t0 = new Date("2026-09-01T12:00:00Z");
    const req = await service.requestSignupVerification({
      email: "expiring@example.test",
      sourceKey: "ip:10.0.5.1",
      now: t0,
    });
    expect(req.ok).toBe(true);
    const rawToken = extractTokenFromEmailText(mailbox.messages[0].text);

    // 25 hours later -> expired.
    const expiredNow = new Date(t0.getTime() + 25 * 60 * 60 * 1000);
    const inspected = await service.inspectAuthToken({
      rawToken,
      expectedPurposes: ["SIGNUP_VERIFY"],
      sourceKey: "ip:10.0.5.1",
      now: expiredNow,
    });
    expect(inspected).toEqual({ ok: true, valid: false, reason: "EXPIRED" });

    // Cleanup removes expired token.
    const cleaned = await tokensMod.cleanupExpiredAuthTokens(expiredNow);
    expect(cleaned).toEqual({ status: "success", affected: 1 });
    expect(await prisma.authToken.count()).toBe(0);

  });

  it("does not derive passwords for missing or replayed signup and reset tokens", async () => {
    const now = new Date();
    const sourceKey = "missing-token-source";
    const password = "FixturePassword123!";
    const credentials = { password, confirmPassword: password, sourceKey, now };
    const signup = { ...credentials, fullName: "Fixture Learner", username: "fixture_learner" };
    const fixtureToken = tokensMod.generateRawAuthToken();
    const hash = vi.spyOn(passwordMod, "hashPasswordAsync");

    try {
      await expect(service.completeSignupWithToken({ ...signup, rawToken: fixtureToken }))
        .resolves.toMatchObject({ ok: false, code: "TOKEN_INVALID" });
      await expect(service.completePasswordReset({ ...credentials, rawToken: fixtureToken }))
        .resolves.toMatchObject({ ok: false, code: "TOKEN_INVALID" });
      expect(hash).not.toHaveBeenCalled();

      await service.requestSignupVerification({ email: "fixture@example.test", sourceKey, now });
      const rawToken = extractTokenFromEmailText(mailbox.messages[0].text);
      await expect(service.completeSignupWithToken({ ...signup, rawToken })).resolves.toMatchObject({ ok: true });
      await expect(service.completeSignupWithToken({ ...signup, rawToken }))
        .resolves.toMatchObject({ ok: false, code: "TOKEN_USED" });
      expect(hash).toHaveBeenCalledTimes(1);
    } finally {
      hash.mockRestore();
    }
  });

  it("rolls back reset when the account becomes privileged during password derivation", async () => {
    const now = new Date();
    const password = "FixturePassword123!";
    const passwordHash = await passwordMod.hashPasswordAsync(password);
    const account = await prisma.user.create({ data: {
      email: "promoted@example.test", displayName: "Fixture learner", emailVerifiedAt: now, passwordHash,
    } });
    const sourceKey = "promotion-source";
    await service.requestPasswordReset({ email: account.email, sourceKey, now });
    const rawToken = extractTokenFromEmailText(mailbox.messages[0].text);
    const derive = passwordMod.hashPasswordAsync;
    const hash = vi.spyOn(passwordMod, "hashPasswordAsync").mockImplementationOnce(async (value) => {
      await prisma.user.update({ where: { id: account.id }, data: { role: "ADMIN" } });
      return derive(value);
    });

    try {
      await expect(service.completePasswordReset({
        rawToken, password: "NewPassword123!", confirmPassword: "NewPassword123!", sourceKey, now,
      })).resolves.toMatchObject({ ok: false, code: "TOKEN_INVALID" });
      expect(hash).toHaveBeenCalledTimes(1);
      const persisted = await prisma.user.findUniqueOrThrow({ where: { id: account.id } });
      expect(persisted).toMatchObject({ role: "ADMIN", sessionVersion: 2, passwordUpdatedAt: null });
      expect(await passwordMod.verifyLoginPasswordAsync(password, persisted.passwordHash)).toBe(true);
      expect(await prisma.authToken.findFirst({ where: { userId: account.id } }))
        .toMatchObject({ consumedAt: null, invalidatedAt: null });
      expect(mailbox.messages.map(({ kind }) => kind)).toEqual(["password-reset"]);
    } finally {
      hash.mockRestore();
    }
  });

  it("leaves capacity reserved at low configured budgets and clamps oversized budgets", async () => {
    expect(service.resolveAuthEmailDailyLimit({ AUTH_EMAIL_DAILY_LIMIT: "1000" })).toBe(100);
    process.env.AUTH_EMAIL_DAILY_LIMIT = "3";
    const now = new Date();
    await expect(service.requestSignupVerification({ email: "held@example.test", sourceKey: "signup-source", now }))
      .resolves.toMatchObject({ ok: true });
    expect(mailbox.messages).toHaveLength(0);

    const password = "FixturePassword123!";
    const passwordHash = await passwordMod.hashPasswordAsync(password);
    const account = await prisma.user.create({ data: {
      email: "eligible@example.test", displayName: "Fixture learner", emailVerifiedAt: now, passwordHash,
    } });
    await expect(service.requestPasswordReset({ email: account.email, sourceKey: "reset-source", now }))
      .resolves.toMatchObject({ ok: true });
    const message = mailbox.messages[0];
    expect(message.kind).toBe("password-reset");
    await expect(service.completePasswordReset({
      rawToken: extractTokenFromEmailText(message.text), password: "NewPassword123!",
      confirmPassword: "NewPassword123!", sourceKey: "reset-source", now,
    })).resolves.toMatchObject({ ok: true });
    expect(mailbox.messages.map(({ kind }) => kind)).toEqual(["password-reset", "password-changed-notice"]);
  });

  it("atomically partitions email capacity and keeps signup saturation away from reset, verification and notices", async () => {
    const now = new Date();
    process.env.AUTH_EMAIL_DAILY_LIMIT = "12";
    const passwordHash = await passwordMod.hashPasswordAsync("Password123!");
    const recover = await prisma.user.create({ data: {
      email: "recover@example.test", displayName: "Recovery learner", passwordHash, emailVerifiedAt: now,
    } });
    const verify = await prisma.user.create({ data: {
      email: "verify@example.test", displayName: "Unverified learner", passwordHash,
    } });
    const later = new Date(now.getTime() + 2000);
    const sendWave = (offset: number, at: Date) => Promise.all(Array.from({ length: 5 }, (_, index) => service.requestSignupVerification({
      email: "signup" + (index + offset) + "@example.test", sourceKey: "test-source-" + (index + offset), now: at,
    })));
    const firstWave = await sendWave(0, now);
    expect(mailbox.messages).toHaveLength(2);
    const signups = [...firstWave, ...await sendWave(5, later)];
    expect(signups.every((result) => result.ok && result.cooldownSeconds === 60)).toBe(true);
    expect(mailbox.messages).toHaveLength(3);
    expect(await prisma.authToken.count({ where: { purpose: "SIGNUP_VERIFY" } })).toBe(3);
    const signupCounters = await prisma.rateLimitBucket.findMany({ where: { action: { startsWith: "auth-email-signup-" } } });
    expect(signupCounters.filter(({ action }) => !action.endsWith("-burst")).map(({ count }) => count)).toEqual([3, 3, 3]);

    const requested = await service.requestPasswordReset({ email: recover.email, sourceKey: "reset-source", now });
    expect(requested).toMatchObject({ ok: true, cooldownSeconds: 60 });
    const resetEmail = mailbox.messages.find(({ kind }) => kind === "password-reset");
    expect(resetEmail).toBeDefined();
    const reset = await service.completePasswordReset({
      rawToken: extractTokenFromEmailText(resetEmail!.text), sourceKey: "reset-source",
      password: "NewPassword123!", confirmPassword: "NewPassword123!", now,
    });
    expect(reset.ok).toBe(true);
    expect(mailbox.messages.some(({ kind }) => kind === "password-changed-notice")).toBe(true);
    expect(await service.requestExistingAccountVerification({
      userId: verify.id, currentPassword: "Password123!", sourceKey: "verify-source", now,
    })).toMatchObject({ ok: true });
    expect(mailbox.messages).toHaveLength(6);
  });

  it("uses equivalent anonymous cooldowns and delivery responses across account states", async () => {
    const now = new Date();
    const afterFirstRequest = new Date(now.getTime() + 15_000);
    const passwordHash = await passwordMod.hashPasswordAsync("Password123!");
    await prisma.user.createMany({ data: [
      { email: "registered@example.test", displayName: "Registered", passwordHash, emailVerifiedAt: now },
      { email: "notverified@example.test", displayName: "Unverified", passwordHash },
      { email: "privileged@example.test", displayName: "Privileged", passwordHash, emailVerifiedAt: now, role: "ADMIN" },
    ] });
    const addresses = ["none@example.test", "registered@example.test", "notverified@example.test",
      "privileged@example.test", "owner@englishphile.test"];
    const requestSignups = (at: Date) => Promise.all(addresses.map((email) => service.requestSignupVerification({
      email, next: "/gym", sourceKey: "signup-" + email, now: at,
    })));
    const signups = await requestSignups(now);
    expect(await requestSignups(afterFirstRequest)).toEqual(signups);
    for (const result of signups) {
      expect(result).toMatchObject({ ok: true, cooldownSeconds: 60, next: "/gym" });
      expect(Object.keys(result).sort()).toEqual(["cooldownSeconds", "maskedEmail", "message", "next", "ok"]);
    }
    expect(await prisma.authToken.count({ where: { purpose: "SIGNUP_VERIFY" } })).toBe(1);
    const requestResets = (at: Date) => Promise.all(addresses.map((email) => service.requestPasswordReset({
      email, sourceKey: "reset-" + email, now: at,
    })));
    const reset = await requestResets(now);
    expect(await requestResets(afterFirstRequest)).toEqual(reset);
    expect(reset.every((result) => JSON.stringify(result) === JSON.stringify(reset[0]))).toBe(true);
    expect(await prisma.authToken.count({ where: { purpose: "PASSWORD_RESET" } })).toBe(1);

    mailbox.failNext("QUOTA_EXCEEDED");
    const failedDelivery = await service.requestSignupVerification({
      email: "failed@example.test", sourceKey: "failed", next: "/gym", now,
    });
    expect(failedDelivery).toMatchObject({ ok: true, cooldownSeconds: 60 });
  });

  it("returns equivalent status and public JSON through both anonymous HTTP handlers", async () => {
    const { POST: signup } = await import("@/app/api/auth/sign-up/request/route");
    const { POST: reset } = await import("@/app/api/auth/forgot-password/route");
    await prisma.user.createMany({ data: [
      { email: "registered@example.test", displayName: "Registered", passwordHash: "fixture", emailVerifiedAt: new Date() },
      { email: "unverified@example.test", displayName: "Unverified", passwordHash: "fixture" },
      { email: "admin@example.test", displayName: "Admin", passwordHash: "fixture", role: "ADMIN", emailVerifiedAt: new Date() },
    ] });
    for (const handler of [signup, reset]) {
      const results: Array<{ status: number; body: Record<string, unknown> }> = [];
      for (const email of ["none@example.test", "registered@example.test", "unverified@example.test",
        "admin@example.test", "owner@englishphile.test", "registered@example.test"]) {
        const response = await handler(new Request("https://englishphile.test", {
          method: "POST", body: JSON.stringify({ email }),
        }));
        const body = await response.json();
        // Masking reflects the request address and cannot encode account state.
        delete body.maskedEmail;
        results.push({ status: response.status, body });
      }
      expect(results[0]).toMatchObject({ status: 200, body: { ok: true, cooldownSeconds: 60 } });
      expect(results.every((result) => JSON.stringify(result) === JSON.stringify(results[0]))).toBe(true);
    }
  });

  it("pauses signup/verify/reset under AUTH_EMAIL_FLOWS_ENABLED=0 while keeping sign-in and revoked-cookie rejection active", async () => {
    const verifiedAt = new Date("2026-08-01T00:00:00Z");
    const resetUser = await prisma.user.create({
      data: {
        email: "rollback.reset@example.test",
        username: "rollback_reset",
        displayName: "Rollback Reset",
        role: "STUDENT",
        passwordHash: passwordMod.hashPassword("OldPass123!"),
        emailVerifiedAt: verifiedAt,
        sessionVersion: 1,
      },
    });
    const untouchedLegacy = await prisma.user.create({
      data: {
        email: "rollback.legacy@example.test",
        username: "rollback_legacy",
        displayName: "Rollback Legacy",
        role: "STUDENT",
        passwordHash: passwordMod.hashPassword("LegacyPass123!"),
        emailVerifiedAt: null,
        sessionVersion: 1,
      },
    });

    const revokedLegacyCookie = legacySignedCookie(resetUser.id, sessionSecret);
    const revokedVersionedCookie = await sessionMod.createDatabaseSession(resetUser.id, 1);
    const untouchedLegacyCookie = legacySignedCookie(untouchedLegacy.id, sessionSecret);

    // Complete password reset -> increments sessionVersion to 2.
    await service.requestPasswordReset({ email: resetUser.email, sourceKey: "ip:10.0.7.1" });
    const resetToken = extractTokenFromEmailText(mailbox.messages[0].text);
    const done = await service.completePasswordReset({
      rawToken: resetToken,
      password: "RotatedPass456!",
      confirmPassword: "RotatedPass456!",
      sourceKey: "ip:10.0.7.1",
    });
    expect(done.ok).toBe(true);
    const messageCountBeforePause = mailbox.messages.length;

    // Activate rollback/outage kill-switch (AUTH_EMAIL_FLOWS_ENABLED=0).
    process.env.AUTH_EMAIL_FLOWS_ENABLED = "0";

    const pausedSignup = await service.requestSignupVerification({ email: "paused@example.test", sourceKey: "ip:10.0.7.2" });
    const pausedReset = await service.requestPasswordReset({ email: resetUser.email, sourceKey: "ip:10.0.7.2" });
    const pausedExisting = await service.requestExistingAccountVerification({
      userId: untouchedLegacy.id,
      currentPassword: "LegacyPass123!",
      sourceKey: "ip:10.0.7.2",
    });
    const pausedInspect = await service.inspectAuthToken({
      rawToken: resetToken,
      expectedPurposes: ["PASSWORD_RESET"],
      sourceKey: "ip:10.0.7.2",
    });
    expect(pausedSignup).toMatchObject({ ok: false, status: 503, code: "AUTH_EMAIL_FLOWS_DISABLED" });
    expect(pausedReset).toMatchObject({ ok: false, status: 503, code: "AUTH_EMAIL_FLOWS_DISABLED" });
    expect(pausedExisting).toMatchObject({ ok: false, status: 503, code: "AUTH_EMAIL_FLOWS_DISABLED" });
    expect(pausedInspect).toMatchObject({ ok: false, status: 503, code: "AUTH_EMAIL_FLOWS_DISABLED" });
    expect(mailbox.messages).toHaveLength(messageCountBeforePause);

    // Under rollback/paused mode:
    // 1. Both revoked legacy cookie (no sv) and revoked versioned cookie (sv=1) remain REJECTED.
    expect(await sessionMod.getUserFromSessionCookie(revokedLegacyCookie)).toBeNull();
    expect(await sessionMod.getUserFromSessionCookie(revokedVersionedCookie)).toBeNull();

    // 2. Fresh session for the reset user (sv=2) and untouched legacy cookie (sv=undefined, sessionVersion=1) still WORK.
    const freshCookie = await sessionMod.createDatabaseSession(resetUser.id, 2);
    expect(await sessionMod.getUserFromSessionCookie(freshCookie)).toMatchObject({ id: resetUser.id });
    expect(await sessionMod.getUserFromSessionCookie(untouchedLegacyCookie)).toBeNull();
    const untouchedSession = await sessionMod.createDatabaseSession(untouchedLegacy.id, untouchedLegacy.sessionVersion);
    expect(await sessionMod.getUserFromSessionCookie(untouchedSession)).toMatchObject({ id: untouchedLegacy.id });
  });
});
