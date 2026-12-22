-- Additive migration for email verification, password reset, and per-account session revocation.
-- Safe for existing users:
--   * "emailVerifiedAt" defaults to NULL (legacy accounts are NOT marked verified automatically).
--   * "sessionVersion" defaults to 1 (compatible with legacy signed cookies lacking sv while sessionVersion = 1).
--   * No destructive DDL or data backfill.

CREATE TYPE "AuthTokenPurpose" AS ENUM (
  'SIGNUP_VERIFY',
  'EXISTING_ACCOUNT_VERIFY',
  'PASSWORD_RESET'
);

CREATE TYPE "AuthTokenDeliveryStatus" AS ENUM (
  'PENDING',
  'SENT',
  'FAILED'
);

ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "passwordUpdatedAt" TIMESTAMP(3);

ALTER TABLE "User"
  ADD CONSTRAINT "User_sessionVersion_positive_check" CHECK ("sessionVersion" >= 1);

CREATE TABLE "AuthToken" (
  "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
  "purpose" "AuthTokenPurpose" NOT NULL,
  "tokenHash" CHAR(64) NOT NULL,
  "email" TEXT NOT NULL,
  "userId" TEXT,
  "returnTo" TEXT,
  "deliveryStatus" "AuthTokenDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "deliveryKey" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "invalidatedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuthToken_tokenHash_hex_check" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "AuthToken_purpose_user_binding_check" CHECK (
    ("purpose" = 'SIGNUP_VERIFY' AND "userId" IS NULL)
    OR ("purpose" IN ('EXISTING_ACCOUNT_VERIFY', 'PASSWORD_RESET') AND "userId" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");
CREATE UNIQUE INDEX "AuthToken_deliveryKey_key" ON "AuthToken"("deliveryKey");
CREATE INDEX "AuthToken_email_purpose_createdAt_idx" ON "AuthToken"("email", "purpose", "createdAt");
CREATE INDEX "AuthToken_userId_purpose_createdAt_idx" ON "AuthToken"("userId", "purpose", "createdAt");
CREATE INDEX "AuthToken_expiresAt_idx" ON "AuthToken"("expiresAt");

ALTER TABLE "AuthToken"
  ADD CONSTRAINT "AuthToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
