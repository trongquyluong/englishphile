import fs from "node:fs";
import path from "node:path";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

// Load the real proxy matcher without creating a database client or session.
vi.mock("@/lib/auth/session", () => ({}));
vi.mock("@/lib/prisma", () => ({}));

/**
 * Structural checks plus local proxy-matcher verification. These tests do not
 * count as production-runtime security tests. See helpers.test.ts for imported
 * helpers and factories exercised with mocked repositories.
 */

function source(relativePath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("static database limiter structure", () => {
  it("uses one parameterized INSERT ON CONFLICT authorization operation", () => {
    const implementation = source("src/lib/security/rate-limit.ts");
    expect(implementation.match(/INSERT INTO "RateLimitBucket"/g)).toHaveLength(1);
    expect(implementation).toContain("ON CONFLICT (\"action\", \"subject\") DO UPDATE");
    expect(implementation).toContain('OR "RateLimitBucket"."count" < ${limit}');
    expect(implementation).toContain('RETURNING "count", "expiresAt"');
    expect(implementation).not.toContain("rateLimitBucket.findUnique");
    expect(implementation).not.toContain("allowDbFailure");
  });

  it("reasserts the expiry predicate during bounded cleanup", () => {
    const implementation = source("src/lib/security/rate-limit.ts");
    expect(implementation).toContain("LIMIT ${batch}");
    expect(implementation.match(/AND "expiresAt" < \$\{cutoff\.toISOString\(\)\}::timestamp/g)).toHaveLength(1);
  });
});

describe("static distributed caller coverage", () => {
  const protectedCallers = [
    "src/app/auth/actions.ts",
    "src/app/contests/actions.ts",
    "src/app/diagnostic/actions.ts",
    "src/app/api/writing/grade/route.ts",
    "src/app/api/submissions/route.ts",
    "src/app/api/practice/random/route.ts",
    "src/app/api/admin/contests-import/parse/route.ts",
    "src/app/api/admin/import/validate/route.ts",
    "src/app/api/admin/import/commit/route.ts",
    "src/app/api/admin/import/files/validate/route.ts",
    "src/app/api/admin/import/files/commit/route.ts",
  ];

  it.each(protectedCallers)("uses the database limiter in %s", (file) => {
    const implementation = source(file);
    expect(implementation).toContain("checkConfiguredRateLimit");
    expect(implementation).not.toContain('from "@/lib/rate-limit"');
  });
});

describe("static Writing lifecycle and cleanup", () => {
  it("atomically recycles only a conflicting FAILED learner slot", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    const storeStart = implementation.indexOf(
      "function writingSlotStore(",
    );
    const storeEnd = implementation.indexOf(
      "export const reserveWritingQuota",
    );
    const store = implementation.slice(storeStart, storeEnd);

    expect(storeStart).toBeGreaterThanOrEqual(0);
    expect(store).toContain(
      'ON CONFLICT ("userId", "quota_date", "slot_number") DO UPDATE',
    );
    expect(store).toContain(
      `WHERE "WritingQuotaReservation"."status" = 'FAILED'`,
    );
    expect(store).toContain(`"status" = 'PENDING'`);
    expect(store).toContain(`"provider_started_at" = NULL`);
    expect(store).toContain(`"completed_at" = NULL`);
    expect(store).toContain(`"failure_code" = NULL`);
    expect(store).toContain(`"expires_at" = EXCLUDED."expires_at"`);
    expect(store).not.toContain("DO NOTHING");
    expect(store).not.toMatch(
      /WHERE "WritingQuotaReservation"\."status" = '(?:PENDING|COMPLETED)'/,
    );
  });

  it("counts only PENDING and COMPLETED rows as occupied learner slots", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    const statusStart = implementation.indexOf(
      "export async function getWritingQuotaStatus",
    );
    const statusEnd = implementation.indexOf(
      "const WRITING_QUOTA_CLEANUP_BATCH",
    );
    const statusQuery = implementation.slice(statusStart, statusEnd);

    expect(statusStart).toBeGreaterThanOrEqual(0);
    expect(statusQuery).toContain(
      `AND "status" IN ('PENDING', 'COMPLETED')`,
    );
    expect(statusQuery).not.toContain("FAILED");
  });

  it("releases only an exact PENDING provider-started learner reservation", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    const releaseStart = implementation.indexOf(
      "export async function releaseProviderStartedWritingReservation",
    );
    const releaseEnd = implementation.indexOf(
      "export async function cancelWritingReservation",
    );
    const release = implementation.slice(releaseStart, releaseEnd);

    expect(releaseStart).toBeGreaterThanOrEqual(0);
    expect(release).toContain("writingQuotaReservation.deleteMany");
    expect(release).toContain("id: reservationId");
    expect(release).toContain("userId");
    expect(release).toContain('status: "PENDING"');
    expect(release).toContain("providerStartedAt: { not: null }");
    expect(release).not.toContain('status: "COMPLETED"');
    expect(release).not.toContain('status: "FAILED"');
  });

  it("uses mapped database columns and reasserts reclaim predicates", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    expect(implementation).toContain('AND "provider_started_at" IS NULL');
    expect(implementation).toContain('AND "expires_at" < ${now}');
    expect(implementation).not.toContain('"providerStartedAt" IS NULL');
  });

  it("keeps each of the three Writing maintenance operations bounded at 500", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    expect(implementation.match(/LIMIT \$\{WRITING_QUOTA_CLEANUP_BATCH\}/g)).toHaveLength(3);
    expect(implementation).toContain("const WRITING_QUOTA_CLEANUP_BATCH = 500");
  });

  it("rechecks eligibility in all three Writing modifying statements", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    expect(implementation.match(/AND "provider_started_at" IS NULL/g)).toHaveLength(2);
    expect(implementation.match(/AND "provider_started_at" IS NOT NULL/g)).toHaveLength(2);
    expect(implementation.match(/AND "quota_date" < \$\{quotaKey\}::date/g)).toHaveLength(4);
    expect(implementation.match(/AND "createdAt" < \$\{archiveCutoff\}/g)).toHaveLength(2);
  });

  it("casts the explicit UTC quota key to date in every SQL comparison", () => {
    const implementation = source("src/lib/security/writing-quota.ts");
    expect(implementation).toContain("VALUES (${userId}, ${quotaKey}::date");
    expect(implementation.match(/\$\{quotaKey\}::date/g)?.length).toBeGreaterThanOrEqual(6);
    expect(implementation).not.toContain("${quotaDate}");
  });
});

