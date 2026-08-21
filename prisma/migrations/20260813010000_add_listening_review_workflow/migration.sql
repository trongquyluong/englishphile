-- CreateEnum
CREATE TYPE "ListeningReviewSessionState" AS ENUM ('DRAFT', 'IN_REVIEW', 'READY_FOR_SIGN_OFF', 'FINALIZED', 'VOID');

-- CreateEnum
CREATE TYPE "ListeningReviewRole" AS ENUM ('CONTENT_REVIEWER', 'DELIVERY_REVIEWER');

-- CreateEnum
CREATE TYPE "ListeningReviewResult" AS ENUM ('PASS', 'NEEDS_CHANGES', 'BLOCKED');

-- CreateEnum
CREATE TYPE "ListeningDeliveryEnvironment" AS ENUM ('PHYSICAL', 'CLOUD_DEVICE', 'EMULATED');

-- CreateEnum
CREATE TYPE "ListeningEvidenceKind" AS ENUM ('SCREENSHOT', 'TEXT_LOG', 'STRUCTURED_LOG', 'SCREEN_RECORDING');

-- CreateEnum
CREATE TYPE "ListeningEvidenceRetentionStatus" AS ENUM ('ACTIVE', 'PURGED');

-- CreateEnum
CREATE TYPE "ListeningEvidenceUploadStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'ORPHANED');

-- Shared updatedAt trigger for mutable Listening review workflow tables.
CREATE FUNCTION "set_listening_review_updatedAt"()
RETURNS TRIGGER AS $$
BEGIN
    NEW."updatedAt" = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Submitted review decisions and verified evidence refs are append-only.
CREATE FUNCTION "reject_listening_review_immutable_update"()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'immutable Listening review rows cannot be updated';
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_immutable_delete"()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'immutable Listening review rows cannot be deleted';
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_terminal_state_rollback"()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD."state" IN ('FINALIZED', 'VOID') AND NEW."state" IS DISTINCT FROM OLD."state" THEN
        RAISE EXCEPTION 'terminal Listening review sessions cannot change state';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_session_snapshot_change"()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW."packId" IS DISTINCT FROM OLD."packId"
        OR NEW."packHash" IS DISTINCT FROM OLD."packHash"
        OR NEW."gitCommitSha" IS DISTINCT FROM OLD."gitCommitSha"
        OR NEW."snapshotJson" IS DISTINCT FROM OLD."snapshotJson" THEN
        RAISE EXCEPTION 'Listening review session snapshots cannot be changed';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "enforce_listening_review_evidence_ref_provenance"()
RETURNS TRIGGER AS $$
DECLARE
    upload_status "ListeningEvidenceUploadStatus";
    upload_session_id TEXT;
    upload_target_question_id TEXT;
    upload_target_cell_key TEXT;
    question_review_session_id TEXT;
    question_review_question_id TEXT;
    delivery_check_session_id TEXT;
    delivery_check_cell_key TEXT;
BEGIN
    SELECT "status", "sessionId", "targetQuestionId", "targetCellKey"
    INTO upload_status, upload_session_id, upload_target_question_id, upload_target_cell_key
    FROM "ListeningEvidenceUpload"
    WHERE "id" = NEW."uploadId"
    FOR UPDATE;

    IF upload_status IS DISTINCT FROM 'VERIFIED' THEN
        RAISE EXCEPTION 'Listening review evidence refs require a verified upload';
    END IF;

    IF upload_session_id IS DISTINCT FROM NEW."sessionId" THEN
        RAISE EXCEPTION 'Listening review evidence ref session must match upload session';
    END IF;

    IF NEW."questionReviewId" IS NOT NULL THEN
        SELECT "sessionId", "questionId"
        INTO question_review_session_id, question_review_question_id
        FROM "ListeningQuestionReview"
        WHERE "id" = NEW."questionReviewId";

        IF question_review_session_id IS DISTINCT FROM NEW."sessionId" THEN
            RAISE EXCEPTION 'Listening review evidence ref session must match question review session';
        END IF;

        IF upload_target_question_id IS DISTINCT FROM question_review_question_id
            OR upload_target_cell_key IS NOT NULL THEN
            RAISE EXCEPTION 'Listening review evidence upload target must match question review';
        END IF;
    END IF;

    IF NEW."deliveryCheckId" IS NOT NULL THEN
        SELECT "sessionId", "cellKey"
        INTO delivery_check_session_id, delivery_check_cell_key
        FROM "ListeningDeliveryCheck"
        WHERE "id" = NEW."deliveryCheckId";

        IF delivery_check_session_id IS DISTINCT FROM NEW."sessionId" THEN
            RAISE EXCEPTION 'Listening review evidence ref session must match delivery check session';
        END IF;

        IF upload_target_cell_key IS DISTINCT FROM delivery_check_cell_key
            OR upload_target_question_id IS NOT NULL THEN
            RAISE EXCEPTION 'Listening review evidence upload target must match delivery check';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_referenced_upload_provenance_change"()
