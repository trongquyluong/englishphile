vi.mock("server-only", () => ({}));

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { vocabularyCatalogIds } from "./catalog.server";
import { prisma } from "@/lib/prisma";
import {
  enqueueVocabularyItem, getUserVocabularyProgress, getUserVocabularySummary, InvalidVocabularyProgress, syncUserVocabularyProgress,
  vocabularyItemIsTracked,
} from "./progress-service";

const databaseName = "englishphile_vocabulary_srs_test";
const owner = `vocab-${randomUUID()}`;
const peer = `vocab-${randomUUID()}`;
const [dueId, masteredId, staleId, concurrentId] = vocabularyCatalogIds;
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
      { itemId: dueId, stage: 1, dueAt, attempts: 4 },
      { itemId: masteredId, stage: 4, dueAt: future, attempts: 8 },
    ])).toEqual({ synced: 2, dueCount: 1 });
    expect(await syncUserVocabularyProgress(peer, [
      { itemId: dueId, stage: 4, dueAt: future, attempts: 11 },
    ])).toEqual({ synced: 1, dueCount: 0 });
    expect(await getUserVocabularyProgress(owner)).toEqual({
      progress: {
        [dueId]: { stage: 1, dueAt, attempts: 4 },
        [masteredId]: { stage: 4, dueAt: future, attempts: 8 },
      },
      dueCount: 1, totalTracked: 2, masteredCount: 1,
    });
    expect(await getUserVocabularySummary(owner)).toEqual({ dueCount: 1, totalTracked: 2, masteredCount: 1 });
    expect(await getUserVocabularySummary(peer)).toEqual({ dueCount: 0, totalTracked: 1, masteredCount: 1 });
  });

  it("preserves attempts before due date and leaves exact replays unchanged", async () => {
    const initial = { itemId: staleId, stage: 3, dueAt: now + hour, attempts: 6 };
    expect((await syncUserVocabularyProgress(owner, [initial])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [{ ...initial, attempts: 5, stage: 4, dueAt: now + 2 * hour }])).synced).toBe(0);
    expect((await syncUserVocabularyProgress(owner, [{ ...initial, stage: 0, dueAt: now }])).synced).toBe(0);
    const later = { ...initial, stage: 4, dueAt: now + 2 * hour };
    expect((await syncUserVocabularyProgress(owner, [later])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [later])).synced).toBe(0);
    const repeated = { ...initial, stage: 0, dueAt: now - 1, attempts: 7 };
    expect((await syncUserVocabularyProgress(owner, [repeated])).synced).toBe(1);
    expect((await getUserVocabularyProgress(owner)).progress[staleId]).toEqual({ stage: 0, dueAt: now - 1, attempts: 7 });
  });

  it("keeps the highest rank under concurrent inserts and updates", async () => {
    const itemId = concurrentId;
    await Promise.all([
      syncUserVocabularyProgress(owner, [{ itemId, stage: 4, attempts: 3, dueAt: now + hour }]),
      syncUserVocabularyProgress(owner, [{ itemId, stage: 3, attempts: 7, dueAt: now + hour }]),
      syncUserVocabularyProgress(owner, [{ itemId, stage: 0, attempts: 7, dueAt: now + 2 * hour }]),
    ]);
    expect((await getUserVocabularyProgress(owner)).progress[itemId]).toEqual({ stage: 0, attempts: 7, dueAt: now + 2 * hour });
    expect(await prisma.userVocabularyProgress.count({ where: { userId: owner, itemId } })).toBe(1);
  });

  it("persists the actual review time and advances activity even when another device has a newer schedule", async () => {
    const earlierReview = now - 24 * hour;
    const latestReview = now - hour;
    const current = { itemId: concurrentId, stage: 2, attempts: 100, dueAt: now + 3 * hour, lastReviewedAt: earlierReview };
    const staleSchedule = { ...current, stage: 0, attempts: 99, dueAt: now, lastReviewedAt: latestReview };
    expect((await syncUserVocabularyProgress(owner, [current])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [staleSchedule])).synced).toBe(1);
    expect((await syncUserVocabularyProgress(owner, [staleSchedule])).synced).toBe(0);
    const { itemId, ...expected } = current;
    expect((await getUserVocabularyProgress(owner)).progress[itemId]).toEqual({ ...expected, lastReviewedAt: latestReview });
  });

  it("enqueues a reference entry once and leaves its later review history intact", async () => {
    const itemId = vocabularyCatalogIds.at(-1)!;
    const outcomes = await Promise.all([enqueueVocabularyItem(owner, itemId), enqueueVocabularyItem(owner, itemId)]);
    expect(outcomes.map(({ alreadyExisted }) => alreadyExisted).sort()).toEqual([false, true]);
    expect(await vocabularyItemIsTracked(peer, itemId)).toBe(false);
    expect((await getUserVocabularyProgress(owner)).progress[itemId]).toMatchObject({ attempts: 0, stage: 0, dueAt: expect.any(Number) });
    const reviewed = { itemId, stage: 2, attempts: 1, dueAt: now + hour };
    expect((await syncUserVocabularyProgress(owner, [reviewed])).synced).toBe(1);
    const where = { userId_itemId: { userId: owner, itemId } };
    const before = await prisma.userVocabularyProgress.findUnique({ where });
    expect(await enqueueVocabularyItem(owner, itemId)).toEqual({ alreadyExisted: true });
    expect(await prisma.userVocabularyProgress.findUnique({ where })).toEqual(before);
  });

  it("validates callers even when syncing outside the route", async () => {
    const entry = { itemId: "review-invalid", attempts: 3, stage: 5, dueAt: now };
    await expect(syncUserVocabularyProgress(owner, [entry])).rejects.toBeInstanceOf(InvalidVocabularyProgress);
    expect(await prisma.userVocabularyProgress.count({ where: { userId: owner, itemId: entry.itemId } })).toBe(0);
  });
  it("rejects a mixed batch before any progress or rate-limit mutation", async () => {
    const before = await getUserVocabularyProgress(owner);
    const rateBefore = await prisma.rateLimitBucket.findUnique({
      where: { action_subject: { action: "vocabulary-sync", subject: owner } },
    });
    const row = { itemId: dueId, stage: 1, dueAt: now, attempts: 100 };
    await expect(syncUserVocabularyProgress(owner, [row, { ...row, itemId: "fabricated-test-item" }]))
      .rejects.toBeInstanceOf(InvalidVocabularyProgress);
    await expect(syncUserVocabularyProgress(owner, [row, row])).rejects.toBeInstanceOf(InvalidVocabularyProgress);
    expect(await getUserVocabularyProgress(owner)).toEqual(before);
    expect(await prisma.rateLimitBucket.findUnique({
      where: { action_subject: { action: "vocabulary-sync", subject: owner } },
    })).toEqual(rateBefore);
  });

  it("does not expose or erase historical progress for a removed item", async () => {
    const itemId = "historical-unknown-item";
    const before = await getUserVocabularyProgress(peer);
    await prisma.userVocabularyProgress.create({ data: { userId: peer, itemId, stage: 4, attempts: 12, dueAt: new Date(now - hour) } });
    expect(await getUserVocabularyProgress(peer)).toEqual(before);
    expect(await prisma.userVocabularyProgress.count({ where: { userId: peer, itemId } })).toBe(1);
  });

});
