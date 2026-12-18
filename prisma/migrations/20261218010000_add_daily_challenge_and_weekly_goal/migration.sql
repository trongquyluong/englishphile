-- AlterTable
ALTER TABLE "UserStreak" ADD COLUMN     "lastWeeklyGoalAwardedWeek" TEXT,
ADD COLUMN     "weeklyGoalDays" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "weeklyGoalsHit" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "DailyChallenge" (
    "challengeDate" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "selectedBy" TEXT NOT NULL DEFAULT 'AUTO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyChallenge_pkey" PRIMARY KEY ("challengeDate")
);

-- CreateTable
CREATE TABLE "DailyChallengeCompletion" (
    "id" TEXT NOT NULL,
    "challengeDate" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "submissionId" TEXT,
    "score" DOUBLE PRECISION,
    "total" DOUBLE PRECISION,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyChallengeCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyChallengeCompletion_challengeDate_idx" ON "DailyChallengeCompletion"("challengeDate");

-- CreateIndex
CREATE UNIQUE INDEX "DailyChallengeCompletion_userId_challengeDate_key" ON "DailyChallengeCompletion"("userId", "challengeDate");

-- AddForeignKey
ALTER TABLE "DailyChallenge" ADD CONSTRAINT "DailyChallenge_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyChallengeCompletion" ADD CONSTRAINT "DailyChallengeCompletion_challengeDate_fkey" FOREIGN KEY ("challengeDate") REFERENCES "DailyChallenge"("challengeDate") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyChallengeCompletion" ADD CONSTRAINT "DailyChallengeCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