RETURNS TRIGGER AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM "ListeningEvidenceRef"
        WHERE "uploadId" = OLD."id"
    ) AND (
        NEW."sessionId" IS DISTINCT FROM OLD."sessionId"
        OR NEW."targetQuestionId" IS DISTINCT FROM OLD."targetQuestionId"
        OR NEW."targetCellKey" IS DISTINCT FROM OLD."targetCellKey"
        OR NEW."status" IS DISTINCT FROM OLD."status"
    ) THEN
        RAISE EXCEPTION 'referenced Listening review evidence uploads cannot change provenance';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_completed_idempotency_change"()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD."status" = 'COMPLETED' AND (
        NEW."actorUserId" IS DISTINCT FROM OLD."actorUserId"
        OR NEW."action" IS DISTINCT FROM OLD."action"
        OR NEW."sessionId" IS DISTINCT FROM OLD."sessionId"
        OR NEW."idempotencyKey" IS DISTINCT FROM OLD."idempotencyKey"
        OR NEW."requestDigest" IS DISTINCT FROM OLD."requestDigest"
        OR NEW."status" IS DISTINCT FROM OLD."status"
        OR NEW."resultJson" IS DISTINCT FROM OLD."resultJson"
        OR NEW."completedAt" IS DISTINCT FROM OLD."completedAt"
    ) THEN
        RAISE EXCEPTION 'completed Listening review idempotency results cannot be changed';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "reject_listening_review_completed_idempotency_delete"()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD."status" = 'COMPLETED' THEN
        RAISE EXCEPTION 'completed Listening review idempotency results cannot be deleted';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE FUNCTION "classify_listening_review_idempotency"(
    lookup_actor_user_id TEXT,
    lookup_idempotency_key TEXT,
    lookup_action TEXT,
    lookup_session_id TEXT,
    lookup_request_digest TEXT
)
RETURNS TEXT AS $$
DECLARE
    stored_action TEXT;
    stored_session_id TEXT;
    stored_request_digest TEXT;
    stored_status TEXT;
BEGIN
    SELECT "action", "sessionId", "requestDigest", "status"
    INTO stored_action, stored_session_id, stored_request_digest, stored_status
    FROM "ListeningReviewIdempotency"
    WHERE "actorUserId" = lookup_actor_user_id
        AND "idempotencyKey" = lookup_idempotency_key;

    IF NOT FOUND THEN
        RETURN 'IDEMPOTENCY_MISS';
    END IF;

    IF stored_status = 'COMPLETED'
        AND stored_action = lookup_action
        AND stored_session_id IS NOT DISTINCT FROM lookup_session_id
        AND stored_request_digest = lookup_request_digest THEN
        RETURN 'IDEMPOTENCY_REPLAY';
    END IF;

    RETURN 'IDEMPOTENCY_CONFLICT';
END;
$$ LANGUAGE plpgsql;

