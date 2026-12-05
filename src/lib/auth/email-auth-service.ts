import "server-only";

import crypto from "node:crypto";
import { AuthTokenPurpose, Prisma } from "@prisma/client";
import { buildAuthActionLink, resolveCanonicalOrigin } from "@/lib/auth/canonical-origin";
import { hashPassword, verifyLoginPassword } from "@/lib/auth/password";
import {
  AUTH_EMAIL_FLOWS_DISABLED_MESSAGE,
  GENERIC_PASSWORD_RESET_MESSAGE,
  GENERIC_SIGNUP_REQUEST_MESSAGE,
  isAuthEmailFlowsEnabled,
  isEligibleForSelfServicePasswordReset,
  isPrivilegedAccountEmail,
  isValidEmailFormat,
  maskEmail,
  MAX_FULL_NAME_LENGTH,
  MAX_OPTIONAL_PROFILE_FIELD_LENGTH,
  MIN_USERNAME_LENGTH,
  normalizeEmail,
  normalizeUsername,
  PASSWORD_RESET_TOKEN_TTL_MS,
  RESEND_COOLDOWN_SECONDS,
  validatePasswordPolicy,
  VERIFY_EMAIL_TOKEN_TTL_MS,
} from "@/lib/auth/policy";
import { schedulePostResponseTask } from "@/lib/auth/post-response";
import { safeReturnDestination } from "@/lib/auth/return-destination";
import { logSafeAuthError, logSafeAuthEvent } from "@/lib/auth/safe-log";
import { generateRawAuthToken, hashAuthToken, isPlausibleRawAuthToken } from "@/lib/auth/tokens";
import { isEmailDeliveryConfigured, sendAuthEmail } from "@/lib/email";
import {
  renderExistingAccountVerificationEmail,
  renderPasswordChangedNoticeEmail,
  renderPasswordResetEmail,
  renderSignupVerificationEmail,
} from "@/lib/email/templates";
import { prisma } from "@/lib/prisma";
import {
  checkConfiguredRateLimit,
  RATE_LIMITS,
  type ConfiguredRateLimit,
  type RateLimitResult,
} from "@/lib/security/rate-limit";

const DEFAULT_AUTH_EMAIL_DAILY_LIMIT = 90;
const MIN_AUTH_EMAIL_DAILY_LIMIT = 1;
const MAX_AUTH_EMAIL_DAILY_LIMIT = 10_000;

export function resolveAuthEmailDailyLimit(environment: NodeJS.ProcessEnv = process.env): number {
  const raw = environment.AUTH_EMAIL_DAILY_LIMIT?.trim();
  if (!raw) return DEFAULT_AUTH_EMAIL_DAILY_LIMIT;
  if (!/^\d+$/.test(raw)) return DEFAULT_AUTH_EMAIL_DAILY_LIMIT;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < MIN_AUTH_EMAIL_DAILY_LIMIT || parsed > MAX_AUTH_EMAIL_DAILY_LIMIT) {
    return DEFAULT_AUTH_EMAIL_DAILY_LIMIT;
  }
  return parsed;
}

function utcDateKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

type ServiceFailure = {
  ok: false;
  status: number;
  code: string;
  message: string;
  field?: string;
  retryAfterSeconds?: number;
};

async function enforceRateLimits(
  limits: ConfiguredRateLimit[],
  rateLimitedMessage: (retryAfterSeconds: number) => string,
): Promise<ServiceFailure | null> {
  for (const config of limits) {
    const result: RateLimitResult = await checkConfiguredRateLimit(config);
    if (result.status === "allowed") continue;
    if (result.status === "infrastructure-error") {
      return {
        ok: false,
        status: 503,
        code: "RATE_LIMIT_UNAVAILABLE",
        message: "Hệ thống đang tạm bận. Vui lòng thử lại sau ít phút.",
        retryAfterSeconds: result.retryAfterSeconds,
      };
    }
    return {
      ok: false,
      status: 429,
      code: "RATE_LIMITED",
      message: rateLimitedMessage(result.retryAfterSeconds),
      retryAfterSeconds: result.retryAfterSeconds,
    };
  }
  return null;
}

function checkEmailFlowsEnabled(): ServiceFailure | null {
  if (!isAuthEmailFlowsEnabled()) {
    return {
      ok: false,
      status: 503,
      code: "AUTH_EMAIL_FLOWS_DISABLED",
      message: AUTH_EMAIL_FLOWS_DISABLED_MESSAGE,
    };
  }
  return null;
}

/**
 * Consume global email-send budget ONLY immediately before an actual provider
 * send (signup verify, existing-account verify, password reset, or
 * password-changed notice). Ineligible requests and cooldown duplicates never
 * call this function.
 */
async function consumeAuthEmailSendBudget(now: Date): Promise<ServiceFailure | null> {
  return enforceRateLimits(
    [
      RATE_LIMITS.AUTH_EMAIL_SEND_SHORT,
      RATE_LIMITS.AUTH_EMAIL_SEND_DAILY(utcDateKey(now), resolveAuthEmailDailyLimit()),
    ],
    () => "Hệ thống gửi email đang tạm đạt giới hạn. Vui lòng thử lại sau ít phút.",
  );
}

