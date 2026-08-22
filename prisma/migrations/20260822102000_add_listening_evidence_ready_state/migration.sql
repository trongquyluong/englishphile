ALTER TYPE "ListeningEvidenceUploadStatus" ADD VALUE 'READY_FOR_VERIFICATION' AFTER 'PENDING';

ALTER TABLE "ListeningEvidenceUpload"
ADD COLUMN "readyDeclaredMimeType" VARCHAR(120),
ADD COLUMN "readyDeclaredByteLength" INTEGER,
ADD COLUMN "readyAt" TIMESTAMP(3);

UPDATE "ListeningEvidenceUpload"
SET
  "readyDeclaredMimeType" = COALESCE("verifiedMimeType", "expectedMimeType"),
  "readyDeclaredByteLength" = COALESCE("verifiedByteLength", 1),
  "readyAt" = COALESCE("verifiedAt", "updatedAt", "createdAt")
WHERE "status"::text = 'VERIFIED';

ALTER TABLE "ListeningEvidenceUpload"
ADD CONSTRAINT "ListeningEvidenceUpload_readyMetadata_check" CHECK (
  (
    "status"::text = 'PENDING'
    AND "readyDeclaredMimeType" IS NULL
    AND "readyDeclaredByteLength" IS NULL
    AND "readyAt" IS NULL
  )
  OR (
    "status"::text IN ('READY_FOR_VERIFICATION', 'VERIFIED')
    AND "readyDeclaredMimeType" IS NOT NULL
    AND length(btrim("readyDeclaredMimeType")) > 0
    AND "readyDeclaredMimeType" = "expectedMimeType"
    AND "readyDeclaredByteLength" > 0
    AND "readyDeclaredByteLength" <= "maxBytes"
    AND "readyAt" IS NOT NULL
    AND "readyAt" <= "expiresAt"
  )
  OR (
    "status"::text IN ('REJECTED', 'ORPHANED')
    AND (
      (
        "readyDeclaredMimeType" IS NULL
        AND "readyDeclaredByteLength" IS NULL
        AND "readyAt" IS NULL
      )
      OR (
        "readyDeclaredMimeType" IS NOT NULL
        AND length(btrim("readyDeclaredMimeType")) > 0
        AND "readyDeclaredMimeType" = "expectedMimeType"
        AND "readyDeclaredByteLength" > 0
        AND "readyDeclaredByteLength" <= "maxBytes"
        AND "readyAt" IS NOT NULL
        AND "readyAt" <= "expiresAt"
      )
    )
  )
);
