CREATE TABLE "AuthSession" (
  "tokenHash" CHAR(64) PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sessionVersion" INTEGER NOT NULL CHECK ("sessionVersion" >= 1),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

CREATE FUNCTION invalidate_sessions_on_identity_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."role" IS DISTINCT FROM NEW."role"
    OR OLD."email" IS DISTINCT FROM NEW."email"
    OR OLD."emailVerifiedAt" IS DISTINCT FROM NEW."emailVerifiedAt"
    OR OLD."passwordHash" IS DISTINCT FROM NEW."passwordHash"
  THEN
    NEW."sessionVersion" := GREATEST(OLD."sessionVersion" + 1, NEW."sessionVersion");
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "User_invalidate_sessions_on_identity_change"
BEFORE UPDATE OF "role", "email", "emailVerifiedAt", "passwordHash" ON "User"
FOR EACH ROW EXECUTE FUNCTION invalidate_sessions_on_identity_change();
