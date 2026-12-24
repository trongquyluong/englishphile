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
    select: { itemId: true, stage: true, dueAt: true, attempts: true },
  });
  const progress: Progress = Object.fromEntries(rows.map(({ itemId, stage, dueAt, attempts }) =>
    [itemId, { stage, dueAt: dueAt.getTime(), attempts }],
  ));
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
    const dueCount = await tx.userVocabularyProgress.count({ where: { userId, itemId: { in: vocabularyCatalogIds }, dueAt: { lte: new Date() } } });
    return { synced, dueCount };
  });
}
