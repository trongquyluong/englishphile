import { Prisma } from "@prisma/client";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { masteredVocabularyStage, type Progress } from "./model";
import { parseVocabularySyncEntries, summarizeVocabularyProgress } from "./sync";

export async function getUserVocabularyProgress(userId: string) {
  const rows = await prisma.userVocabularyProgress.findMany({
    where: { userId },
    select: { itemId: true, stage: true, dueAt: true, attempts: true },
  });
  const progress: Progress = Object.fromEntries(rows.map(({ itemId, stage, dueAt, attempts }) =>
    [itemId, { stage, dueAt: dueAt.getTime(), attempts }],
  ));
  return { progress, ...summarizeVocabularyProgress(progress, Date.now()) };
}

export const getUserVocabularySummary = cache(async (userId: string) => {
  const now = new Date();
  const [dueCount, totalTracked, masteredCount] = await Promise.all([
    prisma.userVocabularyProgress.count({ where: { userId, dueAt: { lte: now } } }),
    prisma.userVocabularyProgress.count({ where: { userId } }),
    prisma.userVocabularyProgress.count({ where: { userId, stage: { gte: masteredVocabularyStage } } }),
  ]);
  return { dueCount, totalTracked, masteredCount };
});

export class InvalidVocabularyProgress extends Error {}

export async function syncUserVocabularyProgress(userId: string, entries: unknown) {
  const rows = parseVocabularySyncEntries(entries);
  if (!rows) throw new InvalidVocabularyProgress("Invalid vocabulary progress");

  return prisma.$transaction(async (tx) => {
    let synced = 0;
    if (rows.length) {
      // All requests acquire overlapping row locks in the same item order.
      rows.sort((a, b) => a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0);
      const values = rows.map(({ itemId, stage, dueAt, attempts }) =>
        Prisma.sql`(${userId}, ${itemId}, ${stage}, ${new Date(dueAt).toISOString()}::timestamp, ${attempts}, timezone('UTC', now()))`,
      );
      // The conflict predicate runs while holding the row lock, including
      // when two devices try to create the same record concurrently.
      synced = await tx.$executeRaw`
        INSERT INTO "UserVocabularyProgress" ("userId", "itemId", "stage", "dueAt", "attempts", "updatedAt")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("userId", "itemId") DO UPDATE
        SET "stage" = EXCLUDED."stage",
            "dueAt" = EXCLUDED."dueAt",
            "attempts" = EXCLUDED."attempts",
            "updatedAt" = EXCLUDED."updatedAt"
        WHERE (EXCLUDED."attempts", EXCLUDED."dueAt") >
              ("UserVocabularyProgress"."attempts", "UserVocabularyProgress"."dueAt")
      `;
    }
    const dueCount = await tx.userVocabularyProgress.count({ where: { userId, dueAt: { lte: new Date() } } });
    return { synced, dueCount };
  });
}
