import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const BASE_HEAD = "c2882c1920a3f91e829984d8c003eca90570e7cb";
const SCHEMA_PATH = path.join(process.cwd(), "prisma", "schema.prisma");
const MIGRATION_PATH = path.join(
  process.cwd(),
  "prisma",
  "migrations",
  "20260813010000_add_listening_review_workflow",
  "migration.sql",
);
const READY_MIGRATION_PATH = path.join(
  process.cwd(),
  "prisma",
  "migrations",
  "20260822102000_add_listening_evidence_ready_state",
  "migration.sql",
);
const POSTGRES_TEST_PATH = path.join(process.cwd(), "src", "lib", "listening-review", "schema.postgres.test.ts");

const schema = readFileSync(SCHEMA_PATH, "utf8");
const migrationExists = existsSync(MIGRATION_PATH);
const migrationSql = migrationExists ? readFileSync(MIGRATION_PATH, "utf8") : "";
const readyMigrationExists = existsSync(READY_MIGRATION_PATH);
const readyMigrationSql = readyMigrationExists ? readFileSync(READY_MIGRATION_PATH, "utf8") : "";
const postgresTestSource = readFileSync(POSTGRES_TEST_PATH, "utf8");

const workflowModels = [
  "ListeningReviewSession",
  "ListeningReviewAssignment",
  "ListeningQuestionReview",
  "ListeningDeliveryCheck",
  "ListeningEvidenceUpload",
  "ListeningEvidenceRef",
  "ListeningReviewIdempotency",
] as const;

const immutableTables = [
  "ListeningQuestionReview",
  "ListeningDeliveryCheck",
  "ListeningEvidenceRef",
] as const;

const enums = {
  ListeningReviewSessionState: ["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF", "FINALIZED", "VOID"],
  ListeningReviewRole: ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"],
  ListeningReviewResult: ["PASS", "NEEDS_CHANGES", "BLOCKED"],
  ListeningDeliveryEnvironment: ["PHYSICAL", "CLOUD_DEVICE", "EMULATED"],
  ListeningEvidenceKind: ["SCREENSHOT", "TEXT_LOG", "STRUCTURED_LOG", "SCREEN_RECORDING"],
  ListeningEvidenceRetentionStatus: ["ACTIVE", "PURGED"],
  ListeningEvidenceUploadStatus: ["PENDING", "READY_FOR_VERIFICATION", "VERIFIED", "REJECTED", "ORPHANED"],
} as const;

const foreignKeys = [
  ["ListeningReviewAssignment", "sessionId", "ListeningReviewSession"],
  ["ListeningReviewAssignment", "reviewerUserId", "User"],
  ["ListeningReviewAssignment", "assignedByUserId", "User"],
  ["ListeningQuestionReview", "sessionId", "ListeningReviewSession"],
  ["ListeningQuestionReview", "reviewerUserId", "User"],
  ["ListeningDeliveryCheck", "sessionId", "ListeningReviewSession"],
  ["ListeningDeliveryCheck", "reviewerUserId", "User"],
  ["ListeningEvidenceUpload", "sessionId", "ListeningReviewSession"],
  ["ListeningEvidenceUpload", "uploaderUserId", "User"],
  ["ListeningEvidenceRef", "sessionId", "ListeningReviewSession"],
  ["ListeningEvidenceRef", "uploadId", "ListeningEvidenceUpload"],
  ["ListeningEvidenceRef", "questionReviewId", "ListeningQuestionReview"],
  ["ListeningEvidenceRef", "deliveryCheckId", "ListeningDeliveryCheck"],
  ["ListeningEvidenceRef", "uploaderUserId", "User"],
  ["ListeningReviewSession", "creatorUserId", "User"],
  ["ListeningReviewSession", "finalizedByUserId", "User"],
  ["ListeningReviewSession", "voidedByUserId", "User"],
  ["ListeningReviewIdempotency", "actorUserId", "User"],
  ["ListeningReviewIdempotency", "sessionId", "ListeningReviewSession"],
] as const;

