CREATE TABLE "TimedPracticeAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "questionSetVersion" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "answers" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),
    "submissionId" TEXT,

    CONSTRAINT "TimedPracticeAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TimedPracticeAttempt_userId_problemId_key" ON "TimedPracticeAttempt"("userId", "problemId");
CREATE INDEX "TimedPracticeAttempt_closedAt_deadline_idx" ON "TimedPracticeAttempt"("closedAt", "deadline");
ALTER TABLE "TimedPracticeAttempt" ADD CONSTRAINT "TimedPracticeAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TimedPracticeAttempt" ADD CONSTRAINT "TimedPracticeAttempt_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ContestAttempt" ADD COLUMN "deadline" TIMESTAMP(3),
    ADD COLUMN "draftFields" JSONB,
    ADD COLUMN "draftRevision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "questionVersion" TEXT;
CREATE INDEX "ContestAttempt_status_deadline_idx" ON "ContestAttempt"("status", "deadline");
