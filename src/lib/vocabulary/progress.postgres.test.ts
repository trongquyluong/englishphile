import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  getUserVocabularyProgress, getUserVocabularySummary, InvalidVocabularyProgress, syncUserVocabularyProgress,
} from "./progress-service";

const databaseName = "englishphile_vocabulary_srs_test";
const owner = `vocab-${randomUUID()}`;
const peer = `vocab-${randomUUID()}`;
const hour = 60 * 60 * 1_000;
const now = Date.now();

describe.skipIf(process.env.RUN_VOCABULARY_POSTGRES_INTEGRATION !== "1")("vocabulary progress on disposable PostgreSQL", () => {
  let safeDatabase = false;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (process.env.CONFIRM_DISPOSABLE_VOCABULARY_DATABASE !== "1" ||
      url.hostname !== "127.0.0.1" || url.pathname !== `/${databaseName}`) {
      throw new Error("Refusing a non-disposable vocabulary test database");
    }
    const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (db.name !== databaseName) throw new Error("Connected to the wrong vocabulary test database");
    safeDatabase = true;
    await prisma.user.createMany({ data: [owner, peer].map((id) => ({
      id, email: `${id}@example.invalid`, displayName: "Học viên kiểm thử", passwordHash: "synthetic",
    })) });
  });

  afterAll(async () => {
    if (!safeDatabase) return;
    await prisma.user.deleteMany({ where: { id: { in: [owner, peer] } } });
    await prisma.$disconnect();
  });

  it("round-trips UTC timestamps and scopes progress and counts to the account", async () => {
    const dueAt = now - hour;
    const future = now + hour;
    expect(await getUserVocabularySummary(owner)).toEqual({ dueCount: 0, totalTracked: 0, masteredCount: 0 });
    expect(await syncUserVocabularyProgress(owner, [
      { itemId: "review-due", stage: 1, dueAt, attempts: 4 },
      { itemId: "review-mastered", stage: 4, dueAt: future, attempts: 8 },
    ])).toEqual({ synced: 2, dueCount: 1 });
    expect(await syncUserVocabularyProgress(peer, [
      { itemId: "review-due", stage: 4, dueAt: future, attempts: 11 },
    ])).toEqual({ synced: 1, dueCount: 0 });
    expect(await getUserVocabularyProgress(owner)).toEqual({
      progress: {
        "review-due": { stage: 1, dueAt, attempts: 4 },
        "review-mastered": { stage: 4, dueAt: future, attempts: 8 },
      },
      dueCount: 1, totalTracked: 2, masteredCount: 1,
    });
    expect(await getUserVocabularySummary(owner)).toEqual({ dueCount: 1, totalTracked: 2, masteredCount: 1 });
    expect(await getUserVocabularySummary(peer)).toEqual({ dueCount: 0, totalTracked: 1, masteredCount: 1 });
  });

  it("preserves attempts before due date and leaves exact replays unchanged", async () => {
    const initial = { itemId: "review-stale", stage: 3, dueAt: now + hour, attempts: 6 };
    expect((await syncUserVocabularyProgress(owner, [initial])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [{ ...initial, attempts: 5, stage: 4, dueAt: now + 2 * hour }])).synced).toBe(0);
    expect((await syncUserVocabularyProgress(owner, [{ ...initial, stage: 0, dueAt: now }])).synced).toBe(0);
    const later = { ...initial, stage: 4, dueAt: now + 2 * hour };
    expect((await syncUserVocabularyProgress(owner, [later])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [later])).synced).toBe(0);
    const repeated = { ...initial, stage: 0, dueAt: now - 1, attempts: 7 };
    expect((await syncUserVocabularyProgress(owner, [repeated])).synced).toBe(1);
    expect((await getUserVocabularyProgress(owner)).progress["review-stale"]).toEqual({ stage: 0, dueAt: now - 1, attempts: 7 });
  });

  it("keeps the highest rank under concurrent inserts and updates", async () => {
    const itemId = "review-concurrent";
    await Promise.all([
      syncUserVocabularyProgress(owner, [{ itemId, stage: 4, attempts: 3, dueAt: now + hour }]),
      syncUserVocabularyProgress(owner, [{ itemId, stage: 3, attempts: 7, dueAt: now + hour }]),
      syncUserVocabularyProgress(owner, [{ itemId, stage: 0, attempts: 7, dueAt: now + 2 * hour }]),
    ]);
    expect((await getUserVocabularyProgress(owner)).progress[itemId]).toEqual({ stage: 0, attempts: 7, dueAt: now + 2 * hour });
    expect(await prisma.userVocabularyProgress.count({ where: { userId: owner, itemId } })).toBe(1);
  });

  it("validates callers even when syncing outside the route", async () => {
    const entry = { itemId: "review-invalid", attempts: 3, stage: 5, dueAt: now };
    await expect(syncUserVocabularyProgress(owner, [entry])).rejects.toBeInstanceOf(InvalidVocabularyProgress);
    expect(await prisma.userVocabularyProgress.count({ where: { userId: owner, itemId: entry.itemId } })).toBe(0);
  });
});