function checkEmailInfrastructureReady(): ServiceFailure | null {
  if (!isEmailDeliveryConfigured()) {
    return {
      ok: false,
      status: 503,
      code: "EMAIL_UNAVAILABLE",
      message: "Dịch vụ gửi email hiện chưa sẵn sàng. Vui lòng thử lại sau hoặc liên hệ hỗ trợ.",
    };
  }
  try {
    resolveCanonicalOrigin();
  } catch {
    return {
      ok: false,
      status: 503,
      code: "ORIGIN_UNCONFIGURED",
      message: "Hệ thống chưa thể tạo liên kết xác minh lúc này. Vui lòng thử lại sau.",
    };
  }
  return null;
}

function providerFailureResponse(code: string): ServiceFailure {
  if (code === "QUOTA_EXCEEDED" || code === "RATE_LIMITED") {
    return {
      ok: false,
      status: 503,
      code: "EMAIL_QUOTA_EXCEEDED",
      message: "Hệ thống gửi email đang tạm đạt giới hạn. Vui lòng thử lại sau ít phút.",
      retryAfterSeconds: 300,
    };
  }
  return {
    ok: false,
    status: 503,
    code: "EMAIL_DELIVERY_FAILED",
    message: "Không thể gửi email lúc này. Liên kết cũ (nếu còn hạn) vẫn dùng được; bạn có thể thử gửi lại sau ít phút.",
    retryAfterSeconds: 60,
  };
}

async function reserveTokenWithCooldown(input: {
  purpose: AuthTokenPurpose;
  email: string;
  userId: string | null;
  returnTo: string | null;
  ttlMs: number;
  now: Date;
}): Promise<
  | { kind: "cooldown"; retryAfterSeconds: number }
  | { kind: "created"; tokenId: string; rawToken: string; deliveryKey: string }
> {
  const lockKey = `auth-token-issue:${input.purpose}:${input.userId ?? input.email}`;
  const cooldownCutoff = new Date(input.now.getTime() - RESEND_COOLDOWN_SECONDS * 1000);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ locked: string }>>`
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text AS "locked"
    `;

    const recent = await tx.authToken.findFirst({
      where: {
        purpose: input.purpose,
        ...(input.userId ? { userId: input.userId } : { email: input.email }),
        deliveryStatus: { in: ["PENDING", "SENT"] },
        createdAt: { gt: cooldownCutoff },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    if (recent) {
      const elapsedMs = input.now.getTime() - recent.createdAt.getTime();
      const remainingSeconds = Math.max(1, Math.ceil((RESEND_COOLDOWN_SECONDS * 1000 - elapsedMs) / 1000));
      return { kind: "cooldown", retryAfterSeconds: remainingSeconds };
    }

    const rawToken = generateRawAuthToken();
    const tokenHash = hashAuthToken(rawToken);
    const deliveryKey = `auth-${input.purpose.toLowerCase()}-${crypto.randomUUID()}`;
    const expiresAt = new Date(input.now.getTime() + input.ttlMs);

    const created = await tx.authToken.create({
      data: {
        purpose: input.purpose,
        tokenHash,
        email: input.email,
        userId: input.userId,
        returnTo: input.returnTo,
        deliveryStatus: "PENDING",
        deliveryKey,
        expiresAt,
        createdAt: input.now,
      },
      select: { id: true },
    });

    return { kind: "created", tokenId: created.id, rawToken, deliveryKey };
  });
}

async function finalizeTokenDelivery(tokenId: string, sentOk: boolean, now: Date): Promise<void> {
  if (sentOk) {
    await prisma.authToken.updateMany({
      where: { id: tokenId, deliveryStatus: "PENDING" },
      data: { deliveryStatus: "SENT" },
    });
    return;
  }

  // Mark ONLY this failed token as FAILED + invalidated so any previously SENT
  // valid link remains usable.
  await prisma.authToken.updateMany({
    where: { id: tokenId, deliveryStatus: "PENDING" },
    data: { deliveryStatus: "FAILED", invalidatedAt: now },
  });
}

export type RequestSignupVerificationResult =
  | {
      ok: true;
      message: string;
      maskedEmail: string;
      cooldownSeconds: number;
      next?: string;
    }
  | ServiceFailure;

