import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  createDbRateLimitChecker,
  hashRateLimitSubject,
  type RateLimitAuthorizationStore,
  type RateLimitPolicy,
  type RateLimitResult,
} from "@/lib/security/rate-limit-core";
import type { CleanupOperationResult } from "@/lib/security/cleanup-core";

export type { RateLimitPolicy, RateLimitResult } from "@/lib/security/rate-limit-core";

/**
 * One PostgreSQL statement is the complete authorization decision.
 *
 * - Missing bucket: INSERT count=1.
 * - Active bucket below limit: conflict UPDATE increments count.
 * - Expired bucket: conflict UPDATE resets count=1 and starts a new window.
 * - Active bucket at limit: conflict UPDATE's WHERE predicate is false, so
 *   RETURNING yields no row and the request is denied.
 *
 * PostgreSQL locks the conflicting row and re-evaluates the predicate after a
 * concurrent writer commits. Therefore two concurrent expired-window requests
 * become counts 1 and 2 rather than two independent resets.
 */
const postgresAuthorizationStore = (db: Pick<Prisma.TransactionClient, "$queryRaw">): RateLimitAuthorizationStore => ({
  async authorize({ action, subject, limit, now, expiresAt }) {
    const rows = await db.$queryRaw<Array<{ count: number; expiresAt: Date }>>`
      INSERT INTO "RateLimitBucket" (
        "action",
        "subject",
        "count",
        "windowStart",
        "expiresAt"
      )
      VALUES (${action}, ${subject}, 1, ${now.toISOString()}::timestamp, ${expiresAt.toISOString()}::timestamp)
      ON CONFLICT ("action", "subject") DO UPDATE
      SET
        "count" = CASE
          WHEN "RateLimitBucket"."expiresAt" <= ${now.toISOString()}::timestamp THEN 1
          ELSE "RateLimitBucket"."count" + 1
        END,
        "windowStart" = CASE
          WHEN "RateLimitBucket"."expiresAt" <= ${now.toISOString()}::timestamp THEN ${now.toISOString()}::timestamp
          ELSE "RateLimitBucket"."windowStart"
        END,
        "expiresAt" = CASE
          WHEN "RateLimitBucket"."expiresAt" <= ${now.toISOString()}::timestamp THEN ${expiresAt.toISOString()}::timestamp
          ELSE "RateLimitBucket"."expiresAt"
        END
      WHERE
        "RateLimitBucket"."expiresAt" <= ${now.toISOString()}::timestamp
        OR "RateLimitBucket"."count" < ${limit}
      RETURNING "count", "expiresAt"
    `;

    return rows[0] ?? null;
  },
});

export const checkDbRateLimit = createDbRateLimitChecker(postgresAuthorizationStore(prisma));

export type ConfiguredRateLimit = {
  action: string;
  subject: string;
  policy: RateLimitPolicy;
};

export function checkConfiguredRateLimit(config: ConfiguredRateLimit): Promise<RateLimitResult> {
  return checkDbRateLimit(config.action, config.subject, config.policy);
}

export function checkConfiguredRateLimitInTransaction(tx: Prisma.TransactionClient, config: ConfiguredRateLimit, now: Date) {
  return createDbRateLimitChecker(postgresAuthorizationStore(tx), { now: () => now })(config.action, config.subject, config.policy);
}

export class RateLimitRejected extends Error {
  constructor(readonly decision: RateLimitResult) { super("Rate limit rejected"); }
}

export async function reserveRateLimitsInTransaction(
  tx: Prisma.TransactionClient, limits: readonly ConfiguredRateLimit[], now: Date,
): Promise<RateLimitResult & { status: "allowed" }> {
  let decision: RateLimitResult & { status: "allowed" } = { status: "allowed", remaining: 0, retryAfterSeconds: 0 };
  for (const limit of limits) {
    const result = await checkConfiguredRateLimitInTransaction(tx, limit, now);
    if (result.status !== "allowed") throw new RateLimitRejected(result);
    decision = result;
  }
  return decision;
}

/** Commit reservations together, or roll back all counters on denial. */
export async function reserveRateLimits(
  limits: readonly ConfiguredRateLimit[],
  options: { pruneExpired?: boolean; now?: Date } = {},
): Promise<RateLimitResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const now = options.now ?? new Date();
      const decision = await reserveRateLimitsInTransaction(tx, limits, now);
      // The final bucket is shared. Prune once when its window opens and
      // periodically while busy, including sustained low-rate subject churn.
      const first = decision.remaining === (limits.at(-1)?.policy.limit ?? 0) - 1;
      if (options.pruneExpired && (first || decision.remaining % 16 === 0)) {
        await pruneExpiredRateLimits(tx, now, 96);
      }
      return decision;
    });
  } catch (error) {
    if (error instanceof RateLimitRejected) return error.decision;
    return { status: "infrastructure-error", retryAfterSeconds: 30 };
  }
}

