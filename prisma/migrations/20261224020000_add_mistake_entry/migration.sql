BEGIN;

CREATE TABLE "MistakeEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paperSlug" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "questionType" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "lastUserAnswer" TEXT,
    "wrongCount" INTEGER NOT NULL DEFAULT 1,
    "correctStreak" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "errorTag" TEXT NOT NULL DEFAULT 'UNSET',
    "userNote" TEXT,
    "nextReviewAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MistakeEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MistakeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MistakeEntry_status_check" CHECK ("status" IN ('ACTIVE', 'MASTERED', 'ARCHIVED')),
    CONSTRAINT "MistakeEntry_errorTag_check" CHECK ("errorTag" IN ('VOCAB', 'GRAMMAR', 'COLLOCATION', 'WORD_FORM', 'INFERENCE', 'CARELESS', 'UNSET'))
);

CREATE UNIQUE INDEX "MistakeEntry_userId_paperSlug_questionId_key" ON "MistakeEntry"("userId", "paperSlug", "questionId");
CREATE INDEX "MistakeEntry_userId_status_nextReviewAt_idx" ON "MistakeEntry"("userId", "status", "nextReviewAt");

COMMIT;
