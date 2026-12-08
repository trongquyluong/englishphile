CREATE TABLE "TimedMockPaper" (
    "contestId" TEXT PRIMARY KEY REFERENCES "Contest"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "paper" JSONB NOT NULL
);

CREATE TABLE "TimedMockAttempt" (
    "id" TEXT PRIMARY KEY,
    "contestId" TEXT NOT NULL REFERENCES "TimedMockPaper"("contestId") ON DELETE RESTRICT ON UPDATE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "paper" JSONB NOT NULL,
    "answers" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "result" JSONB,
    "quotaId" TEXT,
    "gradingToken" TEXT,
    "gradingUntil" TIMESTAMP(3),
    CONSTRAINT "TimedMockAttempt_valid_deadline" CHECK ("deadline" > "startedAt")
);

CREATE INDEX "TimedMockAttempt_contestId_userId_startedAt_idx" ON "TimedMockAttempt"("contestId","userId","startedAt");
CREATE INDEX "TimedMockAttempt_submittedAt_deadline_idx" ON "TimedMockAttempt"("submittedAt","deadline");
CREATE UNIQUE INDEX "TimedMockAttempt_one_active" ON "TimedMockAttempt"("contestId","userId") WHERE "submittedAt" IS NULL;
