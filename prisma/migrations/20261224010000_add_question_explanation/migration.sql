BEGIN;

CREATE TABLE "QuestionExplanation" (
    "id" TEXT NOT NULL,
    "paperSlug" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'vi',
    "model" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "distractors" JSONB,
    "takeaway" TEXT NOT NULL,
    "evidenceQuote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "QuestionExplanation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QuestionExplanation_paperSlug_questionId_contentHash_locale_key"
ON "QuestionExplanation"("paperSlug", "questionId", "contentHash", "locale");

CREATE INDEX "QuestionExplanation_paperSlug_sectionId_idx" ON "QuestionExplanation"("paperSlug", "sectionId");

COMMIT;