export const RATE_LIMITS = {
  SIGN_IN_GLOBAL: {
    action: "sign-in-global",
    subject: "global",
    policy: { limit: 120, windowSeconds: 60 },
  } satisfies ConfiguredRateLimit,
  SIGN_IN_SOURCE: (source: string): ConfiguredRateLimit => ({
    action: "sign-in-source",
    subject: hashRateLimitSubject(source),
    policy: { limit: 24, windowSeconds: 15 * 60 },
  }),
  SIGN_IN_SOURCE_ACCOUNT: (source: string, email: string): ConfiguredRateLimit => ({
    action: "sign-in-source-account",
    subject: hashRateLimitSubject(JSON.stringify([source, email])),
    policy: { limit: 8, windowSeconds: 15 * 60 },
  }),
  SIGN_IN_ACCOUNT_RISK: (userId: string): ConfiguredRateLimit => ({
    action: "sign-in-account-risk",
    subject: userId,
    policy: { limit: 20, windowSeconds: 15 * 60 },
  }),
  SIGNUP_VERIFY_EMAIL: (email: string): ConfiguredRateLimit => ({
    action: "auth-signup-verify-email",
    subject: hashRateLimitSubject(email),
    policy: { limit: 3, windowSeconds: 60 * 60 },
  }),
  SIGNUP_VERIFY_SOURCE: (sourceKey: string): ConfiguredRateLimit => ({
    action: "auth-signup-verify-source",
    subject: hashRateLimitSubject(sourceKey),
    policy: { limit: 6, windowSeconds: 60 * 60 },
  }),
  EXISTING_VERIFY_USER: (userId: string): ConfiguredRateLimit => ({
    action: "auth-existing-verify-user",
    subject: userId,
    policy: { limit: 5, windowSeconds: 60 * 60 },
  }),
  EXISTING_VERIFY_SOURCE: (sourceKey: string): ConfiguredRateLimit => ({
    action: "auth-existing-verify-source",
    subject: hashRateLimitSubject(sourceKey),
    policy: { limit: 15, windowSeconds: 60 * 60 },
  }),
  PASSWORD_RESET_EMAIL: (email: string): ConfiguredRateLimit => ({
    action: "auth-password-reset-email",
    subject: hashRateLimitSubject(email),
    policy: { limit: 5, windowSeconds: 60 * 60 },
  }),
  PASSWORD_RESET_SOURCE: (sourceKey: string): ConfiguredRateLimit => ({
    action: "auth-password-reset-source",
    subject: hashRateLimitSubject(sourceKey),
    policy: { limit: 15, windowSeconds: 60 * 60 },
  }),
  AUTH_TOKEN_SUBMIT_SOURCE: (sourceKey: string): ConfiguredRateLimit => ({
    action: "auth-token-submit-source",
    subject: hashRateLimitSubject(sourceKey),
    policy: { limit: 30, windowSeconds: 15 * 60 },
  }),
  AUTH_TOKEN_REQUEST_GLOBAL: (purpose: "inspect" | "signup" | "verify" | "reset"): ConfiguredRateLimit => ({
    action: "auth-token-request-" + purpose,
    subject: "global",
    policy: { limit: 240, windowSeconds: 10 * 60 },
  }),
  AUTH_EMAIL_REQUEST_GLOBAL: (purpose: "signup" | "reset" | "verify"): ConfiguredRateLimit => ({
    action: "auth-request-" + purpose,
    subject: "global",
    policy: { limit: 120, windowSeconds: 10 * 60 },
  }),
  VOCABULARY_SYNC: (userId: string): ConfiguredRateLimit => ({
    action: "vocabulary-sync",
    subject: userId,
    policy: { limit: 60, windowSeconds: 60 },
  }),
  NOTIFICATION_READ: (userId: string): ConfiguredRateLimit => ({
    action: "notification-read",
    subject: userId,
    policy: { limit: 60, windowSeconds: 60 },
  }),
  CONTEST_ACCESS_CODE: (userId: string): ConfiguredRateLimit => ({
    action: "contest-access",
    subject: userId,
    policy: { limit: 5, windowSeconds: 15 * 60 },
  }),
  CONTEST_START: (contestId: string, userId: string): ConfiguredRateLimit => ({
    action: "contest-start",
    subject: `${contestId}:${userId}`,
    policy: { limit: 6, windowSeconds: 10 * 60 },
  }),
  CONTEST_SUBMIT: (contestId: string, userId: string): ConfiguredRateLimit => ({
    action: "contest-submit",
    subject: `${contestId}:${userId}`,
    policy: { limit: 8, windowSeconds: 10 * 60 },
  }),
  DIAGNOSTIC_START: (userId: string): ConfiguredRateLimit => ({
    action: "diagnostic-start",
    subject: userId,
    policy: { limit: 6, windowSeconds: 10 * 60 },
  }),
  DIAGNOSTIC_SUBMIT: (userId: string): ConfiguredRateLimit => ({
    action: "diagnostic-submit",
    subject: userId,
    policy: { limit: 8, windowSeconds: 10 * 60 },
  }),
  WRITING_GRADE: (userId: string): ConfiguredRateLimit => ({
    action: "writing-grade",
    subject: userId,
    policy: { limit: 6, windowSeconds: 10 * 60 },
  }),
  WRITING_GRADE_GLOBAL: {
    action: "writing-grade-global",
    subject: "global",
    policy: { limit: 60, windowSeconds: 10 * 60 },
  } satisfies ConfiguredRateLimit,
  WRITING_GRADE_DAILY_GLOBAL: (
    quotaKey: string,
    limit: number,
  ): ConfiguredRateLimit => ({
    action: "writing-grade-daily-global",
    // The UTC date is the logical window. A 48-hour physical expiry keeps the
    // bucket alive through that date even if the first request arrives late.
    subject: quotaKey,
    policy: { limit, windowSeconds: 48 * 60 * 60 },
  }),
  EXCEL_PARSE: (adminId: string): ConfiguredRateLimit => ({
    action: "excel-parse",
    subject: adminId,
    policy: { limit: 10, windowSeconds: 60 * 60 },
  }),
  CONTENT_PACK_COMMIT: (adminId: string): ConfiguredRateLimit => ({
    action: "content-pack-commit",
    subject: adminId,
    policy: { limit: 5, windowSeconds: 60 * 60 },
  }),
  IMPORT_VALIDATE: (adminId: string): ConfiguredRateLimit => ({
    action: "import-validate",
    subject: adminId,
    policy: { limit: 30, windowSeconds: 10 * 60 },
  }),
  IMPORT_COMMIT: (adminId: string): ConfiguredRateLimit => ({
    action: "import-commit",
    subject: adminId,
    policy: { limit: 12, windowSeconds: 10 * 60 },
  }),
  CONTENT_PACK_VALIDATE: (adminId: string): ConfiguredRateLimit => ({
    action: "content-pack-validate",
    subject: adminId,
    policy: { limit: 30, windowSeconds: 10 * 60 },
  }),
  SUBMISSION: (userId: string): ConfiguredRateLimit => ({
    action: "submission",
    subject: userId,
    policy: { limit: 30, windowSeconds: 60 },
  }),
  RANDOM_PRACTICE: (userId: string): ConfiguredRateLimit => ({
    action: "random-practice",
    subject: userId,
    policy: { limit: 60, windowSeconds: 60 },
  }),
} as const;

const RATE_LIMIT_CLEANUP_BATCH = 500;

/**
 * Bounded cleanup operation for the external scheduler.
 */
export async function cleanupExpiredRateLimits(): Promise<CleanupOperationResult> {
  const cutoff = new Date();

  try {
    const deleted = await pruneExpiredRateLimits(prisma, cutoff, RATE_LIMIT_CLEANUP_BATCH);
    return { status: "success", affected: Number(deleted) };
  } catch {
    return { status: "infrastructure-error" };
  }
}

function pruneExpiredRateLimits(db: Pick<Prisma.TransactionClient, "$executeRaw">, cutoff: Date, batch: number) {
  return db.$executeRaw`
      DELETE FROM "RateLimitBucket"
      WHERE "id" IN (
        SELECT "id"
        FROM "RateLimitBucket"
        WHERE "expiresAt" < ${cutoff.toISOString()}::timestamp
        ORDER BY "expiresAt" ASC
        LIMIT ${batch}
        FOR UPDATE SKIP LOCKED
      )
      AND "expiresAt" < ${cutoff.toISOString()}::timestamp
    `;
}