const compoundUniques = [
  ["ListeningQuestionReview", ["sessionId", "questionId", "revision"]],
  ["ListeningDeliveryCheck", ["sessionId", "cellKey", "revision"]],
  ["ListeningReviewAssignment", ["sessionId", "role"]],
  ["ListeningReviewAssignment", ["sessionId", "reviewerUserId"]],
  ["ListeningReviewAssignment", ["sessionId", "reviewerCode"]],
  ["ListeningReviewIdempotency", ["actorUserId", "idempotencyKey"]],
] as const;

const expectedSqlChecks = [
  "ListeningReviewSession_packHash_check",
  "ListeningReviewSession_gitCommitSha_check",
  "ListeningReviewSession_version_check",
  "ListeningQuestionReview_revision_check",
  "ListeningQuestionReview_questionHash_check",
  "ListeningQuestionReview_verifiedEvidenceCount_check",
  "ListeningDeliveryCheck_revision_check",
  "ListeningDeliveryCheck_verifiedEvidenceCount_check",
  "ListeningEvidenceUpload_intendedTarget_check",
  "ListeningEvidenceUpload_maxBytes_check",
  "ListeningEvidenceUpload_verifiedByteLength_check",
  "ListeningEvidenceUpload_verifiedSha256_check",
  "ListeningEvidenceRef_reviewTarget_check",
  "ListeningEvidenceRef_byteLength_check",
  "ListeningEvidenceRef_sha256_check",
  "ListeningReviewIdempotency_action_check",
  "ListeningReviewIdempotency_idempotencyKey_check",
  "ListeningReviewIdempotency_requestDigest_check",
  "ListeningReviewIdempotency_resultJson_check",
  "ListeningReviewIdempotency_status_check",
  "ListeningReviewIdempotency_completion_check",
] as const;

function block(kind: "enum" | "model", name: string, source = schema): string {
  const match = new RegExp(`${kind}\\s+${name}\\s+\\{([\\s\\S]*?)\\n\\}`, "m").exec(source);
  return match?.[1] ?? "";
}

function schemaEnumValues(name: string, source = schema): string[] {
  return block("enum", name, source)
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((value) => value && !value.startsWith("//"));
}