-- CreateTable
CREATE TABLE "ListeningReviewSession" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "state" "ListeningReviewSessionState" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "packId" VARCHAR(120) NOT NULL,
    "packHash" CHAR(64) NOT NULL,
    "gitCommitSha" CHAR(40) NOT NULL,
    "snapshotJson" JSONB NOT NULL,
    "creatorUserId" TEXT NOT NULL,
    "finalizedAt" TIMESTAMP(3),
    "finalizedByUserId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidedByUserId" TEXT,
    "voidReason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningReviewSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningReviewSession_version_check" CHECK ("version" >= 0),
    CONSTRAINT "ListeningReviewSession_packHash_check" CHECK ("packHash" ~ '^[A-Fa-f0-9]{64}$'),
    CONSTRAINT "ListeningReviewSession_gitCommitSha_check" CHECK ("gitCommitSha" ~ '^[A-Fa-f0-9]{40}$'),
    CONSTRAINT "ListeningReviewSession_creatorUserId_fkey"
        FOREIGN KEY ("creatorUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningReviewSession_finalizedByUserId_fkey"
        FOREIGN KEY ("finalizedByUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningReviewSession_voidedByUserId_fkey"
        FOREIGN KEY ("voidedByUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningReviewAssignment" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "sessionId" TEXT NOT NULL,
    "role" "ListeningReviewRole" NOT NULL,
    "reviewerUserId" TEXT NOT NULL,
    "reviewerCode" VARCHAR(80) NOT NULL,
    "assignedByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningReviewAssignment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningReviewAssignment_reviewerCode_check" CHECK (length(trim("reviewerCode")) > 0),
    CONSTRAINT "ListeningReviewAssignment_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningReviewAssignment_reviewerUserId_fkey"
        FOREIGN KEY ("reviewerUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningReviewAssignment_assignedByUserId_fkey"
        FOREIGN KEY ("assignedByUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningQuestionReview" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "sessionId" TEXT NOT NULL,
    "questionId" VARCHAR(160) NOT NULL,
    "questionHash" CHAR(64) NOT NULL,
    "revision" INTEGER NOT NULL,
    "role" "ListeningReviewRole" NOT NULL DEFAULT 'CONTENT_REVIEWER',
    "reviewerUserId" TEXT NOT NULL,
    "reviewerCode" VARCHAR(80) NOT NULL,
    "reviewerDisplayName" VARCHAR(160) NOT NULL,
    "result" "ListeningReviewResult" NOT NULL,
    "checklistJson" JSONB NOT NULL,
    "note" VARCHAR(2000),
    "verifiedEvidenceCount" INTEGER NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningQuestionReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningQuestionReview_revision_check" CHECK ("revision" >= 1),
    CONSTRAINT "ListeningQuestionReview_questionHash_check" CHECK ("questionHash" ~ '^[A-Fa-f0-9]{64}$'),
    CONSTRAINT "ListeningQuestionReview_verifiedEvidenceCount_check" CHECK ("verifiedEvidenceCount" >= 0),
    CONSTRAINT "ListeningQuestionReview_role_check" CHECK ("role" = 'CONTENT_REVIEWER'),
    CONSTRAINT "ListeningQuestionReview_reviewerCode_check" CHECK (length(trim("reviewerCode")) > 0),
    CONSTRAINT "ListeningQuestionReview_reviewerDisplayName_check" CHECK (length(trim("reviewerDisplayName")) > 0),
    CONSTRAINT "ListeningQuestionReview_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningQuestionReview_reviewerUserId_fkey"
        FOREIGN KEY ("reviewerUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningDeliveryCheck" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "sessionId" TEXT NOT NULL,
    "cellKey" VARCHAR(512) NOT NULL,
    "assetId" VARCHAR(160) NOT NULL,
    "questionType" "QuestionType" NOT NULL,
    "flow" VARCHAR(32) NOT NULL,
    "browser" VARCHAR(32) NOT NULL,
    "operatingSystem" VARCHAR(32) NOT NULL,
    "deviceClass" VARCHAR(32) NOT NULL,
    "environment" "ListeningDeliveryEnvironment" NOT NULL,
    "assistiveTechnology" VARCHAR(32) NOT NULL,
    "stale" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL,
    "role" "ListeningReviewRole" NOT NULL DEFAULT 'DELIVERY_REVIEWER',
    "reviewerUserId" TEXT NOT NULL,
    "reviewerCode" VARCHAR(80) NOT NULL,
    "reviewerDisplayName" VARCHAR(160) NOT NULL,
    "result" "ListeningReviewResult" NOT NULL,
    "checklistJson" JSONB NOT NULL,
    "note" VARCHAR(2000),
    "verifiedEvidenceCount" INTEGER NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningDeliveryCheck_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningDeliveryCheck_revision_check" CHECK ("revision" >= 1),
    CONSTRAINT "ListeningDeliveryCheck_verifiedEvidenceCount_check" CHECK ("verifiedEvidenceCount" >= 0),
    CONSTRAINT "ListeningDeliveryCheck_role_check" CHECK ("role" = 'DELIVERY_REVIEWER'),
    CONSTRAINT "ListeningDeliveryCheck_questionType_check" CHECK ("questionType" IN ('LISTENING_MCQ', 'LISTENING_SHORT_ANSWER')),
    CONSTRAINT "ListeningDeliveryCheck_flow_check" CHECK ("flow" IN ('PRACTICE', 'DIAGNOSTIC', 'CONTEST')),
    CONSTRAINT "ListeningDeliveryCheck_browser_check" CHECK ("browser" IN ('CHROME', 'EDGE', 'FIREFOX', 'SAFARI')),
    CONSTRAINT "ListeningDeliveryCheck_operatingSystem_check" CHECK ("operatingSystem" IN ('WINDOWS', 'MACOS', 'ANDROID', 'IOS')),
    CONSTRAINT "ListeningDeliveryCheck_deviceClass_check" CHECK ("deviceClass" IN ('DESKTOP', 'PHONE', 'TABLET')),
    CONSTRAINT "ListeningDeliveryCheck_assistiveTechnology_check" CHECK ("assistiveTechnology" IN ('NONE', 'NVDA', 'VOICEOVER', 'TALKBACK')),
    CONSTRAINT "ListeningDeliveryCheck_reviewerCode_check" CHECK (length(trim("reviewerCode")) > 0),
    CONSTRAINT "ListeningDeliveryCheck_reviewerDisplayName_check" CHECK (length(trim("reviewerDisplayName")) > 0),
    CONSTRAINT "ListeningDeliveryCheck_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningDeliveryCheck_reviewerUserId_fkey"
        FOREIGN KEY ("reviewerUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningEvidenceUpload" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "sessionId" TEXT NOT NULL,
    "targetQuestionId" VARCHAR(160),
    "targetCellKey" VARCHAR(512),
    "objectPathname" VARCHAR(512) NOT NULL,
    "expectedKind" "ListeningEvidenceKind" NOT NULL,
    "expectedMimeType" VARCHAR(120) NOT NULL,
    "maxBytes" INTEGER NOT NULL,
    "uploaderUserId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" "ListeningEvidenceUploadStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedKind" "ListeningEvidenceKind",
    "verifiedMimeType" VARCHAR(120),
    "verifiedByteLength" INTEGER,
    "verifiedSha256" CHAR(64),
    "verifiedAt" TIMESTAMP(3),
    "retentionStatus" "ListeningEvidenceRetentionStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningEvidenceUpload_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningEvidenceUpload_intendedTarget_check" CHECK (
        (("targetQuestionId" IS NOT NULL AND "targetCellKey" IS NULL)
        OR ("targetQuestionId" IS NULL AND "targetCellKey" IS NOT NULL))
    ),
    CONSTRAINT "ListeningEvidenceUpload_maxBytes_check" CHECK ("maxBytes" >= 0),
    CONSTRAINT "ListeningEvidenceUpload_verifiedByteLength_check" CHECK ("verifiedByteLength" IS NULL OR "verifiedByteLength" >= 0),
    CONSTRAINT "ListeningEvidenceUpload_verifiedSha256_check" CHECK ("verifiedSha256" IS NULL OR "verifiedSha256" ~ '^[A-Fa-f0-9]{64}$'),
    CONSTRAINT "ListeningEvidenceUpload_expectedMimeType_check" CHECK (length(trim("expectedMimeType")) > 0),
    CONSTRAINT "ListeningEvidenceUpload_objectPathname_check" CHECK (length(trim("objectPathname")) > 0),
    CONSTRAINT "ListeningEvidenceUpload_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningEvidenceUpload_uploaderUserId_fkey"
        FOREIGN KEY ("uploaderUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningEvidenceRef" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "sessionId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "questionReviewId" TEXT,
    "deliveryCheckId" TEXT,
    "kind" "ListeningEvidenceKind" NOT NULL,
    "objectPathname" VARCHAR(512) NOT NULL,
    "mimeType" VARCHAR(120) NOT NULL,
    "byteLength" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "retentionStatus" "ListeningEvidenceRetentionStatus" NOT NULL DEFAULT 'ACTIVE',
    "uploaderUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningEvidenceRef_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningEvidenceRef_reviewTarget_check" CHECK (
        (("questionReviewId" IS NOT NULL AND "deliveryCheckId" IS NULL)
        OR ("questionReviewId" IS NULL AND "deliveryCheckId" IS NOT NULL))
    ),
    CONSTRAINT "ListeningEvidenceRef_byteLength_check" CHECK ("byteLength" >= 0),
    CONSTRAINT "ListeningEvidenceRef_sha256_check" CHECK ("sha256" ~ '^[A-Fa-f0-9]{64}$'),
    CONSTRAINT "ListeningEvidenceRef_mimeType_check" CHECK (length(trim("mimeType")) > 0),
    CONSTRAINT "ListeningEvidenceRef_objectPathname_check" CHECK (length(trim("objectPathname")) > 0),
    CONSTRAINT "ListeningEvidenceRef_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningEvidenceRef_uploadId_fkey"
        FOREIGN KEY ("uploadId")
        REFERENCES "ListeningEvidenceUpload"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningEvidenceRef_questionReviewId_fkey"
        FOREIGN KEY ("questionReviewId")
        REFERENCES "ListeningQuestionReview"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningEvidenceRef_deliveryCheckId_fkey"
        FOREIGN KEY ("deliveryCheckId")
        REFERENCES "ListeningDeliveryCheck"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningEvidenceRef_uploaderUserId_fkey"
        FOREIGN KEY ("uploaderUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ListeningReviewIdempotency" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    "actorUserId" TEXT NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "sessionId" TEXT,
    "idempotencyKey" VARCHAR(160) NOT NULL,
    "requestDigest" CHAR(64) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'RESERVED',
    "resultJson" JSONB,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListeningReviewIdempotency_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ListeningReviewIdempotency_action_check" CHECK (length(trim("action")) > 0),
    CONSTRAINT "ListeningReviewIdempotency_idempotencyKey_check" CHECK (length(trim("idempotencyKey")) > 0),
    CONSTRAINT "ListeningReviewIdempotency_requestDigest_check" CHECK ("requestDigest" ~ '^[A-Fa-f0-9]{64}$'),
    CONSTRAINT "ListeningReviewIdempotency_resultJson_check" CHECK ("resultJson" IS NULL OR length("resultJson"::text) <= 8192),
    CONSTRAINT "ListeningReviewIdempotency_status_check" CHECK ("status" IN ('RESERVED', 'COMPLETED')),
    CONSTRAINT "ListeningReviewIdempotency_completion_check" CHECK (
        (("status" = 'RESERVED' AND "completedAt" IS NULL AND "resultJson" IS NULL)
        OR ("status" = 'COMPLETED' AND "completedAt" IS NOT NULL AND "resultJson" IS NOT NULL))
    ),
    CONSTRAINT "ListeningReviewIdempotency_actorUserId_fkey"
        FOREIGN KEY ("actorUserId")
        REFERENCES "User"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT "ListeningReviewIdempotency_sessionId_fkey"
        FOREIGN KEY ("sessionId")
        REFERENCES "ListeningReviewSession"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ListeningReviewSession_packHash_idx" ON "ListeningReviewSession"("packHash");
CREATE INDEX "ListeningReviewSession_gitCommitSha_idx" ON "ListeningReviewSession"("gitCommitSha");
CREATE INDEX "ListeningReviewSession_state_updatedAt_idx" ON "ListeningReviewSession"("state", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningReviewAssignment_sessionId_role_key" ON "ListeningReviewAssignment"("sessionId", "role");
CREATE UNIQUE INDEX "ListeningReviewAssignment_sessionId_reviewerUserId_key" ON "ListeningReviewAssignment"("sessionId", "reviewerUserId");
CREATE UNIQUE INDEX "ListeningReviewAssignment_sessionId_reviewerCode_key" ON "ListeningReviewAssignment"("sessionId", "reviewerCode");
CREATE INDEX "ListeningReviewAssignment_reviewerUserId_idx" ON "ListeningReviewAssignment"("reviewerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningQuestionReview_sessionId_questionId_revision_key" ON "ListeningQuestionReview"("sessionId", "questionId", "revision");
CREATE INDEX "ListeningQuestionReview_sessionId_result_idx" ON "ListeningQuestionReview"("sessionId", "result");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningDeliveryCheck_sessionId_cellKey_revision_key" ON "ListeningDeliveryCheck"("sessionId", "cellKey", "revision");
CREATE INDEX "ListeningDeliveryCheck_sessionId_result_idx" ON "ListeningDeliveryCheck"("sessionId", "result");

-- CreateIndex
CREATE INDEX "ListeningEvidenceUpload_sessionId_status_idx" ON "ListeningEvidenceUpload"("sessionId", "status");
CREATE INDEX "ListeningEvidenceUpload_expiresAt_idx" ON "ListeningEvidenceUpload"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningEvidenceRef_uploadId_key" ON "ListeningEvidenceRef"("uploadId");
CREATE INDEX "ListeningEvidenceRef_sessionId_idx" ON "ListeningEvidenceRef"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "ListeningReviewIdempotency_actorUserId_idempotencyKey_key" ON "ListeningReviewIdempotency"("actorUserId", "idempotencyKey");
CREATE INDEX "ListeningReviewIdempotency_actorUserId_createdAt_idx" ON "ListeningReviewIdempotency"("actorUserId", "createdAt");
CREATE INDEX "ListeningReviewIdempotency_sessionId_idx" ON "ListeningReviewIdempotency"("sessionId");

-- CreateTrigger
CREATE TRIGGER "ListeningReviewSession_set_updatedAt"
BEFORE UPDATE ON "ListeningReviewSession"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningReviewSession_reject_terminal_state_rollback"
BEFORE UPDATE ON "ListeningReviewSession"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_terminal_state_rollback"();

CREATE TRIGGER "ListeningReviewSession_reject_snapshot_change"
BEFORE UPDATE ON "ListeningReviewSession"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_session_snapshot_change"();

CREATE TRIGGER "ListeningReviewAssignment_set_updatedAt"
BEFORE UPDATE ON "ListeningReviewAssignment"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningQuestionReview_set_updatedAt"
BEFORE UPDATE ON "ListeningQuestionReview"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningQuestionReview_reject_update"
BEFORE UPDATE ON "ListeningQuestionReview"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_update"();

CREATE TRIGGER "ListeningQuestionReview_reject_delete"
BEFORE DELETE ON "ListeningQuestionReview"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_delete"();

CREATE TRIGGER "ListeningDeliveryCheck_set_updatedAt"
BEFORE UPDATE ON "ListeningDeliveryCheck"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningDeliveryCheck_reject_update"
BEFORE UPDATE ON "ListeningDeliveryCheck"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_update"();

CREATE TRIGGER "ListeningDeliveryCheck_reject_delete"
BEFORE DELETE ON "ListeningDeliveryCheck"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_delete"();

CREATE TRIGGER "ListeningEvidenceUpload_set_updatedAt"
BEFORE UPDATE ON "ListeningEvidenceUpload"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningEvidenceUpload_reject_referenced_provenance_change"
BEFORE UPDATE ON "ListeningEvidenceUpload"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_referenced_upload_provenance_change"();

CREATE TRIGGER "ListeningEvidenceRef_set_updatedAt"
BEFORE UPDATE ON "ListeningEvidenceRef"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningEvidenceRef_enforce_provenance"
BEFORE INSERT ON "ListeningEvidenceRef"
FOR EACH ROW
EXECUTE FUNCTION "enforce_listening_review_evidence_ref_provenance"();

CREATE TRIGGER "ListeningEvidenceRef_reject_update"
BEFORE UPDATE ON "ListeningEvidenceRef"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_update"();

CREATE TRIGGER "ListeningEvidenceRef_reject_delete"
BEFORE DELETE ON "ListeningEvidenceRef"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_immutable_delete"();

CREATE TRIGGER "ListeningReviewIdempotency_set_updatedAt"
BEFORE UPDATE ON "ListeningReviewIdempotency"
FOR EACH ROW
EXECUTE FUNCTION "set_listening_review_updatedAt"();

CREATE TRIGGER "ListeningReviewIdempotency_reject_completed_result_change"
BEFORE UPDATE ON "ListeningReviewIdempotency"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_completed_idempotency_change"();

CREATE TRIGGER "ListeningReviewIdempotency_reject_completed_delete"
BEFORE DELETE ON "ListeningReviewIdempotency"
FOR EACH ROW
EXECUTE FUNCTION "reject_listening_review_completed_idempotency_delete"();