export async function requestSignupVerification(input: {
  email: string;
  next?: string;
  sourceKey: string;
  now?: Date;
}): Promise<RequestSignupVerificationResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();
  const normalizedEmail = normalizeEmail(input.email);
  const safeNext = safeReturnDestination(input.next);

  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_EMAIL",
      field: "email",
      message: "Vui lòng nhập một địa chỉ email hợp lệ.",
    };
  }

  // Request-level rate limits apply to ALL requests (including ineligible and cooldown)
  // without deducting from the actual email-send quota.
  const limitFailure = await enforceRateLimits(
    [
      RATE_LIMITS.SIGNUP_VERIFY_SOURCE(input.sourceKey),
      RATE_LIMITS.SIGNUP_VERIFY_EMAIL(normalizedEmail),
      RATE_LIMITS.AUTH_REQUEST_GLOBAL_SHORT,
    ],
    (retryAfterSeconds) =>
      `Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} phút.`,
  );
  if (limitFailure) return limitFailure;

  const infraFailure = checkEmailInfrastructureReady();
  if (infraFailure) return infraFailure;

  // Block privileged OWNER_EMAIL and already-registered emails silently without
  // creating a signup token, consuming send quota, or revealing account status.
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existingUser || isPrivilegedAccountEmail(normalizedEmail)) {
    logSafeAuthEvent("info", {
      event: "signup_verify_suppressed",
      purpose: "SIGNUP_VERIFY",
      outcome: existingUser ? "existing_account" : "privileged_email",
    });
    return {
      ok: true,
      message: GENERIC_SIGNUP_REQUEST_MESSAGE,
      maskedEmail: maskEmail(normalizedEmail),
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      next: safeNext,
    };
  }

  const reserved = await reserveTokenWithCooldown({
    purpose: "SIGNUP_VERIFY",
    email: normalizedEmail,
    userId: null,
    returnTo: safeNext ?? null,
    ttlMs: VERIFY_EMAIL_TOKEN_TTL_MS,
    now,
  });

  if (reserved.kind === "cooldown") {
    return {
      ok: true,
      message: GENERIC_SIGNUP_REQUEST_MESSAGE,
      maskedEmail: maskEmail(normalizedEmail),
      cooldownSeconds: reserved.retryAfterSeconds,
      next: safeNext,
    };
  }

  const budgetFailure = await consumeAuthEmailSendBudget(now);
  if (budgetFailure) {
    await finalizeTokenDelivery(reserved.tokenId, false, now);
    logSafeAuthEvent("warn", {
      event: "signup_verify_quota_exhausted",
      purpose: "SIGNUP_VERIFY",
      code: budgetFailure.code,
    });
    return providerFailureResponse("QUOTA_EXCEEDED");
  }

  const verifyUrl = buildAuthActionLink("/auth/verify-email", reserved.rawToken);
  const rendered = renderSignupVerificationEmail({ verifyUrl, expiresInHours: 24 });
  const sendResult = await sendAuthEmail({
    to: normalizedEmail,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    kind: rendered.kind,
    idempotencyKey: reserved.deliveryKey,
  });

  await finalizeTokenDelivery(reserved.tokenId, sendResult.ok, new Date());

  if (!sendResult.ok) {
    logSafeAuthEvent("error", {
      event: "signup_verify_send_failed",
      purpose: "SIGNUP_VERIFY",
      code: sendResult.code,
    });
    return providerFailureResponse(sendResult.code);
  }

  logSafeAuthEvent("info", {
    event: "signup_verify_sent",
    purpose: "SIGNUP_VERIFY",
    outcome: "sent",
  });

  return {
    ok: true,
    message: GENERIC_SIGNUP_REQUEST_MESSAGE,
    maskedEmail: maskEmail(normalizedEmail),
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    next: safeNext,
  };
}

export type RequestExistingAccountVerificationResult =
  | {
      ok: true;
      message: string;
      maskedEmail: string;
      cooldownSeconds: number;
    }
  | ServiceFailure;

