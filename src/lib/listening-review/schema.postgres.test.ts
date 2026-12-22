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
const readyMigrationSql = readFileSync(
  path.join(process.cwd(), "prisma", "migrations", "20260822102000_add_listening_evidence_ready_state", "migration.sql"),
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
  return execFileSync("psql", [databaseUrl, "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], {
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
      ${readyMigrationSql}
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
  it("enforces callback-ready metadata before verification", () => {
    insertSession("ready-evidence-session");
    execSql(`
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType",
        "maxBytes", "uploaderUserId", "expiresAt", "status"
      )
      VALUES (
        'ready-evidence-upload', 'ready-evidence-session', 'question-1', '/evidence/ready.txt',
        'TEXT_LOG', 'text/plain', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'PENDING'
      );
    `);

    expectSqlFailure(`
      UPDATE "ListeningEvidenceUpload"
      SET "status" = 'READY_FOR_VERIFICATION'
      WHERE "id" = 'ready-evidence-upload';
    `, "ListeningEvidenceUpload_readyMetadata_check");

    execSql(`
      UPDATE "ListeningEvidenceUpload"
      SET
        "status" = 'READY_FOR_VERIFICATION',
        "readyDeclaredMimeType" = 'text/plain',
        "readyDeclaredByteLength" = 12,
        "readyAt" = CURRENT_TIMESTAMP
      WHERE "id" = 'ready-evidence-upload';

      UPDATE "ListeningEvidenceUpload"
      SET
        "status" = 'VERIFIED',
        "verifiedKind" = 'TEXT_LOG',
        "verifiedMimeType" = 'text/plain',
        "verifiedByteLength" = 12,
        "verifiedSha256" = repeat('a', 64),
        "verifiedAt" = CURRENT_TIMESTAMP
      WHERE "id" = 'ready-evidence-upload';
    `);
  });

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

  it("reserves and completes one actor-global idempotency row", () => {
    execSql(`
      INSERT INTO "ListeningReviewIdempotency" ("id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest")
      VALUES ('idempotency-reserve-complete', 'content-user', 'CREATE_SESSION', NULL, 'reserve-complete-key', repeat('d', 64));
      UPDATE "ListeningReviewIdempotency"
      SET "status" = 'COMPLETED',
          "resultJson" = '{"boundedResult":"replay-ok"}'::jsonb,
          "completedAt" = CURRENT_TIMESTAMP
      WHERE "id" = 'idempotency-reserve-complete' AND "status" = 'RESERVED';
    `);

    expectScalar(`
      SELECT "status" || ':' || ("resultJson"->>'boundedResult')
      FROM "ListeningReviewIdempotency"
      WHERE "actorUserId" = 'content-user'
        AND "idempotencyKey" = 'reserve-complete-key'
        AND "action" = 'CREATE_SESSION'
        AND "sessionId" IS NULL
        AND "requestDigest" = repeat('d', 64);
    `, "COMPLETED:replay-ok");
    expectSqlFailure(`
      INSERT INTO "ListeningReviewIdempotency" ("id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest")
      VALUES ('idempotency-reserve-duplicate', 'content-user', 'CREATE_SESSION', NULL, 'reserve-complete-key', repeat('d', 64));
    `, "ListeningReviewIdempotency_actorUserId_idempotencyKey_key");
  });

  it("rejects completed idempotency result update and delete", () => {
    execSql(`
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES (
        'idempotency-completed-immutable', 'content-user', 'CREATE_SESSION', NULL, 'completed-immutable-key', repeat('e', 64),
        'COMPLETED', '{"boundedResult":"replay-ok"}'::jsonb, CURRENT_TIMESTAMP
      );
    `);

    expectSqlFailure(`
      UPDATE "ListeningReviewIdempotency"
      SET "resultJson" = '{"boundedResult":"changed"}'::jsonb
      WHERE "id" = 'idempotency-completed-immutable';
    `, "completed Listening review idempotency results cannot be changed");
    expectSqlFailure(`
      DELETE FROM "ListeningReviewIdempotency"
      WHERE "id" = 'idempotency-completed-immutable';
    `, "completed Listening review idempotency results cannot be deleted");
  });

  it("rejects idempotency re-use for changed session or digest", () => {
    insertSession("idempotency-session-a");
    insertSession("idempotency-session-b");
    execSql(`
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES (
        'idempotency-session-a', 'content-user', 'SUBMIT_REVIEW', 'idempotency-session-a', 'same-session-key', repeat('f', 64),
        'COMPLETED', '{"boundedResult":"session-a"}'::jsonb, CURRENT_TIMESTAMP
      );
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES (
        'idempotency-digest-a', 'content-user', 'CREATE_SESSION', NULL, 'same-digest-key', repeat('1', 64),
        'COMPLETED', '{"boundedResult":"digest-a"}'::jsonb, CURRENT_TIMESTAMP
      );
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningReviewIdempotency" ("id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest")
      VALUES ('idempotency-session-b', 'content-user', 'SUBMIT_REVIEW', 'idempotency-session-b', 'same-session-key', repeat('f', 64));
    `, "ListeningReviewIdempotency_actorUserId_idempotencyKey_key");
    expectSqlFailure(`
      INSERT INTO "ListeningReviewIdempotency" ("id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest")
      VALUES ('idempotency-digest-b', 'content-user', 'CREATE_SESSION', NULL, 'same-digest-key', repeat('2', 64));
    `, "ListeningReviewIdempotency_actorUserId_idempotencyKey_key");
  });

  it("classifies idempotency replay and conflicts without exposing stored payloads", () => {
    insertSession("classification-session-a");
    insertSession("classification-session-b");
    execSql(`
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES
        (
          'idempotency-classify-session', 'content-user', 'SUBMIT_REVIEW', 'classification-session-a',
          'classify-session-key', repeat('4', 64), 'COMPLETED',
          '{"boundedResult":"do-not-expose-session-payload"}'::jsonb, CURRENT_TIMESTAMP
        ),
        (
          'idempotency-classify-null-session', 'content-user', 'CREATE_SESSION', NULL,
          'classify-null-session-key', repeat('5', 64), 'COMPLETED',
          '{"boundedResult":"do-not-expose-null-session-payload"}'::jsonb, CURRENT_TIMESTAMP
        );
    `);

    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-session-key', 'SUBMIT_REVIEW', 'classification-session-a', repeat('4', 64)
      );
    `, "IDEMPOTENCY_REPLAY");
    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-session-key', 'CREATE_SESSION', 'classification-session-a', repeat('4', 64)
      );
    `, "IDEMPOTENCY_CONFLICT");
    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-session-key', 'SUBMIT_REVIEW', 'classification-session-b', repeat('4', 64)
      );
    `, "IDEMPOTENCY_CONFLICT");
    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-session-key', 'SUBMIT_REVIEW', 'classification-session-a', repeat('6', 64)
      );
    `, "IDEMPOTENCY_CONFLICT");
    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-null-session-key', 'CREATE_SESSION', NULL::text, repeat('5', 64)
      );
    `, "IDEMPOTENCY_REPLAY");
    expectScalar(`
      SELECT "classify_listening_review_idempotency"(
        'content-user', 'classify-null-session-key', 'CREATE_SESSION', 'classification-session-a', repeat('5', 64)
      );
    `, "IDEMPOTENCY_CONFLICT");
  });

  it("rejects oversized completed idempotency results", () => {
    expectSqlFailure(`
      INSERT INTO "ListeningReviewIdempotency" (
        "id", "actorUserId", "action", "sessionId", "idempotencyKey", "requestDigest", "status", "resultJson", "completedAt"
      )
      VALUES (
        'idempotency-oversized-result', 'content-user', 'CREATE_SESSION', NULL, 'oversized-result-key', repeat('3', 64),
        'COMPLETED', jsonb_build_object('payload', repeat('x', 9000)), CURRENT_TIMESTAMP
      );
    `, "ListeningReviewIdempotency_resultJson_check");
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
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status",
        "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt"
      )
      VALUES ('upload-1', 'evidence-session', 'question-1', '/evidence/one.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP);
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-neither', 'evidence-session', 'upload-1', 'SCREENSHOT', '/evidence/one.png', 'image/png', 100, repeat('1', 64), 'upload-user');
    `, "ListeningEvidenceRef_reviewTarget_check");
    // A question upload cannot also target a delivery check. The provenance
    // trigger rejects that mismatch before PostgreSQL evaluates the CHECK.
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "deliveryCheckId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-both', 'evidence-session', 'upload-1', 'evidence-question-review', 'evidence-delivery-check', 'SCREENSHOT', '/evidence/one.png', 'image/png', 100, repeat('1', 64), 'upload-user');
    `, "Listening review evidence upload target must match delivery check");
  });

  it("rejects evidence refs for unverified uploads and mismatched provenance", () => {
    insertSession("provenance-session-a");
    insertSession("provenance-session-b");
    execSql(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES
        ('provenance-question-a', 'provenance-session-a', 'question-1', repeat('a', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb),
        ('provenance-question-b', 'provenance-session-b', 'question-1', repeat('b', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningDeliveryCheck" (
        "id", "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES
        ('provenance-delivery-a', 'provenance-session-a', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE', 'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER', 'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{}'::jsonb),
        ('provenance-delivery-b', 'provenance-session-b', 'cell-1', 'asset-1', 'LISTENING_MCQ', 'PRACTICE', 'CHROME', 'ANDROID', 'PHONE', 'PHYSICAL', 'TALKBACK', 1, 'DELIVERY_REVIEWER', 'delivery-user', 'R-DELIVERY', 'Delivery Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "targetCellKey", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status",
        "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt"
      )
      VALUES
        ('upload-pending', 'provenance-session-a', 'question-1', NULL, '/evidence/pending.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'PENDING', NULL, NULL, NULL),
        ('upload-cross-session', 'provenance-session-b', 'question-1', NULL, '/evidence/cross.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-cross-review', 'provenance-session-a', 'question-1', NULL, '/evidence/cross-review.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-cross-delivery', 'provenance-session-a', NULL, 'cell-1', '/evidence/cross-delivery.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-wrong-question', 'provenance-session-a', 'question-2', NULL, '/evidence/wrong-question.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-wrong-delivery', 'provenance-session-a', NULL, 'cell-2', '/evidence/wrong-delivery.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-valid-question', 'provenance-session-a', 'question-1', NULL, '/evidence/valid-question.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP),
        ('upload-valid-delivery', 'provenance-session-a', NULL, 'cell-1', '/evidence/valid-delivery.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP);
    `);

    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-pending', 'provenance-session-a', 'upload-pending', 'provenance-question-a', 'SCREENSHOT', '/evidence/pending.png', 'image/png', 100, repeat('3', 64), 'upload-user');
    `, "Listening review evidence refs require a verified upload");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-cross-session', 'provenance-session-a', 'upload-cross-session', 'provenance-question-a', 'SCREENSHOT', '/evidence/cross.png', 'image/png', 100, repeat('4', 64), 'upload-user');
    `, "Listening review evidence ref session must match upload session");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-cross-review', 'provenance-session-a', 'upload-cross-review', 'provenance-question-b', 'SCREENSHOT', '/evidence/cross-review.png', 'image/png', 100, repeat('5', 64), 'upload-user');
    `, "Listening review evidence ref session must match question review session");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "deliveryCheckId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-cross-delivery', 'provenance-session-a', 'upload-cross-delivery', 'provenance-delivery-b', 'SCREENSHOT', '/evidence/cross-delivery.png', 'image/png', 100, repeat('0', 64), 'upload-user');
    `, "Listening review evidence ref session must match delivery check session");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-wrong-question', 'provenance-session-a', 'upload-wrong-question', 'provenance-question-a', 'SCREENSHOT', '/evidence/wrong-question.png', 'image/png', 100, repeat('6', 64), 'upload-user');
    `, "Listening review evidence upload target must match question review");
    expectSqlFailure(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "deliveryCheckId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-wrong-delivery', 'provenance-session-a', 'upload-wrong-delivery', 'provenance-delivery-a', 'SCREENSHOT', '/evidence/wrong-delivery.png', 'image/png', 100, repeat('7', 64), 'upload-user');
    `, "Listening review evidence upload target must match delivery check");

    execSql(`
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-valid-question', 'provenance-session-a', 'upload-valid-question', 'provenance-question-a', 'SCREENSHOT', '/evidence/valid-question.png', 'image/png', 100, repeat('8', 64), 'upload-user');
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "deliveryCheckId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-valid-delivery', 'provenance-session-a', 'upload-valid-delivery', 'provenance-delivery-a', 'SCREENSHOT', '/evidence/valid-delivery.png', 'image/png', 100, repeat('9', 64), 'upload-user');
    `);
  });

  it("rejects referenced upload provenance changes", () => {
    insertSession("upload-freeze-session");
    insertSession("upload-freeze-other-session");
    execSql(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('upload-freeze-question', 'upload-freeze-session', 'question-1', repeat('a', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status",
        "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt"
      )
      VALUES ('upload-freeze', 'upload-freeze-session', 'question-1', '/evidence/freeze.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP);
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('evidence-freeze', 'upload-freeze-session', 'upload-freeze', 'upload-freeze-question', 'SCREENSHOT', '/evidence/freeze.png', 'image/png', 100, repeat('a', 64), 'upload-user');
    `);

    expectSqlFailure(`
      UPDATE "ListeningEvidenceUpload"
      SET "status" = 'ORPHANED'
      WHERE "id" = 'upload-freeze';
    `, "referenced Listening review evidence uploads cannot change provenance");
    expectSqlFailure(`
      UPDATE "ListeningEvidenceUpload"
      SET "targetQuestionId" = 'question-2'
      WHERE "id" = 'upload-freeze';
    `, "referenced Listening review evidence uploads cannot change provenance");
    expectSqlFailure(`
      UPDATE "ListeningEvidenceUpload"
      SET "sessionId" = 'upload-freeze-other-session'
      WHERE "id" = 'upload-freeze';
    `, "referenced Listening review evidence uploads cannot change provenance");
  });

  it("serializes evidence ref insert against concurrent upload provenance update", async () => {
    insertSession("serialized-provenance-session-a");
    insertSession("serialized-provenance-session-b");
    execSql(`
      INSERT INTO "ListeningQuestionReview" (
        "id", "sessionId", "questionId", "questionHash", "revision", "role", "reviewerUserId",
        "reviewerCode", "reviewerDisplayName", "result", "checklistJson"
      )
      VALUES ('serialized-provenance-question', 'serialized-provenance-session-a', 'question-1', repeat('a', 64), 1, 'CONTENT_REVIEWER', 'content-user', 'R-CONTENT', 'Content Reviewer', 'PASS', '{}'::jsonb);
      INSERT INTO "ListeningEvidenceUpload" (
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status",
        "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt"
      )
      VALUES ('serialized-provenance-upload', 'serialized-provenance-session-a', 'question-1', '/evidence/serialized.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP);
    `);
    const insertRefSql = `
      BEGIN;
      INSERT INTO "ListeningEvidenceRef" (
        "id", "sessionId", "uploadId", "questionReviewId", "kind", "objectPathname", "mimeType", "byteLength", "sha256", "uploaderUserId"
      )
      VALUES ('serialized-provenance-ref', 'serialized-provenance-session-a', 'serialized-provenance-upload', 'serialized-provenance-question', 'SCREENSHOT', '/evidence/serialized.png', 'image/png', 100, repeat('a', 64), 'upload-user');
      SELECT pg_sleep(0.2);
      COMMIT;
    `;
    const updateUploadSql = `
      BEGIN;
      SELECT pg_sleep(0.05);
      UPDATE "ListeningEvidenceUpload"
      SET "sessionId" = 'serialized-provenance-session-b'
      WHERE "id" = 'serialized-provenance-upload';
      COMMIT;
    `;

    const [insertRef, updateUpload] = await Promise.all([
      sqlResultAsync(insertRefSql),
      sqlResultAsync(updateUploadSql),
    ]);
    const statuses = [insertRef.status, updateUpload.status];
    const combinedOutput = `${insertRef.stdout}\n${insertRef.stderr}\n${updateUpload.stdout}\n${updateUpload.stderr}`;

    expect(statuses.filter((status) => status === 0)).toHaveLength(1);
    expect(statuses.every((status) => status === 0 || status === 3)).toBe(true);
    expect(combinedOutput).not.toMatch(/deadlock detected/i);
    expect(combinedOutput).toMatch(/referenced Listening review evidence uploads cannot change provenance|Listening review evidence ref session must match upload session/);
    expectScalar(`
      SELECT COUNT(*)::text
      FROM "ListeningEvidenceRef" ref
      JOIN "ListeningEvidenceUpload" upload ON upload."id" = ref."uploadId"
      LEFT JOIN "ListeningQuestionReview" question_review ON question_review."id" = ref."questionReviewId"
      LEFT JOIN "ListeningDeliveryCheck" delivery_check ON delivery_check."id" = ref."deliveryCheckId"
      WHERE ref."uploadId" = 'serialized-provenance-upload'
        AND (
          ref."sessionId" IS DISTINCT FROM upload."sessionId"
          OR (
            question_review."id" IS NOT NULL
            AND (
              ref."sessionId" IS DISTINCT FROM question_review."sessionId"
              OR upload."targetQuestionId" IS DISTINCT FROM question_review."questionId"
              OR upload."targetCellKey" IS NOT NULL
            )
          )
          OR (
            delivery_check."id" IS NOT NULL
            AND (
              ref."sessionId" IS DISTINCT FROM delivery_check."sessionId"
              OR upload."targetCellKey" IS DISTINCT FROM delivery_check."cellKey"
              OR upload."targetQuestionId" IS NOT NULL
            )
          )
        );
    `, "0");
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
        "id", "sessionId", "targetQuestionId", "objectPathname", "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt", "status",
        "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt"
      )
      VALUES ('immutable-upload', 'immutable-session', 'question-1', '/evidence/two.png', 'SCREENSHOT', 'image/png', 1000, 'upload-user', CURRENT_TIMESTAMP + interval '1 hour', 'VERIFIED', 'image/png', 100, CURRENT_TIMESTAMP);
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
