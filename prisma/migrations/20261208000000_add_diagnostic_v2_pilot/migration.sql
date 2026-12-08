-- Diagnostic V2 pilot is stored independently of legacy attempts and profiles.
CREATE TYPE "CefrLevel" AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE "DiagnosticV2Skill" AS ENUM ('LISTENING', 'SPEAKING', 'READING', 'WRITING');
CREATE TYPE "DiagnosticV2Status" AS ENUM ('IN_PROGRESS', 'SKIPPED', 'RECORD_AGAIN', 'PENDING', 'INSUFFICIENT', 'ESTIMATE');
CREATE TYPE "DiagnosticV2ReviewerSlot" AS ENUM ('FIRST', 'SECOND', 'ADJUDICATOR');

CREATE TABLE "DiagnosticV2ProblemLevel" (
  "problemId" TEXT PRIMARY KEY REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "level" "CefrLevel" NOT NULL
);
CREATE INDEX "DiagnosticV2ProblemLevel_level_idx" ON "DiagnosticV2ProblemLevel"("level");

CREATE TABLE "DiagnosticV2Attempt" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "skill" "DiagnosticV2Skill" NOT NULL,
  "status" "DiagnosticV2Status" NOT NULL DEFAULT 'IN_PROGRESS',
  "formVersion" TEXT NOT NULL,
  "form" JSONB NOT NULL,
  "progress" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "round" INTEGER NOT NULL DEFAULT 0,
  "lastMutation" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "DiagnosticV2Attempt_userId_skill_key" ON "DiagnosticV2Attempt"("userId", "skill");
CREATE INDEX "DiagnosticV2Attempt_status_updatedAt_idx" ON "DiagnosticV2Attempt"("status", "updatedAt");

CREATE TABLE "DiagnosticV2Recording" (
  "attemptId" TEXT NOT NULL REFERENCES "DiagnosticV2Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "taskId" TEXT NOT NULL,
  "uploadId" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "audio" BYTEA NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("attemptId", "taskId")
);
CREATE INDEX "DiagnosticV2Recording_expiresAt_idx" ON "DiagnosticV2Recording"("expiresAt");

CREATE TABLE "DiagnosticV2Review" (
  "attemptId" TEXT NOT NULL REFERENCES "DiagnosticV2Attempt"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "round" INTEGER NOT NULL,
  "slot" "DiagnosticV2ReviewerSlot" NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "mutationId" TEXT NOT NULL,
  "ratings" JSONB NOT NULL,
  "outcome" JSONB NOT NULL,
  "rationale" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("attemptId", "round", "slot"),
  CONSTRAINT "DiagnosticV2Review_one_vote_per_identity" UNIQUE ("attemptId", "round", "reviewerId")
);
