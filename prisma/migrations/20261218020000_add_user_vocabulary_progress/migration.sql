-- CreateTable
CREATE TABLE "UserVocabularyProgress" (
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserVocabularyProgress_pkey" PRIMARY KEY ("userId","itemId")
);

-- CreateIndex
CREATE INDEX "UserVocabularyProgress_userId_dueAt_idx" ON "UserVocabularyProgress"("userId", "dueAt");

-- AddForeignKey
ALTER TABLE "UserVocabularyProgress" ADD CONSTRAINT "UserVocabularyProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