describe("static security cleanup scheduler", () => {
  it("keeps rate-limit and access-grant operations bounded at 500 with rechecked predicates", () => {
    const rateLimits = source("src/lib/security/rate-limit.ts");
    const accessGrants = source("src/lib/security/access-grant.ts");
    expect(rateLimits).toContain("const RATE_LIMIT_CLEANUP_BATCH = 500");
    expect(rateLimits).toContain("LIMIT ${batch}");
    expect(rateLimits).toContain("FOR UPDATE SKIP LOCKED");
    expect(rateLimits.match(/AND "expiresAt" < \$\{cutoff\.toISOString\(\)\}::timestamp/g)).toHaveLength(1);
    expect(accessGrants).toContain("const ACCESS_GRANT_CLEANUP_BATCH = 500");
    expect(accessGrants).toContain("LIMIT ${ACCESS_GRANT_CLEANUP_BATCH}");
    expect(accessGrants.match(/AND "expiresAt" < \$\{cutoff\.toISOString\(\)\}::timestamp/g)).toHaveLength(1);
  });

  it("uses only bounded raw cleanup statements, not unbounded deleteMany", () => {
    for (const file of [
      "src/lib/security/rate-limit.ts",
      "src/lib/security/access-grant.ts",
      "src/lib/security/writing-quota.ts",
    ]) {
      const cleanupSource = source(file).slice(source(file).lastIndexOf("const "));
      expect(cleanupSource).not.toContain("deleteMany");
      expect(cleanupSource).not.toContain("console.");
      expect(cleanupSource).toContain('return { status: "infrastructure-error" }');
    }
  });

  it("allows only GET to mutate and explicitly rejects every other route method", () => {
    const route = source("src/app/api/cron/security-cleanup/route.ts");
    expect(route).toContain('import "server-only"');
    expect(route).toContain('export const runtime = "nodejs"');
    expect(route).toContain('export const dynamic = "force-dynamic"');
    expect(route).toContain('"Cache-Control": "no-store"');
    expect(route).toContain('Allow: "GET"');
    expect(route).toContain("export async function GET");
    for (const method of ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      expect(route).toContain(`export const ${method} = methodNotAllowed`);
    }
    expect(route).not.toContain("searchParams");
    expect(route).not.toContain("x-vercel-cron-schedule");
    expect(route).not.toContain("user-agent");
    expect(route).not.toContain("redirect(");
  });

  it("configures exactly one daily UTC Vercel Cron path without a secret", () => {
    const raw = source("vercel.json");
    const config = JSON.parse(raw) as { crons?: Array<{ path?: string; schedule?: string }> };
    expect(config.crons).toEqual([{ path: "/api/cron/security-cleanup", schedule: "17 3 * * *" }]);
    expect(raw).not.toContain("CRON_SECRET");
    expect(raw).not.toContain("Authorization");

    const nextConfig = source("next.config.ts");
    expect(nextConfig).not.toContain("trailingSlash");
    expect(nextConfig).not.toContain("redirects");
    for (const file of ["middleware.ts", "src/middleware.ts", "proxy.ts"]) {
      expect(fs.existsSync(path.join(process.cwd(), file))).toBe(false);
    }
  });

  it("routes only Listening media through the real proxy matcher, never cron or admin paths", async () => {
    const { config } = await import("@/proxy");
    expect(config.matcher).toEqual(["/media/listening/:path*"]);
    for (const url of [
      "/api/cron/security-cleanup",
      "/api/cron/security-cleanup?attempt=1",
      "/api/cron/security-cleanup/",
      "/api/health",
      "/admin",
      "/admin/listening-review",
    ]) {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(false);
    }
    expect(unstable_doesMiddlewareMatch({
      config,
      nextConfig: {},
      url: "/media/listening/example.mp3",
    })).toBe(true);
  });

  it("documents the server-only cron secret without a real value", () => {
    const example = source(".env.example");
    expect(example).toContain('CRON_SECRET=""');
    expect(example).toContain("Authorization: Bearer <CRON_SECRET>");
    expect(example).toContain("at least 32 random bytes");
    expect(example).toContain("16-512 UTF-8 bytes");
    expect(example).toContain("Never prefix with NEXT_PUBLIC_");
  });

  it("does not add a process-local scheduler lock or retry loop", () => {
    const core = source("src/lib/security/cleanup-core.ts");
    expect(core).not.toContain("new Map");
    expect(core).not.toContain("setInterval");
    expect(core).not.toContain("setTimeout");
    expect(core).not.toContain("while (");
  });
});