export async function requestExistingAccountVerification(input: {
  userId: string;
  currentPassword: string;
  sourceKey: string;
  now?: Date;
}): Promise<RequestExistingAccountVerificationResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();

  if (!input.currentPassword) {
    return {
      ok: false,
      status: 400,
      code: "MISSING_PASSWORD",
      field: "currentPassword",
      message: "Vui lòng nhập lại mật khẩu hiện tại để tiếp tục.",
    };
  }

  const limitFailure = await enforceRateLimits(
    [
      RATE_LIMITS.EXISTING_VERIFY_SOURCE(input.sourceKey),
      RATE_LIMITS.EXISTING_VERIFY_USER(input.userId),
      RATE_LIMITS.AUTH_REQUEST_GLOBAL_SHORT,
    ],
    (retryAfterSeconds) =>
      `Bạn đã yêu cầu gửi email xác minh quá nhiều lần. Vui lòng thử lại sau ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} phút.`,
  );
  if (limitFailure) return limitFailure;

  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, email: true, passwordHash: true, emailVerifiedAt: true },
  });

  if (!user) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      message: "Vui lòng đăng nhập lại để thực hiện thao tác này.",
    };
  }

  if (user.emailVerifiedAt !== null) {
    return {
      ok: false,
      status: 400,
      code: "ALREADY_VERIFIED",
      message: "Email của tài khoản này đã được xác minh.",
    };
  }

  if (!verifyLoginPassword(input.currentPassword, user.passwordHash)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_PASSWORD",
      field: "currentPassword",
      message: "Mật khẩu hiện tại không đúng.",
    };
  }

  const infraFailure = checkEmailInfrastructureReady();
  if (infraFailure) return infraFailure;

  const normalizedEmail = normalizeEmail(user.email);
  const reserved = await reserveTokenWithCooldown({
    purpose: "EXISTING_ACCOUNT_VERIFY",
    email: normalizedEmail,
    userId: user.id,
    returnTo: "/profile",
    ttlMs: VERIFY_EMAIL_TOKEN_TTL_MS,
    now,
  });

  if (reserved.kind === "cooldown") {
    return {
      ok: true,
      message: "Email xác minh vừa được gửi gần đây. Vui lòng kiểm tra hộp thư hoặc đợi hết thời gian chờ để gửi lại.",
      maskedEmail: maskEmail(normalizedEmail),
      cooldownSeconds: reserved.retryAfterSeconds,
    };
  }

  const budgetFailure = await consumeAuthEmailSendBudget(now);
  if (budgetFailure) {
    await finalizeTokenDelivery(reserved.tokenId, false, now);
    logSafeAuthEvent("warn", {
      event: "existing_verify_quota_exhausted",
      purpose: "EXISTING_ACCOUNT_VERIFY",
      code: budgetFailure.code,
    });
    return providerFailureResponse("QUOTA_EXCEEDED");
  }

  const verifyUrl = buildAuthActionLink("/auth/verify-email", reserved.rawToken);
  const rendered = renderExistingAccountVerificationEmail({ verifyUrl, expiresInHours: 24 });
  const sendResult = await sendAuthEmail({
    to: normalizedEmail,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    kind: rendered.kind,
    idempotencyKey: reserved.deliveryKey,
  });

  await finalizeTokenDelivery(reserved.tokenId, sendResult.ok, new Date());

  if (!sendResult.ok) {
    logSafeAuthEvent("error", {
      event: "existing_verify_send_failed",
      purpose: "EXISTING_ACCOUNT_VERIFY",
      code: sendResult.code,
    });
    return providerFailureResponse(sendResult.code);
  }

  logSafeAuthEvent("info", {
    event: "existing_verify_sent",
    purpose: "EXISTING_ACCOUNT_VERIFY",
    outcome: "sent",
  });

  return {
    ok: true,
    message: "Chúng tôi đã gửi liên kết xác minh tới email đang gắn với tài khoản của bạn.",
    maskedEmail: maskEmail(normalizedEmail),
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
  };
}

export type InspectAuthTokenResult =
  | {
      ok: true;
      valid: true;
      purpose: AuthTokenPurpose;
      maskedEmail: string;
      next?: string;
    }
  | {
      ok: true;
      valid: false;
      reason: "EXPIRED" | "USED" | "INVALID";
    }
  | ServiceFailure;

/**
 * Strictly read-only token inspection. Never mutates database state so email
 * link scanners or prefetchers can never verify an account or consume a token.
 */
export async function inspectAuthToken(input: {
  rawToken: string;
  expectedPurposes: AuthTokenPurpose[];
  sourceKey: string;
  now?: Date;
}): Promise<InspectAuthTokenResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();

  const limitFailure = await enforceRateLimits(
    [RATE_LIMITS.AUTH_TOKEN_SUBMIT_SOURCE(input.sourceKey)],
    () => "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
  );
  if (limitFailure) return limitFailure;

  if (!isPlausibleRawAuthToken(input.rawToken)) {
    return { ok: true, valid: false, reason: "INVALID" };
  }

  const tokenHash = hashAuthToken(input.rawToken);
  const token = await prisma.authToken.findUnique({
    where: { tokenHash },
    select: {
      purpose: true,
      email: true,
      userId: true,
      returnTo: true,
      deliveryStatus: true,
      expiresAt: true,
      consumedAt: true,
      invalidatedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          role: true,
          emailVerifiedAt: true,
        },
      },
    },
  });

  if (!token || !input.expectedPurposes.includes(token.purpose)) {
    return { ok: true, valid: false, reason: "INVALID" };
  }

  if (token.deliveryStatus !== "SENT") {
    return { ok: true, valid: false, reason: "INVALID" };
  }

  if (token.consumedAt !== null) {
    return { ok: true, valid: false, reason: "USED" };
  }

  if (token.invalidatedAt !== null) {
    return { ok: true, valid: false, reason: "INVALID" };
  }

  if (token.expiresAt <= now) {
    return { ok: true, valid: false, reason: "EXPIRED" };
  }

  if (token.purpose === "SIGNUP_VERIFY") {
    if (isPrivilegedAccountEmail(token.email)) {
      return { ok: true, valid: false, reason: "INVALID" };
    }
    const existing = await prisma.user.findUnique({
      where: { email: token.email },
      select: { id: true },
    });
    if (existing) {
      return { ok: true, valid: false, reason: "USED" };
    }
  } else if (token.purpose === "EXISTING_ACCOUNT_VERIFY") {
    if (!token.user || normalizeEmail(token.user.email) !== token.email) {
      return { ok: true, valid: false, reason: "INVALID" };
    }
    if (token.user.emailVerifiedAt !== null) {
      return { ok: true, valid: false, reason: "USED" };
    }
  } else if (token.purpose === "PASSWORD_RESET") {
    if (
      !token.user ||
      normalizeEmail(token.user.email) !== token.email ||
      !isEligibleForSelfServicePasswordReset(token.user)
    ) {
      return { ok: true, valid: false, reason: "INVALID" };
    }
  }

  return {
    ok: true,
    valid: true,
    purpose: token.purpose,
    maskedEmail: maskEmail(token.email),
    next: safeReturnDestination(token.returnTo),
  };
}

