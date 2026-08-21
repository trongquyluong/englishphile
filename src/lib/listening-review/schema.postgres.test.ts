import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const enabled = process.env.RUN_LISTENING_REVIEW_POSTGRES_INTEGRATION === "1";
const describePostgres = enabled ? describe : describe.skip;
const databaseUrl = process.env.LISTENING_REVIEW_TEST_DATABASE_URL ?? "";
const schemaName = `listening_review_test_${process.pid}_${Date.now()}`.replace(/[^a-zA-Z0-9_]/g, "_");
const migrationSql = readFileSync(
  path.join(process.cwd(), "prisma", "migrations", "20260813010000_add_listening_review_workflow", "migration.sql"),
  "utf8",
);

function databaseName(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.pathname.split("/").filter(Boolean).at(-1) ?? "";
  } catch {
    return "";
  }
}

function assertDisposableDatabase(): void {
  if (!databaseUrl || !databaseName(databaseUrl).includes("listening_review_test")) {
    throw new Error("Listening review PostgreSQL tests require LISTENING_REVIEW_TEST_DATABASE_URL with database name containing listening_review_test.");
  }
}

function withSchema(sql: string): string {
  return `SET search_path TO "${schemaName}", public;\n${sql}`;
}

function execSql(sql: string): string {
  assertDisposableDatabase();
  return execFileSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q"], {
    cwd: process.cwd(),
    encoding: "utf8",
    input: withSchema(sql),
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function sqlResult(sql: string) {
  assertDisposableDatabase();
  return spawnSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q"], {
    cwd: process.cwd(),
    encoding: "utf8",
    input: withSchema(sql),
  });
}

function sqlResultAsync(sql: string): Promise<{ status: number | null; stdout: string; stderr: string }> {
  assertDisposableDatabase();
  const child = spawn("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q"], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });
  child.stdin.end(withSchema(sql));
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function expectSqlFailure(sql: string, expectedMessage: string): void {
  const result = sqlResult(sql);
  expect(result.status).not.toBe(0);
  expect(`${result.stdout}\n${result.stderr}`).toContain(expectedMessage);
}

function expectScalar(sql: string, expected: string): void {
  const output = execSql(sql).trim();
  expect(output.split(/\r?\n/).at(-1)?.trim()).toBe(expected);
}

function insertSession(id = "session-1", state = "IN_REVIEW"): void {
  execSql(`
    INSERT INTO "ListeningReviewSession" (
      "id", "state", "version", "packId", "packHash", "gitCommitSha",
      "snapshotJson", "creatorUserId"
    )
    VALUES (
      '${id}', '${state}', 1, 'phase2-listening-pilot-001', repeat('a', 64), repeat('b', 40),
      '{"contractVersion":1,"questions":[]}'::jsonb, 'creator-user'
    );
  `);
}

beforeAll(() => {
  if (!enabled) return;
  assertDisposableDatabase();
  execFileSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q"], {
    cwd: process.cwd(),
    encoding: "utf8",
    input: `
      CREATE SCHEMA "${schemaName}";
      SET search_path TO "${schemaName}", public;
      CREATE TYPE "QuestionType" AS ENUM ('LISTENING_MCQ', 'LISTENING_SHORT_ANSWER');
      CREATE TABLE "User" ("id" TEXT NOT NULL, CONSTRAINT "User_pkey" PRIMARY KEY ("id"));
      ${migrationSql}
      INSERT INTO "User" ("id") VALUES
        ('creator-user'), ('assigner-user'), ('content-user'), ('delivery-user'), ('upload-user');
    `,
    stdio: ["pipe", "pipe", "pipe"],
  });
});

afterAll(() => {
  if (!enabled || !databaseUrl) return;
  assertDisposableDatabase();
  execFileSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q"], {
    cwd: process.cwd(),
    encoding: "utf8",
    input: `DROP SCHEMA IF EXISTS "${schemaName}" CASCADE;`,
    stdio: ["pipe", "pipe", "pipe"],
  });
});