function schemaModelNames(source: string): string[] {
  return [...source.matchAll(/^model\s+(\w+)\s+\{/gm)].map((match) => match[1]);
}

function schemaEnumNames(source: string): string[] {
  return [...source.matchAll(/^enum\s+(\w+)\s+\{/gm)].map((match) => match[1]);
}

function expectPrismaLine(modelName: string, expression: RegExp): void {
  expect(block("model", modelName)).toMatch(expression);
}

function expectSql(pattern: RegExp): void {
  expect(migrationSql).toMatch(pattern);
}

function sqlFunction(name: string): string {
  return new RegExp(`CREATE FUNCTION "${name}"\\([\\s\\S]*?\\n\\$\\$ LANGUAGE plpgsql;`).exec(migrationSql)?.[0] ?? "";
}

function quotedColumns(columns: readonly string[]): string {
  return columns.map((column) => `"${column}"`).join(", ");
}

describe("Listening review persistence static schema", () => {
  it("keeps every pre-existing Prisma model and enum value while adding only additive workflow objects", () => {
    const baseSchema = execFileSync("git", ["show", `${BASE_HEAD}:prisma/schema.prisma`], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const currentModels = new Set(schemaModelNames(schema));
    const currentEnums = new Set(schemaEnumNames(schema));

    for (const modelName of schemaModelNames(baseSchema)) expect(currentModels.has(modelName)).toBe(true);
    for (const enumName of schemaEnumNames(baseSchema)) {
      expect(currentEnums.has(enumName)).toBe(true);
      expect(schemaEnumValues(enumName)).toEqual(expect.arrayContaining(schemaEnumValues(enumName, baseSchema)));
    }
  });

  it("declares the exact Prisma enums and creates matching PostgreSQL enum types", () => {
    expect(migrationExists).toBe(true);

    for (const [enumName, values] of Object.entries(enums)) {
      expect(schemaEnumValues(enumName)).toEqual(values);
      if (enumName === "ListeningEvidenceUploadStatus") {
        expectSql(/CREATE TYPE "ListeningEvidenceUploadStatus" AS ENUM \('PENDING', 'VERIFIED', 'REJECTED', 'ORPHANED'\);/);
      } else {
        expectSql(new RegExp(`CREATE TYPE "${enumName}" AS ENUM \\(${values.map((value) => `'${value}'`).join(", ")}\\);`));
      }
    }
  });

  it("adds READY_FOR_VERIFICATION and callback metadata through one additive migration", () => {
    expect(readyMigrationExists).toBe(true);
    expect(readyMigrationSql).toMatch(/ALTER TYPE "ListeningEvidenceUploadStatus" ADD VALUE 'READY_FOR_VERIFICATION' AFTER 'PENDING';/);
    expectPrismaLine("ListeningEvidenceUpload", /\breadyDeclaredMimeType\s+String\?\s+@db\.VarChar\(120\)/);
    expectPrismaLine("ListeningEvidenceUpload", /\breadyDeclaredByteLength\s+Int\?/);
    expectPrismaLine("ListeningEvidenceUpload", /\breadyAt\s+DateTime\?/);
    expect(readyMigrationSql).toMatch(/ADD COLUMN "readyDeclaredMimeType" VARCHAR\(120\)/);
    expect(readyMigrationSql).toMatch(/ADD COLUMN "readyDeclaredByteLength" INTEGER/);
    expect(readyMigrationSql).toMatch(/ADD COLUMN "readyAt" TIMESTAMP\(3\)/);
    expect(readyMigrationSql).toMatch(/CONSTRAINT "ListeningEvidenceUpload_readyMetadata_check"[\s\S]*?CHECK \(/);
    expect(readyMigrationSql).toMatch(/"status"::text = 'PENDING'[\s\S]*?"readyDeclaredMimeType" IS NULL[\s\S]*?"readyDeclaredByteLength" IS NULL[\s\S]*?"readyAt" IS NULL/);
    expect(readyMigrationSql).toMatch(/"status"::text IN \('READY_FOR_VERIFICATION', 'VERIFIED'\)[\s\S]*?"readyDeclaredMimeType" IS NOT NULL[\s\S]*?"readyDeclaredByteLength" > 0[\s\S]*?"readyAt" IS NOT NULL/);
  });

  it("declares every normalized workflow model and table", () => {
    expect(migrationExists).toBe(true);

    for (const modelName of workflowModels) {
      expect(block("model", modelName)).not.toBe("");
      expectSql(new RegExp(`CREATE TABLE "${modelName}" \\(`));
    }
  });

  it("stores searchable scalar snapshots, fixed checklist JSON, and bounded idempotency state", () => {
    expectPrismaLine("ListeningReviewSession", /\bpackHash\s+String\s+@db\.Char\(64\)/);
    expectPrismaLine("ListeningReviewSession", /\bgitCommitSha\s+String\s+@db\.Char\(40\)/);
    expectPrismaLine("ListeningReviewSession", /\bsnapshotJson\s+Json\b/);
    expectPrismaLine("ListeningQuestionReview", /\bchecklistJson\s+Json\b/);
    expectPrismaLine("ListeningDeliveryCheck", /\bchecklistJson\s+Json\b/);
    expectPrismaLine("ListeningReviewIdempotency", /\baction\s+String\s+@db\.VarChar\(80\)/);
    expectPrismaLine("ListeningReviewIdempotency", /\bidempotencyKey\s+String\s+@db\.VarChar\(160\)/);
    expectPrismaLine("ListeningReviewIdempotency", /\brequestDigest\s+String\s+@db\.Char\(64\)/);
    expectPrismaLine("ListeningReviewIdempotency", /\bresultJson\s+Json\?/);

    expectSql(/"packHash" CHAR\(64\) NOT NULL/);
    expectSql(/"gitCommitSha" CHAR\(40\) NOT NULL/);
    expectSql(/"snapshotJson" JSONB NOT NULL/);
    expectSql(/"checklistJson" JSONB NOT NULL/);
    expectSql(/"requestDigest" CHAR\(64\) NOT NULL/);
  });

  it("adds explicit named User relations for every Listening review actor role", () => {
    const user = block("model", "User");
    expect(user).toMatch(/\blisteningReviewSessionsCreated\s+ListeningReviewSession\[\]\s+@relation\("ListeningReviewSessionCreator"\)/);
    expect(user).toMatch(/\blisteningReviewAssignmentsAssigned\s+ListeningReviewAssignment\[\]\s+@relation\("ListeningReviewAssignmentAssigner"\)/);
    expect(user).toMatch(/\blisteningReviewAssignmentsReviewing\s+ListeningReviewAssignment\[\]\s+@relation\("ListeningReviewAssignmentReviewer"\)/);
    expect(user).toMatch(/\blisteningQuestionReviews\s+ListeningQuestionReview\[\]\s+@relation\("ListeningQuestionReviewReviewer"\)/);
    expect(user).toMatch(/\blisteningDeliveryChecks\s+ListeningDeliveryCheck\[\]\s+@relation\("ListeningDeliveryCheckReviewer"\)/);
    expect(user).toMatch(/\blisteningEvidenceUploads\s+ListeningEvidenceUpload\[\]\s+@relation\("ListeningEvidenceUploadUploader"\)/);
    expect(user).toMatch(/\blisteningEvidenceRefs\s+ListeningEvidenceRef\[\]\s+@relation\("ListeningEvidenceRefUploader"\)/);
    expect(user).toMatch(/\blisteningReviewSessionsFinalized\s+ListeningReviewSession\[\]\s+@relation\("ListeningReviewSessionFinalizer"\)/);
    expect(user).toMatch(/\blisteningReviewSessionsVoided\s+ListeningReviewSession\[\]\s+@relation\("ListeningReviewSessionVoider"\)/);
    expect(user).toMatch(/\blisteningReviewIdempotencyRecords\s+ListeningReviewIdempotency\[\]\s+@relation\("ListeningReviewIdempotencyActor"\)/);
  });

  it("uses explicit RESTRICT foreign-key actions in Prisma and SQL for every workflow parent link", () => {
    expect(migrationSql).not.toContain("ON DELETE CASCADE");

    for (const [modelName, fieldName, targetName] of foreignKeys) {
      expectPrismaLine(
        modelName,
        new RegExp(`\\b\\w+\\s+${targetName}\\??\\s+@relation\\([^\\n]*fields: \\[${fieldName}\\][^\\n]*references: \\[id\\][^\\n]*onDelete: Restrict[^\\n]*onUpdate: Cascade[^\\n]*\\)`),
      );
      expectSql(
        new RegExp(
          `CONSTRAINT "${modelName}_${fieldName}_fkey"[\\s\\S]*?FOREIGN KEY \\("${fieldName}"\\)[\\s\\S]*?REFERENCES "${targetName}"\\("id"\\)[\\s\\S]*?ON DELETE RESTRICT[\\s\\S]*?ON UPDATE CASCADE`,
        ),
      );
    }
  });

  it("declares compound unique keys that enforce reviewer separation, revisions, and actor-global idempotency", () => {
    for (const [modelName, columns] of compoundUniques) {
      expectPrismaLine(modelName, new RegExp(`@@unique\\(\\[${columns.join(", ")}\\]`));
      expectSql(new RegExp(`CREATE UNIQUE INDEX "${modelName}_${columns.join("_")}_key"\\s+ON "${modelName}"\\(${quotedColumns(columns)}\\);`));
    }
  });

  it("indexes the scalar lookup fields used by repository reads", () => {
    const expectedIndexes = [
      ["ListeningReviewSession", ["packHash"]],
      ["ListeningReviewSession", ["gitCommitSha"]],
      ["ListeningReviewSession", ["state", "updatedAt"]],
      ["ListeningReviewAssignment", ["reviewerUserId"]],
      ["ListeningQuestionReview", ["sessionId", "result"]],
      ["ListeningDeliveryCheck", ["sessionId", "result"]],
      ["ListeningEvidenceUpload", ["sessionId", "status"]],
      ["ListeningEvidenceUpload", ["expiresAt"]],
      ["ListeningEvidenceRef", ["sessionId"]],
      ["ListeningReviewIdempotency", ["actorUserId", "createdAt"]],
      ["ListeningReviewIdempotency", ["sessionId"]],
    ] as const;

    for (const [modelName, columns] of expectedIndexes) {
      expectPrismaLine(modelName, new RegExp(`@@index\\(\\[${columns.join(", ")}\\]`));
      expectSql(new RegExp(`CREATE INDEX "${modelName}_${columns.join("_")}_idx"\\s+ON "${modelName}"\\(${quotedColumns(columns)}\\);`));
    }
  });

  it("aligns Prisma timestamps with SQL defaults and update-time triggers", () => {
    for (const modelName of workflowModels) {
      expectPrismaLine(modelName, /\bcreatedAt\s+DateTime\s+@default\(now\(\)\)/);
      expectPrismaLine(modelName, /\bupdatedAt\s+DateTime\s+@default\(now\(\)\)\s+@updatedAt/);
      expectSql(new RegExp(`CREATE TABLE "${modelName}"[\\s\\S]*?"createdAt" TIMESTAMP\\(3\\) NOT NULL DEFAULT CURRENT_TIMESTAMP`));
      expectSql(new RegExp(`CREATE TABLE "${modelName}"[\\s\\S]*?"updatedAt" TIMESTAMP\\(3\\) NOT NULL DEFAULT CURRENT_TIMESTAMP`));
      expectSql(new RegExp(`CREATE TRIGGER "${modelName}_set_updatedAt"[\\s\\S]*?BEFORE UPDATE ON "${modelName}"[\\s\\S]*?EXECUTE FUNCTION "set_listening_review_updatedAt"\\(\\);`));
    }
  });

  it("adds SQL constraints for revisions, hashes, sizes, evidence targets, and idempotency bounds", () => {
    for (const constraintName of expectedSqlChecks) {
      expectSql(new RegExp(`CONSTRAINT "${constraintName}"[\\s\\S]*?CHECK \\(`));
    }
  });

  it("makes submitted decision and evidence rows immutable and blocks terminal session rollback", () => {
    for (const tableName of immutableTables) {
      expectSql(new RegExp(`CREATE TRIGGER "${tableName}_reject_update"[\\s\\S]*?BEFORE UPDATE ON "${tableName}"[\\s\\S]*?EXECUTE FUNCTION "reject_listening_review_immutable_update"\\(\\);`));
      expectSql(new RegExp(`CREATE TRIGGER "${tableName}_reject_delete"[\\s\\S]*?BEFORE DELETE ON "${tableName}"[\\s\\S]*?EXECUTE FUNCTION "reject_listening_review_immutable_delete"\\(\\);`));
    }
    expectSql(/CREATE TRIGGER "ListeningReviewSession_reject_terminal_state_rollback"[\s\S]*?BEFORE UPDATE ON "ListeningReviewSession"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_terminal_state_rollback"\(\);/);
    expectSql(/CREATE TRIGGER "ListeningReviewSession_reject_snapshot_change"[\s\S]*?BEFORE UPDATE ON "ListeningReviewSession"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_session_snapshot_change"\(\);/);
    expectSql(/CREATE TRIGGER "ListeningReviewIdempotency_reject_completed_result_change"[\s\S]*?BEFORE UPDATE ON "ListeningReviewIdempotency"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_completed_idempotency_change"\(\);/);
  });

  it("protects completed idempotency rows from deletion", () => {
    expectSql(/CREATE FUNCTION "reject_listening_review_completed_idempotency_delete"\(\)[\s\S]*?completed Listening review idempotency results cannot be deleted/);
    expectSql(/CREATE TRIGGER "ListeningReviewIdempotency_reject_completed_delete"[\s\S]*?BEFORE DELETE ON "ListeningReviewIdempotency"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_completed_idempotency_delete"\(\);/);
  });

  it("enforces evidence ref provenance across session, upload, and submitted revision targets", () => {
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence refs require a verified upload/);
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence ref session must match upload session/);
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence ref session must match question review session/);
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence upload target must match question review/);
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence ref session must match delivery check session/);
    expectSql(/CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\)[\s\S]*?Listening review evidence upload target must match delivery check/);
    expectSql(/CREATE TRIGGER "ListeningEvidenceRef_enforce_provenance"[\s\S]*?BEFORE INSERT ON "ListeningEvidenceRef"[\s\S]*?EXECUTE FUNCTION "enforce_listening_review_evidence_ref_provenance"\(\);/);
  });

  it("serializes evidence ref inserts and upload provenance updates on the upload row", () => {
    const provenanceFunction = sqlFunction("enforce_listening_review_evidence_ref_provenance");
    expect(provenanceFunction).toMatch(/FROM "ListeningEvidenceUpload"\s+WHERE "id" = NEW\."uploadId"\s+FOR UPDATE;/);
    expect(provenanceFunction.indexOf('FROM "ListeningEvidenceUpload"')).toBeGreaterThanOrEqual(0);
    expect(provenanceFunction.indexOf('FROM "ListeningEvidenceUpload"')).toBeLessThan(provenanceFunction.indexOf('FROM "ListeningQuestionReview"'));
    expect(provenanceFunction.indexOf('FROM "ListeningEvidenceUpload"')).toBeLessThan(provenanceFunction.indexOf('FROM "ListeningDeliveryCheck"'));
    expectSql(/CREATE TRIGGER "ListeningEvidenceUpload_reject_referenced_provenance_change"[\s\S]*?BEFORE UPDATE ON "ListeningEvidenceUpload"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_referenced_upload_provenance_change"\(\);/);
  });

  it("freezes referenced upload provenance after evidence ref creation", () => {
    expectSql(/CREATE FUNCTION "reject_listening_review_referenced_upload_provenance_change"\(\)[\s\S]*?referenced Listening review evidence uploads cannot change provenance/);
    expectSql(/CREATE TRIGGER "ListeningEvidenceUpload_reject_referenced_provenance_change"[\s\S]*?BEFORE UPDATE ON "ListeningEvidenceUpload"[\s\S]*?EXECUTE FUNCTION "reject_listening_review_referenced_upload_provenance_change"\(\);/);
  });

  it("classifies idempotency replay or conflict without returning stored payloads", () => {
    const classifyFunction = sqlFunction("classify_listening_review_idempotency");
    expect(classifyFunction).toContain("RETURNS TEXT");
    expect(classifyFunction).toContain("IDEMPOTENCY_REPLAY");
    expect(classifyFunction).toContain("IDEMPOTENCY_CONFLICT");
    expect(classifyFunction).toMatch(/stored_session_id IS NOT DISTINCT FROM lookup_session_id/);
    expect(classifyFunction).not.toContain('"resultJson"');
  });

  it("keeps opt-in PostgreSQL coverage on executable database behavior", () => {
    for (const scenarioName of [
      "reserves and completes one actor-global idempotency row",
      "rejects completed idempotency result update and delete",
      "rejects idempotency re-use for changed session or digest",
      "classifies idempotency replay and conflicts without exposing stored payloads",
      "rejects oversized completed idempotency results",
      "rejects evidence refs for unverified uploads and mismatched provenance",
      "rejects referenced upload provenance changes",
      "serializes evidence ref insert against concurrent upload provenance update",
      "enforces callback-ready metadata before verification",
    ]) {
      expect(postgresTestSource).toContain(scenarioName);
    }
    expect(postgresTestSource).not.toMatch(/SELECT\s+CASE/);
  });

  it("keeps opt-in PostgreSQL scalar assertions executable", () => {
    expect(postgresTestSource).toMatch(/execFileSync\("psql", \[databaseUrl, "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"\]/);
  });
});
