import { Prisma } from "@prisma/client";
import { cache } from "react";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { isCatalogVocabularyId, vocabularyCatalogIds } from "./catalog.server";
import { prisma } from "@/lib/prisma";
import { masteredVocabularyStage, type Progress } from "./model";
import { parseVocabularySyncEntries, summarizeVocabularyProgress } from "./sync";

export async function getUserVocabularyProgress(userId: string) {
  const rows = await prisma.userVocabularyProgress.findMany({
    where: { userId, itemId: { in: vocabularyCatalogIds } },
    select: { itemId: true, stage: true, dueAt: true, attempts: true, updatedAt: true },
  });
  const progress: Progress = Object.fromEntries(rows.map(({ itemId, stage, dueAt, attempts, updatedAt }) => {
    const lastReviewedAt = updatedAt.getTime();
    const schedule = { stage, dueAt: dueAt.getTime(), attempts };
    return [itemId, attempts > 0 && lastReviewedAt > 0 ? { ...schedule, lastReviewedAt } : schedule];
  }));
  return { progress, ...summarizeVocabularyProgress(progress, Date.now()) };
}

export function countMasteredVocabularyItems(userId: string) {
  return prisma.userVocabularyProgress.count({
    where: { userId, itemId: { in: vocabularyCatalogIds }, stage: { gte: masteredVocabularyStage } },
  });
}

export const getUserVocabularySummary = cache(async (userId: string) => {
  const now = new Date();
  const [dueCount, totalTracked, masteredCount] = await Promise.all([
    prisma.userVocabularyProgress.count({ where: { userId, itemId: { in: vocabularyCatalogIds }, dueAt: { lte: now } } }),
    prisma.userVocabularyProgress.count({ where: { userId, itemId: { in: vocabularyCatalogIds } } }),
    countMasteredVocabularyItems(userId),
  ]);
  return { dueCount, totalTracked, masteredCount };
});

export class InvalidVocabularyProgress extends Error {}
export class VocabularyProgressThrottled extends Error {}

export async function vocabularyItemIsTracked(userId: string, itemId: string) {
  return Boolean(await prisma.userVocabularyProgress.findUnique({
    where: { userId_itemId: { userId, itemId } },
    select: { itemId: true },
  }));
}

export async function enqueueVocabularyItem(userId: string, itemId: string) {
  if (!isCatalogVocabularyId(itemId)) throw new InvalidVocabularyProgress("Unknown vocabulary item");
  const { count } = await prisma.userVocabularyProgress.createMany({
    data: { userId, itemId, stage: 0, dueAt: new Date(), attempts: 0 },
    skipDuplicates: true,
  });
  return { alreadyExisted: count === 0 };
}

export async function syncUserVocabularyProgress(userId: string, entries: unknown) {
  const rows = parseVocabularySyncEntries(entries);
  if (!rows || rows.some(({ itemId }) => !isCatalogVocabularyId(itemId))) {
    throw new InvalidVocabularyProgress("Invalid vocabulary progress");
  }
  if (rows.length) {
    const limit = await checkConfiguredRateLimit(RATE_LIMITS.VOCABULARY_SYNC(userId));
    if (limit.status === "rate-limited") throw new VocabularyProgressThrottled();
    if (limit.status !== "allowed") throw new Error("Vocabulary rate limiter unavailable");
  }

  return prisma.$transaction(async (tx) => {
    let synced = 0;
    if (rows.length) {
      // All requests acquire overlapping row locks in the same item order.
      rows.sort((a, b) => a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0);
      // Epoch means an older client has no activity timestamp for this review.
      const values = rows.map(({ itemId, stage, dueAt, attempts, lastReviewedAt }) =>
        Prisma.sql`(${userId}, ${itemId}, ${stage}, ${new Date(dueAt).toISOString()}::timestamp, ${attempts},
          ${new Date(lastReviewedAt ?? 0).toISOString()}::timestamp)`,
      );
      const newerSchedule = Prisma.sql`(EXCLUDED."attempts", EXCLUDED."dueAt") > (saved."attempts", saved."dueAt")`;
      // The schedule keeps its original rank. Activity advances independently
      // under the same row lock, including when two devices sync concurrently.
      synced = await tx.$executeRaw`
        INSERT INTO "UserVocabularyProgress" AS saved ("userId", "itemId", "stage", "dueAt", "attempts", "updatedAt")
        VALUES ${Prisma.join(values)}
        ON CONFLICT ("userId", "itemId") DO UPDATE
        SET "stage" = CASE WHEN ${newerSchedule} THEN EXCLUDED."stage" ELSE saved."stage" END,
            "dueAt" = CASE WHEN ${newerSchedule} THEN EXCLUDED."dueAt" ELSE saved."dueAt" END,
            "attempts" = GREATEST(EXCLUDED."attempts", saved."attempts"),
            "updatedAt" = GREATEST(EXCLUDED."updatedAt", CASE WHEN saved."attempts" > 0 THEN saved."updatedAt" ELSE 'epoch'::timestamp END)
        WHERE ${newerSchedule}
           OR EXCLUDED."updatedAt" > saved."updatedAt"
      `;
    }
    const dueCount = await tx.userVocabularyProgress.count({ where: { userId, itemId: { in: vocabularyCatalogIds }, dueAt: { lte: new Date() } } });
    return { synced, dueCount };
  });
}