export type CompleteSignupResult =
  | { ok: true; userId: string; next?: string }
  | ServiceFailure;

export async function completeSignupWithToken(input: {
  rawToken: string;
  fullName: string;
  username: string;
  password: string;
  confirmPassword: string;
  school?: string;
  province?: string;
  sourceKey: string;
  now?: Date;
}): Promise<CompleteSignupResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();

  const limitFailure = await enforceRateLimits(
    [RATE_LIMITS.AUTH_TOKEN_SUBMIT_SOURCE(input.sourceKey)],
    () => "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
  );
  if (limitFailure) return limitFailure;

  if (!isPlausibleRawAuthToken(input.rawToken)) {
    return {
      ok: false,
      status: 400,
      code: "TOKEN_INVALID",
      message: "Liên kết xác minh không hợp lệ hoặc đã hết hạn.",
    };
  }

  const fullName = input.fullName.trim();
  const username = normalizeUsername(input.username);
  const school = (input.school ?? "").trim().slice(0, MAX_OPTIONAL_PROFILE_FIELD_LENGTH);
  const province = (input.province ?? "").trim().slice(0, MAX_OPTIONAL_PROFILE_FIELD_LENGTH);

  if (!fullName || fullName.length > MAX_FULL_NAME_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_FULL_NAME",
      field: "fullName",
      message: "Vui lòng nhập họ và tên hợp lệ.",
    };
  }

  if (username.length < MIN_USERNAME_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_USERNAME",
      field: "username",
      message: "Tên người dùng cần ít nhất 3 ký tự và chỉ dùng chữ không dấu, số hoặc dấu gạch dưới (_).",
    };
  }

  const passwordError = validatePasswordPolicy(input.password);
  if (passwordError) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PASSWORD",
      field: "password",
      message: passwordError,
    };
  }

  if (input.password !== input.confirmPassword) {
    return {
      ok: false,
      status: 400,
      code: "PASSWORD_MISMATCH",
      field: "confirmPassword",
      message: "Mật khẩu xác nhận không khớp.",
    };
  }

  const tokenHash = hashAuthToken(input.rawToken);
  const passwordHash = hashPassword(input.password);

  class RollbackWithFailure extends Error {
    constructor(readonly failure: ServiceFailure) {
      super(failure.code);
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const token = await tx.authToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          purpose: true,
          email: true,
          returnTo: true,
          deliveryStatus: true,
          expiresAt: true,
          consumedAt: true,
          invalidatedAt: true,
        },
      });

      if (!token || token.purpose !== "SIGNUP_VERIFY" || token.deliveryStatus !== "SENT") {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết xác minh không hợp lệ.",
        });
      }

      if (token.consumedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_USED",
          message: "Liên kết xác minh này đã được sử dụng.",
        });
      }

      if (token.invalidatedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết xác minh không còn hiệu lực.",
        });
      }

      if (token.expiresAt <= now) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_EXPIRED",
          message: "Liên kết xác minh đã hết hạn. Vui lòng yêu cầu gửi lại email mới.",
        });
      }

      if (isPrivilegedAccountEmail(token.email)) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Không thể hoàn tất đăng ký với địa chỉ email này.",
        });
      }

      // Check username conflict before consuming token so the learner can pick
      // a different username without burning a valid verification link.
      const usernameTaken = await tx.user.findUnique({
        where: { username },
        select: { id: true },
      });
      if (usernameTaken) {
        throw new RollbackWithFailure({
          ok: false,
          status: 409,
          code: "USERNAME_TAKEN",
          field: "username",
          message: "Tên người dùng này đã được sử dụng. Hãy chọn tên khác.",
        });
      }

      const emailTaken = await tx.user.findUnique({
        where: { email: token.email },
        select: { id: true },
      });
      if (emailTaken) {
        throw new RollbackWithFailure({
          ok: false,
          status: 409,
          code: "ACCOUNT_EXISTS",
          message: "Tài khoản cho địa chỉ email này đã tồn tại. Hãy đăng nhập.",
        });
      }

      const consumed = await tx.authToken.updateMany({
        where: {
          id: token.id,
          purpose: "SIGNUP_VERIFY",
          deliveryStatus: "SENT",
          consumedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new RollbackWithFailure({
          ok: false,
          status: 409,
          code: "TOKEN_USED",
          message: "Liên kết xác minh này đã được sử dụng hoặc không còn hiệu lực.",
        });
      }

      await tx.authToken.updateMany({
        where: {
          email: token.email,
          purpose: "SIGNUP_VERIFY",
          id: { not: token.id },
          consumedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      const user = await tx.user.create({
        data: {
          email: token.email,
          username,
          displayName: fullName,
          fullName,
          role: "STUDENT",
          passwordHash,
          emailVerifiedAt: now,
          sessionVersion: 1,
          passwordUpdatedAt: now,
          profile: {
            create: {
              school: school || null,
              province: province || null,
            },
          },
        },
        select: { id: true },
      });

      return {
        ok: true as const,
        userId: user.id,
        next: safeReturnDestination(token.returnTo),
      };
    });

    logSafeAuthEvent("info", {
      event: "signup_completed",
      purpose: "SIGNUP_VERIFY",
      outcome: "created",
    });

    return result;
  } catch (error) {
    if (error instanceof RollbackWithFailure) {
      return error.failure;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = Array.isArray(error.meta?.target)
        ? error.meta.target.map(String)
        : typeof error.meta?.target === "string"
          ? [error.meta.target]
          : [];
      if (target.some((item) => item.includes("username"))) {
        return {
          ok: false,
          status: 409,
          code: "USERNAME_TAKEN",
          field: "username",
          message: "Tên người dùng này đã được sử dụng. Hãy chọn tên khác.",
        };
      }
      return {
        ok: false,
        status: 409,
        code: "ACCOUNT_EXISTS",
        message: "Tài khoản cho địa chỉ email này đã tồn tại. Hãy đăng nhập.",
      };
    }
    logSafeAuthError("signup_complete_error", error, { purpose: "SIGNUP_VERIFY" });
    return {
      ok: false,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Không thể hoàn tất đăng ký lúc này. Vui lòng thử lại sau.",
    };
  }
}

export type ConfirmExistingAccountResult =
  | { ok: true; userId: string }
  | ServiceFailure;

export async function confirmExistingAccountVerification(input: {
  rawToken: string;
  sourceKey: string;
  now?: Date;
}): Promise<ConfirmExistingAccountResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();

  const limitFailure = await enforceRateLimits(
    [RATE_LIMITS.AUTH_TOKEN_SUBMIT_SOURCE(input.sourceKey)],
    () => "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
  );
  if (limitFailure) return limitFailure;

  if (!isPlausibleRawAuthToken(input.rawToken)) {
    return {
      ok: false,
      status: 400,
      code: "TOKEN_INVALID",
      message: "Liên kết xác minh không hợp lệ.",
    };
  }

  const tokenHash = hashAuthToken(input.rawToken);

  class RollbackWithFailure extends Error {
    constructor(readonly failure: ServiceFailure) {
      super(failure.code);
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const token = await tx.authToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          purpose: true,
          email: true,
          userId: true,
          deliveryStatus: true,
          expiresAt: true,
          consumedAt: true,
          invalidatedAt: true,
          user: {
            select: {
              id: true,
              email: true,
              emailVerifiedAt: true,
            },
          },
        },
      });

      if (
        !token ||
        token.purpose !== "EXISTING_ACCOUNT_VERIFY" ||
        token.deliveryStatus !== "SENT" ||
        !token.userId ||
        !token.user ||
        normalizeEmail(token.user.email) !== token.email
      ) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết xác minh không hợp lệ.",
        });
      }

      if (token.consumedAt !== null || token.user.emailVerifiedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_USED",
          message: "Liên kết xác minh này đã được sử dụng hoặc email đã được xác minh trước đó.",
        });
      }

      if (token.invalidatedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết xác minh không còn hiệu lực.",
        });
      }

      if (token.expiresAt <= now) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_EXPIRED",
          message: "Liên kết xác minh đã hết hạn. Vui lòng yêu cầu gửi lại email mới từ trang Hồ sơ.",
        });
      }

      const consumed = await tx.authToken.updateMany({
        where: {
          id: token.id,
          purpose: "EXISTING_ACCOUNT_VERIFY",
          deliveryStatus: "SENT",
          consumedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new RollbackWithFailure({
          ok: false,
          status: 409,
          code: "TOKEN_USED",
          message: "Liên kết xác minh này đã được sử dụng.",
        });
      }

      await tx.user.updateMany({
        where: { id: token.user.id, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });

      await tx.authToken.updateMany({
        where: {
          OR: [
            { userId: token.user.id, purpose: "EXISTING_ACCOUNT_VERIFY" },
            { email: token.email, purpose: "SIGNUP_VERIFY" },
          ],
          id: { not: token.id },
          consumedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      return { ok: true as const, userId: token.user.id };
    });

    logSafeAuthEvent("info", {
      event: "existing_verify_completed",
      purpose: "EXISTING_ACCOUNT_VERIFY",
      outcome: "verified",
    });

    return result;
  } catch (error) {
    if (error instanceof RollbackWithFailure) {
      return error.failure;
    }
    logSafeAuthError("existing_verify_complete_error", error, { purpose: "EXISTING_ACCOUNT_VERIFY" });
    return {
      ok: false,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Không thể xác minh email lúc này. Vui lòng thử lại sau.",
    };
  }
}

export type RequestPasswordResetResult =
  | {
      ok: true;
      message: string;
      cooldownSeconds: number;
    }
  | ServiceFailure;

export async function requestPasswordReset(input: {
  email: string;
  sourceKey: string;
  now?: Date;
}): Promise<RequestPasswordResetResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();
  const normalizedEmail = normalizeEmail(input.email);

  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_EMAIL",
      field: "email",
      message: "Vui lòng nhập một địa chỉ email hợp lệ.",
    };
  }

  // Request-level rate limits apply to all addresses and cooldown retries without
  // consuming the actual Resend email-send quota.
  const limitFailure = await enforceRateLimits(
    [
      RATE_LIMITS.PASSWORD_RESET_SOURCE(input.sourceKey),
      RATE_LIMITS.PASSWORD_RESET_EMAIL(normalizedEmail),
      RATE_LIMITS.AUTH_REQUEST_GLOBAL_SHORT,
    ],
    (retryAfterSeconds) =>
      `Bạn đã gửi quá nhiều yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} phút.`,
  );
  if (limitFailure) return limitFailure;

  const infraFailure = checkEmailInfrastructureReady();
  if (infraFailure) return infraFailure;

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      role: true,
      emailVerifiedAt: true,
    },
  });

  if (!isEligibleForSelfServicePasswordReset(user)) {
    logSafeAuthEvent("info", {
      event: "password_reset_suppressed",
      purpose: "PASSWORD_RESET",
      outcome: !user
        ? "not_found"
        : user.role !== "STUDENT" || isPrivilegedAccountEmail(user.email)
          ? "privileged_excluded"
          : "unverified_excluded",
    });
    return {
      ok: true,
      message: GENERIC_PASSWORD_RESET_MESSAGE,
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }

  const eligibleUser = user!;
  const reserved = await reserveTokenWithCooldown({
    purpose: "PASSWORD_RESET",
    email: normalizeEmail(eligibleUser.email),
    userId: eligibleUser.id,
    returnTo: null,
    ttlMs: PASSWORD_RESET_TOKEN_TTL_MS,
    now,
  });

  if (reserved.kind === "cooldown") {
    return {
      ok: true,
      message: GENERIC_PASSWORD_RESET_MESSAGE,
      cooldownSeconds: reserved.retryAfterSeconds,
    };
  }

  const resetUrl = buildAuthActionLink("/auth/reset-password", reserved.rawToken);
  const rendered = renderPasswordResetEmail({ resetUrl, expiresInMinutes: 30 });
  const targetEmail = normalizeEmail(eligibleUser.email);

  // Decouple send-budget consumption + network email delivery from the HTTP
  // response path via Next.js after() so forgot-password always stays neutral
  // with minimal response-time difference, while ineligible/cooldown requests
  // never deduct email send quota.
  const dispatchResult = schedulePostResponseTask("password_reset_email_send", async () => {
    const budgetFailure = await consumeAuthEmailSendBudget(now);
    if (budgetFailure) {
      await finalizeTokenDelivery(reserved.tokenId, false, now);
      logSafeAuthEvent("warn", {
        event: "password_reset_quota_exhausted",
        purpose: "PASSWORD_RESET",
        code: budgetFailure.code,
      });
      return;
    }

    const sendResult = await sendAuthEmail({
      to: targetEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      kind: rendered.kind,
      idempotencyKey: reserved.deliveryKey,
    });
    await finalizeTokenDelivery(reserved.tokenId, sendResult.ok, new Date());
    if (!sendResult.ok) {
      logSafeAuthEvent("error", {
        event: "password_reset_send_failed",
        purpose: "PASSWORD_RESET",
        code: sendResult.code,
      });
    } else {
      logSafeAuthEvent("info", {
        event: "password_reset_sent",
        purpose: "PASSWORD_RESET",
        outcome: "sent",
      });
    }
  });

  if (dispatchResult instanceof Promise) {
    await dispatchResult;
  }

  return {
    ok: true,
    message: GENERIC_PASSWORD_RESET_MESSAGE,
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
  };
}