describePostgres("Listening review PostgreSQL persistence constraints", () => {
  it("keeps one user from occupying both session roles", () => {
    insertSession("role-session");
    execSql(`
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('role-a', 'role-session', 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'assigner-user');
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('role-b', 'role-session', 'DELIVERY_REVIEWER', 'content-user', 'R-DELIVERY', 'assigner-user');
    `, "ListeningReviewAssignment_sessionId_reviewerUserId_key");
  });

  it("lets exactly one concurrent assignment of the same reviewer commit", async () => {
    insertSession("concurrent-session");
    const firstSql = `
      BEGIN;
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('concurrent-a', 'concurrent-session', 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT-A', 'assigner-user');
      SELECT pg_sleep(0.2);
      COMMIT;
    `;
    const secondSql = `
      BEGIN;
      SELECT pg_sleep(0.05);
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('concurrent-b', 'concurrent-session', 'DELIVERY_REVIEWER', 'content-user', 'R-DELIVERY-B', 'assigner-user');
      COMMIT;
    `;
    const [first, second] = await Promise.all([sqlResultAsync(firstSql), sqlResultAsync(secondSql)]);
    const statuses = [first.status, second.status];

    expect(statuses.filter((status) => status === 0)).toHaveLength(1);
    expect(statuses.every((status) => status === 0 || status === 3)).toBe(true);
    expect(`${first.stderr}\n${second.stderr}`).toContain("ListeningReviewAssignment_sessionId_reviewerUserId_key");
  });

  it("rejects duplicate role assignment and duplicate submitted revisions", () => {
    insertSession("revision-session");
    execSql(`
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('assignment-content', 'revision-session', 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'assigner-user');
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES (
        'question-review-1', 'revision-session', 'question-1', repeat('c', 64), 1, 'CONTENT_REVIEWER',
        'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{"LINGUISTICALLY_CORRECT":true}'::jsonb
      );
      INSERT INTO "ListeningDeliveryCheck" (
        "id", "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES (
        'delivery-check-1', 'revision-session', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE',
        'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER',
        'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{"USER_INITIATED_NO_AUTOPLAY":true}'::jsonb
      );
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningReviewAssignment" ("id", "sessionId", "role", "reviewerUserId", "reviewerCode", "assignedByUserId")
      VALUES ('assignment-duplicate', 'revision-session', 'CONTENT_REVIEWER', 'delivery-user', 'R-DELIVERY', 'assigner-user');
    `, "ListeningReviewAssignment_sessionId_role_key");
    expectSqlFailure(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES (
        'question-review-duplicate', 'revision-session', 'question-1', repeat('c', 64), 1, 'CONTENT_REVIEWER',
        'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb
      );
    `, "ListeningQuestionReview_sessionId_questionId_revision_key");
    expectSqlFailure(`
      INSERT INTO "ListeningDeliveryCheck" (
        "id", "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES (
        'delivery-check-duplicate', 'revision-session', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE',
        'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER',
        'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{}'::jsonb
      );
    `, "ListeningDeliveryCheck_sessionId_cellKey_revision_key");
  });

  it("keeps idempotency keys actor-global and conflict-checkable with nullable sessions", () => {
    insertSession("idempotency-session");
    execSql(`
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES (
        'idempotency-1', 'content-user', 'CREATE_SESSION', NULL, 'same-key', repeat('d', 64),
        'COMPLETED', '{"ok":true}'::jsonb, CURRENT_TIMESTAMP
      );
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningReviewIdempotency" ("id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest")
      VALUES ('idempotency-duplicate', 'content-user', 'CREATE_SESSION', NULL, 'same-key', repeat('d', 64));
    `, "ListeningReviewIdempotency_actorUserId_idempotencyKey_key");
    expectScalar(`
      SELECT CASE
        WHEN "action" = 'CREATE_SESSION' AND "sessionId" IS NULL AND "requestDigest" = repeat('d', 64)
        THEN "resultJson"->>'ok'
        ELSE 'IDEMPOTENCY_CONFLICT'
      END
      FROM "ListeningReviewIdempotency"
      WHERE "actorUserId" = 'content-user' AND "idempotencyKey" = 'same-key';
    `, "t");
    expectScalar(`
      SELECT CASE
        WHEN "action" = 'SUBMIT_REVIEW' AND "sessionId" IS NULL AND "requestDigest" = repeat('e', 64)
        THEN "resultJson"->>'ok'
        ELSE 'IDEMPOTENCY_CONFLICT'
      END
      FROM "ListeningReviewIdempotency"
      WHERE "actorUserId" = 'content-user' AND "idempotencyKey" = 'same-key';
    `, "IDEMPOTENCY_CONFLICT");
  });

  it("requires evidence refs to target exactly one submitted revision", () => {
    insertSession("evidence-session");
    execSql(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('evidence-question-review', 'evidence-session', 'question-1', repeat('f', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningDeliveryCheck" (
        "id", "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('evidence-delivery-check', 'evidence-session', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE', 'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER', 'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status"
      )
      VALUES ('upload-1', 'evidence-session', 'question-1', '/evidence/one.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED');
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-neither', 'evidence-session', 'upload-1', 'SCREENSHOT', '/evidence/one.png', 'image/png', 100, repeat('1', 64), 'upload-user');
    `, "ListeningEvidenceRef_reviewTarget_check");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "deliveryCheckId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-both', 'evidence-session', 'upload-1', 'evidence-question-review', 'evidence-delivery-check', 'SCREENSHOT', '/evidence/one.png', 'image/png', 100, repeat('1', 64), 'upload-user');
    `, "ListeningEvidenceRef_reviewTarget_check");
  });

  it("rejects update/delete of submitted rows and rejects terminal session rollback", () => {
    insertSession("immutable-session", "FINALIZED");
    execSql(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('immutable-question-review', 'immutable-session', 'question-1', repeat('a', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningDeliveryCheck" (
        "id", "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('immutable-delivery-check', 'immutable-session', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE', 'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER', 'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status"
      )
      VALUES ('immutable-upload', 'immutable-session', 'question-1', '/evidence/two.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED');
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('immutable-evidence-ref', 'immutable-session', 'immutable-upload', 'immutable-question-review', 'SCREENSHOT', '/evidence/two.png', 'image/png', 100, repeat('2', 64), 'upload-user');
    `);

    expectSqlFailure(`UPDATE "ListeningQuestionReview" SET "note" = 'changed' WHERE "id" = 'immutable-question-review';`, "immutable Listening review rows cannot be updated");
    expectSqlFailure(`DELETE FROM "ListeningDeliveryCheck" WHERE "id" = 'immutable-delivery-check';`, "immutable Listening review rows cannot be deleted");
    expectSqlFailure(`UPDATE "ListeningEvidenceRef" SET "retentionStatus" = 'PURGED' WHERE "id" = 'immutable-evidence-ref';`, "immutable Listening review rows cannot be updated");
    expectSqlFailure(`UPDATE "ListeningReviewSession" SET "state" = 'IN_REVIEW' WHERE "id" = 'immutable-session';`, "terminal Listening review sessions cannot change state");
  });
});