describe("static contest grant invalidation coverage", () => {
  it.each([
    "src/lib/contests.ts",
    "src/app/admin/contests-builder/actions.ts",
    "scripts/db-import-portable.ts",
  ])("updates the boundary and deletes grants transactionally in %s", (file) => {
    const implementation = source(file);
    expect(implementation).toContain("accessCodeUpdatedAt: new Date()");
    expect(implementation).toContain("contestAccessGrant.deleteMany");
    expect(implementation).toContain("$transaction");
  });

  it("locks the contest while verifying and creating a grant", () => {
    const implementation = source("src/lib/security/access-grant.ts");
    expect(implementation).toContain("FOR UPDATE");
    expect(implementation).toContain("verifyAccessCode(providedCode, contest.accessCode)");
  });
});

describe("static replay predicates", () => {
  it.each(["src/lib/diagnostic.ts"])(
    "serializes concurrent in-progress attempt creation in %s",
    (file) => {
      expect(source(file)).toContain("pg_advisory_xact_lock");
    },
  );

  it("scopes contest finalization to attempt, contest, user, and IN_PROGRESS", () => {
    const implementation = source("src/lib/contests.ts");
    expect(implementation).toContain("id: attemptId");
    expect(implementation).toContain("contestId: contest.id");
    expect(implementation).toContain("userId,");
    expect(implementation).toContain('status: "IN_PROGRESS"');
    expect(implementation).toContain("claimSingleWinner");
  });

  it("revalidates locked availability and publication before creating or resuming", () => {
    const implementation = source("src/lib/contests.ts");
    const start = implementation.slice(implementation.indexOf("export async function createContestAttempt"));
    expect(start.indexOf("await authorizeContestAttempt")).toBeGreaterThan(-1);
    expect(start.indexOf("await authorizeContestAttempt")).toBeLessThan(start.indexOf("tx.contestAttempt.findFirst"));
    const authorization = implementation.slice(implementation.indexOf("async function authorizeContestAttempt"), implementation.indexOf("export async function loadContestAttempt"));
    expect(authorization.indexOf("await lockContestForAdminMutation")).toBeLessThan(authorization.indexOf("tx.contestAttempt.findFirst"));
    expect(authorization).toContain("shareLockPublishedProblems");
    expect(authorization).toContain("hasPublishedContestProblems");
    expect(authorization).toContain("evaluateAccessGrant");
    expect(source("src/lib/admin/mutation-locks.ts")).toContain("FOR UPDATE");
  });

  it("claims diagnostic finalization before transactional side effects", () => {
    const implementation = source("src/lib/diagnostic.ts");
    expect(implementation).toContain("runSingleWinnerTransaction");
    expect(implementation).toContain("id: attemptId");
    expect(implementation).toContain('status: "IN_PROGRESS"');
  });
});

describe("static schema and migration integrity", () => {
  it("contains required constraints, enums, foreign keys, and cascade behavior", () => {
    const schema = source("prisma/schema.prisma");
    const migration = source("prisma/migrations/20260711152247_add_security_rate_limits/migration.sql");
    expect(schema).toContain("enum WritingQuotaReservationStatus");
    expect(schema).toContain('dbgenerated("gen_random_uuid()::text")');
    expect(migration).toContain('CONSTRAINT "RateLimitBucket_count_check" CHECK ("count" >= 1)');
    expect(migration).toContain('CHECK ("slot_number" >= 1 AND "slot_number" <= 5)');
    expect(migration.match(/ON DELETE CASCADE/g)).toHaveLength(3);
    expect(migration.match(/ON UPDATE CASCADE/g)).toHaveLength(3);
  });
});

describe("static unsafe Route Handler origin coverage", () => {
  const routes = [
    "src/app/api/submissions/route.ts",
    "src/app/api/practice/random/route.ts",
    "src/app/api/writing/grade/route.ts",
    "src/app/api/admin/contests-import/parse/route.ts",
    "src/app/api/admin/import/files/commit/route.ts",
    "src/app/api/admin/import/validate/route.ts",
    "src/app/api/admin/import/commit/route.ts",
    "src/app/api/admin/import/files/validate/route.ts",
  ];

  it.each(routes)("validates origin in %s", (file) => {
    expect(source(file)).toContain("validateRequestOrigin");
  });
});