export type CompletePasswordResetResult =
  | { ok: true; userId: string }
  | ServiceFailure;

export async function completePasswordReset(input: {
  rawToken: string;
  password: string;
  confirmPassword: string;
  sourceKey: string;
  now?: Date;
}): Promise<CompletePasswordResetResult> {
  const disabledFailure = checkEmailFlowsEnabled();
  if (disabledFailure) return disabledFailure;

  const now = input.now ?? new Date();

  const limitFailure = await enforceRateLimits(
    [RATE_LIMITS.AUTH_TOKEN_SUBMIT_SOURCE(input.sourceKey)],
    () => "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
  );
  if (limitFailure) return limitFailure;

  if (!isPlausibleRawAuthToken(input.rawToken)) {
    return {
      ok: false,
      status: 400,
      code: "TOKEN_INVALID",
      message: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
    };
  }

  const passwordError = validatePasswordPolicy(input.password);
  if (passwordError) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PASSWORD",
      field: "password",
      message: passwordError,
    };
  }

  if (input.password !== input.confirmPassword) {
    return {
      ok: false,
      status: 400,
      code: "PASSWORD_MISMATCH",
      field: "confirmPassword",
      message: "Mật khẩu xác nhận không khớp.",
    };
  }

  const tokenHash = hashAuthToken(input.rawToken);
  const nextPasswordHash = hashPassword(input.password);

  class RollbackWithFailure extends Error {
    constructor(readonly failure: ServiceFailure) {
      super(failure.code);
    }
  }

  try {
    const committed = await prisma.$transaction(async (tx) => {
      const token = await tx.authToken.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          purpose: true,
          email: true,
          userId: true,
          deliveryStatus: true,
          expiresAt: true,
          consumedAt: true,
          invalidatedAt: true,
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              emailVerifiedAt: true,
            },
          },
        },
      });

      if (
        !token ||
        token.purpose !== "PASSWORD_RESET" ||
        token.deliveryStatus !== "SENT" ||
        !token.userId ||
        !token.user ||
        normalizeEmail(token.user.email) !== token.email ||
        !isEligibleForSelfServicePasswordReset(token.user)
      ) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết đặt lại mật khẩu không hợp lệ.",
        });
      }

      if (token.consumedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_USED",
          message: "Liên kết đặt lại mật khẩu này đã được sử dụng.",
        });
      }

      if (token.invalidatedAt !== null) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_INVALID",
          message: "Liên kết đặt lại mật khẩu không còn hiệu lực.",
        });
      }

      if (token.expiresAt <= now) {
        throw new RollbackWithFailure({
          ok: false,
          status: 400,
          code: "TOKEN_EXPIRED",
          message: "Liên kết đặt lại mật khẩu đã hết hạn. Vui lòng yêu cầu liên kết mới.",
        });
      }

      const consumed = await tx.authToken.updateMany({
        where: {
          id: token.id,
          purpose: "PASSWORD_RESET",
          deliveryStatus: "SENT",
          consumedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new RollbackWithFailure({
          ok: false,
          status: 409,
          code: "TOKEN_USED",
          message: "Liên kết đặt lại mật khẩu này đã được sử dụng.",
        });
      }

      await tx.authToken.updateMany({
        where: {
          userId: token.user.id,
          purpose: "PASSWORD_RESET",
          id: { not: token.id },
          consumedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      // Atomically update passwordHash and increment sessionVersion to revoke
      // all existing sessions (both versioned cookies and legacy pre-rollout cookies).
      await tx.user.update({
        where: { id: token.user.id },
        data: {
          passwordHash: nextPasswordHash,
          sessionVersion: { increment: 1 },
          passwordUpdatedAt: now,
        },
      });

      return {
        userId: token.user.id,
        email: normalizeEmail(token.user.email),
        noticeKey: `auth-password-changed-${token.id}`,
      };
    });

    logSafeAuthEvent("info", {
      event: "password_reset_completed",
      purpose: "PASSWORD_RESET",
      outcome: "updated_and_sessions_revoked",
    });

    // Send password-changed notification asynchronously via Next.js after(),
    // counting it against the same global email send budget.
    const dispatchResult = schedulePostResponseTask("password_changed_notice_send", async () => {
      if (!isEmailDeliveryConfigured()) return;
      let origin: string;
      try {
        origin = resolveCanonicalOrigin();
      } catch {
        return;
      }
      const budgetFailure = await consumeAuthEmailSendBudget(now);
      if (budgetFailure) {
        logSafeAuthEvent("warn", {
          event: "password_changed_notice_quota_exhausted",
          purpose: "PASSWORD_RESET",
          code: budgetFailure.code,
        });
        return;
      }
      const rendered = renderPasswordChangedNoticeEmail({
        signInUrl: `${origin}/auth/sign-in`,
        contactUrl: `${origin}/contact`,
      });
      const sendResult = await sendAuthEmail({
        to: committed.email,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        kind: rendered.kind,
        idempotencyKey: committed.noticeKey,
      });
      if (!sendResult.ok) {
        logSafeAuthEvent("error", {
          event: "password_changed_notice_failed",
          purpose: "PASSWORD_RESET",
          code: sendResult.code,
        });
      }
    });

    if (dispatchResult instanceof Promise) {
      await dispatchResult;
    }

    return { ok: true, userId: committed.userId };
  } catch (error) {
    if (error instanceof RollbackWithFailure) {
      return error.failure;
    }
    logSafeAuthError("password_reset_complete_error", error, { purpose: "PASSWORD_RESET" });
    return {
      ok: false,
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại sau.",
    };
  }
}
