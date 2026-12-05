import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryMailboxTransport } from "@/lib/email/fake-mailbox";

vi.mock("server-only", () => ({}));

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
  const pendingPostTasks: Promise<void>[] = [];
  const sessionSecret = "synthetic-postgres-auth-integration-secret";

  let prisma: typeof import("@/lib/prisma").prisma;
  let service: typeof import("@/lib/auth/email-auth-service");
  let sessionMod: typeof import("@/lib/auth/session");
  let passwordMod: typeof import("@/lib/auth/password");
  let tokensMod: typeof import("@/lib/auth/tokens");
  let emailMod: typeof import("@/lib/email");
  let postResponseMod: typeof import("@/lib/auth/post-response");

  async function flushPostTasks() {
    while (pendingPostTasks.length > 0) {
      const batch = pendingPostTasks.splice(0, pendingPostTasks.length);
      await Promise.all(batch);
    }
  }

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
    postResponseMod = await import("@/lib/auth/post-response");

    emailMod.setEmailTransportForTests(mailbox);
    postResponseMod.setPostResponseRunnerForTests((task) => {
      pendingPostTasks.push(task());
    });
  }, 30_000);

  beforeEach(async () => {
    mailbox.clear();
    mailbox.setConfigured(true);
    pendingPostTasks.length = 0;
    process.env.OWNER_EMAIL = "owner@englishphile.test";
    process.env.AUTH_EMAIL_DAILY_LIMIT = "90";
    process.env.AUTH_EMAIL_FLOWS_ENABLED = "1";
    await prisma.authToken.deleteMany();
    await prisma.rateLimitBucket.deleteMany();
    await prisma.user.deleteMany();
  });

  afterEach(async () => {
    await flushPostTasks();
  });

  afterAll(async () => {
    if (emailMod) emailMod.setEmailTransportForTests(null);
    if (postResponseMod) postResponseMod.setPostResponseRunnerForTests(null);
    if (prisma) await prisma.$disconnect();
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
    expect(failedResend).toMatchObject({ ok: false, status: 503, code: "EMAIL_DELIVERY_FAILED" });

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

    // Pre-rollout legacy cookie (no sv claim) continues to work while sessionVersion === 1.
    const oldCookie = legacySignedCookie(legacyUser.id, sessionSecret);
    const loaded = await sessionMod.getUserFromSessionCookie(oldCookie);
    expect(loaded).toMatchObject({ id: legacyUser.id, emailVerifiedAt: null });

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
      await flushPostTasks();
      expect(result).toEqual({
        ok: true,
        message: "Nếu địa chỉ này có tài khoản đủ điều kiện, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.",
        cooldownSeconds: 60,
      });
    }

    expect(mailbox.messages).toHaveLength(0);
    expect(await prisma.authToken.count()).toBe(0);
  });

  it("handles concurrent password reset single-use, revokes two browser sessions (legacy + versioned), and defeats concurrent login/reset race", async () => {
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
    const browserALegacyCookie = legacySignedCookie(learner.id, sessionSecret);
    const browserBVersionedCookie = sessionMod.createSessionCookieValue(learner.id, 1);
    expect(await sessionMod.getUserFromSessionCookie(browserALegacyCookie)).toMatchObject({ id: learner.id });
    expect(await sessionMod.getUserFromSessionCookie(browserBVersionedCookie)).toMatchObject({ id: learner.id });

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
    await flushPostTasks();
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
    await flushPostTasks();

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
    expect(await sessionMod.getUserFromSessionCookie(browserALegacyCookie)).toBeNull();
    expect(await sessionMod.getUserFromSessionCookie(browserBVersionedCookie)).toBeNull();

    // Concurrent stale login finishes and mints cookie using its pre-reset snapshot (sv=1) -> ALSO REJECTED!
    const staleConcurrentLoginCookie = sessionMod.createSessionCookieValue(
      preResetLoginSnapshot.id,
      preResetLoginSnapshot.sessionVersion,
    );
    expect(await sessionMod.getUserFromSessionCookie(staleConcurrentLoginCookie)).toBeNull();

    // Fresh login with winning new password gets sv=2 -> VALID!
    const winningPassword = raceA.ok ? "NewPasswordA123!" : "NewPasswordB123!";
    expect(passwordMod.verifyPassword(winningPassword, updated.passwordHash)).toBe(true);
    const freshCookie = sessionMod.createSessionCookieValue(updated.id, updated.sessionVersion);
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

    // Daily global email cap enforcement (fresh UTC day).
    const capDay = new Date("2026-09-02T12:00:00Z");
    process.env.AUTH_EMAIL_DAILY_LIMIT = "2";
    const r1 = await service.requestSignupVerification({ email: "cap1@example.test", sourceKey: "ip:10.0.5.2", now: capDay });
    const r2 = await service.requestSignupVerification({ email: "cap2@example.test", sourceKey: "ip:10.0.5.3", now: capDay });
    const r3 = await service.requestSignupVerification({ email: "cap3@example.test", sourceKey: "ip:10.0.5.4", now: capDay });
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3).toMatchObject({ ok: false, status: 503, code: "EMAIL_QUOTA_EXCEEDED" });
  });

  it("separates request rate limits from email send quota and includes password-changed notice in send budget", async () => {
    const day = new Date("2026-09-03T10:00:00Z");
    const dayKey = "2026-09-03";
    process.env.AUTH_EMAIL_DAILY_LIMIT = "3";

    await prisma.user.createMany({
      data: [
        {
          email: "unverified.quota@example.test",
          username: "unv_quota",
          displayName: "Unverified",
          role: "STUDENT",
          passwordHash: passwordMod.hashPassword("Password123!"),
          emailVerifiedAt: null,
        },
        {
          email: "admin.quota@example.test",
          username: "adm_quota",
          displayName: "Admin",
          role: "ADMIN",
          passwordHash: passwordMod.hashPassword("Password123!"),
          emailVerifiedAt: day,
        },
      ],
    });

    // Ineligible reset requests still hit request rate limits (6th for same address -> 429)
    // but deduct ZERO from the actual email-send daily quota.
    for (let i = 0; i < 5; i += 1) {
      const res = await service.requestPasswordReset({
        email: "missing.quota@example.test",
        sourceKey: `ip:10.0.6.${i}`,
        now: day,
      });
      await flushPostTasks();
      expect(res).toMatchObject({
        ok: true,
        message: "Nếu địa chỉ này có tài khoản đủ điều kiện, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.",
      });
    }
    const sixthIneligible = await service.requestPasswordReset({
      email: "missing.quota@example.test",
      sourceKey: "ip:10.0.6.99",
      now: day,
    });
    expect(sixthIneligible).toMatchObject({ ok: false, status: 429, code: "RATE_LIMITED" });

    for (const ineligible of ["unverified.quota@example.test", "admin.quota@example.test", "owner@englishphile.test"]) {
      const res = await service.requestPasswordReset({ email: ineligible, sourceKey: "ip:10.0.6.50", now: day });
      await flushPostTasks();
      expect(res.ok).toBe(true);
    }

    const bucketBeforeSends = await prisma.rateLimitBucket.findUnique({
      where: { action_subject: { action: "auth-email-send-daily", subject: dayKey } },
    });
    expect(bucketBeforeSends).toBeNull();
    expect(mailbox.messages).toHaveLength(0);

    // 1) Actual signup email deducts 1 from send quota.
    const signup1 = await service.requestSignupVerification({
      email: "budget.learner@example.test",
      sourceKey: "ip:10.0.6.60",
      now: day,
    });
    expect(signup1.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(1);

    // 2) Cooldown resends still hit request rate limits, do NOT send, and do NOT deduct send quota.
    const cooldownResend1 = await service.requestSignupVerification({
      email: "budget.learner@example.test",
      sourceKey: "ip:10.0.6.60",
      now: new Date(day.getTime() + 10_000),
    });
    const cooldownResend2 = await service.requestSignupVerification({
      email: "budget.learner@example.test",
      sourceKey: "ip:10.0.6.60",
      now: new Date(day.getTime() + 20_000),
    });
    expect(cooldownResend1.ok).toBe(true);
    expect(cooldownResend2.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(1);

    const afterSignupAndCooldown = await prisma.rateLimitBucket.findUnique({
      where: { action_subject: { action: "auth-email-send-daily", subject: dayKey } },
    });
    expect(afterSignupAndCooldown?.count).toBe(1);

    // 3) Complete signup, then request password reset (#2) and complete it -> password-changed notice (#3).
    const signupToken = extractTokenFromEmailText(mailbox.messages[0].text);
    const completed = await service.completeSignupWithToken({
      rawToken: signupToken,
      fullName: "Budget Learner",
      username: "budget_learner",
      password: "Password123!",
      confirmPassword: "Password123!",
      sourceKey: "ip:10.0.6.60",
      now: new Date(day.getTime() + 30_000),
    });
    expect(completed.ok).toBe(true);

    const resetReq = await service.requestPasswordReset({
      email: "budget.learner@example.test",
      sourceKey: "ip:10.0.6.61",
      now: new Date(day.getTime() + 40_000),
    });
    await flushPostTasks();
    expect(resetReq.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(2);
    expect(mailbox.messages[1].kind).toBe("password-reset");

    const resetToken = extractTokenFromEmailText(mailbox.messages[1].text);
    const resetDone = await service.completePasswordReset({
      rawToken: resetToken,
      password: "NewPassword123!",
      confirmPassword: "NewPassword123!",
      sourceKey: "ip:10.0.6.61",
      now: new Date(day.getTime() + 50_000),
    });
    await flushPostTasks();
    expect(resetDone.ok).toBe(true);
    expect(mailbox.messages).toHaveLength(3);
    expect(mailbox.messages[2].kind).toBe("password-changed-notice");

    const afterNotice = await prisma.rateLimitBucket.findUnique({
      where: { action_subject: { action: "auth-email-send-daily", subject: dayKey } },
    });
    expect(afterNotice?.count).toBe(3);

    // 4) Daily budget is now exhausted (3/3):
    //    - Forgot password for another eligible user STILL stays neutral and sends 0 emails.
    //    - New signup returns retryable 503 EMAIL_QUOTA_EXCEEDED and sends 0 emails.
    await prisma.user.create({
      data: {
        email: "second.verified@example.test",
        username: "second_verified",
        displayName: "Second Verified",
        role: "STUDENT",
        passwordHash: passwordMod.hashPassword("Password123!"),
        emailVerifiedAt: day,
      },
    });
    const overBudgetReset = await service.requestPasswordReset({
      email: "second.verified@example.test",
      sourceKey: "ip:10.0.6.62",
      now: new Date(day.getTime() + 60_000),
    });
    await flushPostTasks();
    expect(overBudgetReset).toEqual({
      ok: true,
      message: "Nếu địa chỉ này có tài khoản đủ điều kiện, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.",
      cooldownSeconds: 60,
    });
    expect(mailbox.messages).toHaveLength(3);

    const overBudgetSignup = await service.requestSignupVerification({
      email: "overbudget@example.test",
      sourceKey: "ip:10.0.6.63",
      now: new Date(day.getTime() + 60_000),
    });
    expect(overBudgetSignup).toMatchObject({ ok: false, status: 503, code: "EMAIL_QUOTA_EXCEEDED" });
    expect(mailbox.messages).toHaveLength(3);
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
    const revokedVersionedCookie = sessionMod.createSessionCookieValue(resetUser.id, 1);
    const untouchedLegacyCookie = legacySignedCookie(untouchedLegacy.id, sessionSecret);

    // Complete password reset -> increments sessionVersion to 2.
    await service.requestPasswordReset({ email: resetUser.email, sourceKey: "ip:10.0.7.1" });
    await flushPostTasks();
    const resetToken = extractTokenFromEmailText(mailbox.messages[0].text);
    const done = await service.completePasswordReset({
      rawToken: resetToken,
      password: "RotatedPass456!",
      confirmPassword: "RotatedPass456!",
      sourceKey: "ip:10.0.7.1",
    });
    await flushPostTasks();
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
    const freshCookie = sessionMod.createSessionCookieValue(resetUser.id, 2);
    expect(await sessionMod.getUserFromSessionCookie(freshCookie)).toMatchObject({ id: resetUser.id });
    expect(await sessionMod.getUserFromSessionCookie(untouchedLegacyCookie)).toMatchObject({ id: untouchedLegacy.id });
  });
});
