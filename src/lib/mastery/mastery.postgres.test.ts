import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/mastery/summary/route";
import { skillOrder } from "@/lib/labels";
import { vocabularyCatalogIds } from "@/lib/vocabulary/catalog.server";
import { prisma } from "@/lib/prisma";
import { getContestPersonalBestForAttempt, getTimedMockPersonalBestForAttempt, getUserMasterySummary } from "./service";

const session = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => session.user }));

const databaseName = "englishphile_mastery_phase3_test";
const prefix = `mastery-${randomUUID()}`;
const owner = `${prefix}-owner`;
const peer = `${prefix}-peer`;
const contestId = `${prefix}-contest`;
const mockSlug = `${prefix}-mock`;
const secondContest = `${prefix}-other`;
const topicId = `${prefix}-topic`;
const problemId = `${prefix}-problem`;
const questionId = `${prefix}-question`;
const savedAt = new Date("2026-12-18T01:00:00Z");
const timeAt = (minutes: number) => new Date(savedAt.getTime() + minutes * 60_000);
const snapshot = (score: number, total: number) => ({ version: 1, score, total });
const mockResult = (total: number | null, max: number, paperVersion = "v1") => ({
  paperVersion, total, max, pending: total === null ? "waiting" : null,
  sections: [{ category: "READING", max, points: total ?? 0 }], writing: [],
});

describe.skipIf(process.env.RUN_MASTERY_POSTGRES_INTEGRATION !== "1")("mastery on disposable PostgreSQL", () => {
  let safeDatabase = false;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (process.env.CONFIRM_DISPOSABLE_MASTERY_DATABASE !== "1" ||
        url.hostname !== "127.0.0.1" || url.pathname !== `/${databaseName}`) {
      throw new Error("Refusing a non-disposable mastery test database");
    }
    const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (db.name !== databaseName) throw new Error("Connected to the wrong mastery test database");
    safeDatabase = true;
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await Promise.all([
      prisma.user.createMany({ data: [owner, peer].map((id) => ({
        id, email: `${id}@example.invalid`, displayName: "Học viên kiểm thử", passwordHash: "synthetic",
      })) }),
      prisma.contest.createMany({ data: [contestId, secondContest, mockSlug].map((id) => ({ id, slug: id, title: "Đề kiểm thử" })) }),
      prisma.topic.create({ data: { id: topicId, slug: topicId, name: "Đọc suy luận" }, select: { id: true } }),
      prisma.problem.create({
        data: {
          id: problemId, slug: problemId, title: "Bài đọc kiểm thử", statement: "Read the passage.",
          difficulty: "B2", skillType: "READING", questionType: "READING_MCQ", contentStatus: "PUBLISHED",
          questions: { create: {
            id: questionId, skillType: "READING", difficulty: "B2", type: "READING_MCQ",
            prompt: "What is the main idea?", answer: { correctOptionId: "A" }, contentStatus: "PUBLISHED",
          } },
        },
        select: { id: true },
      }),
    ]);

    await prisma.problemTopic.create({ data: { problemId, topicId } });

    const attempt = (key: string, score: number, total: number, overrides: Partial<Prisma.ContestAttemptCreateManyInput> = {}) => ({
      id: `${prefix}-${key}`, userId: owner, contestId, score, total, status: "SUBMITTED" as const,
      submittedAt: timeAt(5), answersJson: snapshot(score, total), ...overrides,
    });
    await Promise.all([
      prisma.userSkillProfile.createMany({ data: [
        { userId: owner, skillType: "READING", attempted: 15, accuracy: 0.8 },
        { userId: owner, skillType: "OPEN_CLOZE", attempted: 8, accuracy: 0.4 },
      ] }),
      prisma.userTopicProfile.createMany({ data: [{ userId: owner, topicId, attempted: 11, accuracy: 0.7 }] }),
      prisma.userStreak.createMany({ data: [{ userId: owner, longestStreak: 12, totalActiveDays: 34, weeklyGoalsHit: 4 }] }),
      prisma.userVocabularyProgress.createMany({ data: [
        { userId: owner, itemId: vocabularyCatalogIds[0], stage: 4, dueAt: savedAt, attempts: 5 },
        { userId: owner, itemId: vocabularyCatalogIds[1], stage: 3, dueAt: savedAt, attempts: 3 },
        { userId: owner, itemId: "unknown-historical-item", stage: 4, dueAt: savedAt, attempts: 5 },
        { userId: peer, itemId: vocabularyCatalogIds[2], stage: 4, dueAt: savedAt, attempts: 5 },
      ] }),
      prisma.contestAttempt.createMany({ data: [
        attempt("first", 7, 10, { submittedAt: timeAt(1), status: "LATE" }),
        attempt("legacy-db", 10, 10, { answersJson: Prisma.DbNull }),
        attempt("legacy-json", 10, 10, { answersJson: Prisma.JsonNull }),
        attempt("malformed", 10, 10, { answersJson: { version: 2, score: 10, total: 10 } }),
        attempt("in-progress", 10, 10, { status: "IN_PROGRESS", submittedAt: null }),
        attempt("pending", 10, 10, { status: "NEEDS_REVIEW" }),
        attempt("zero", 0, 0),
        attempt("another-user", 10, 10, { userId: peer }),
        attempt("another-contest", 8.5, 10, { contestId: secondContest }),
        attempt("record", 80, 100, { submittedAt: timeAt(10) }),
        attempt("later", 81, 100, { submittedAt: timeAt(15) }),
      ] }),
      prisma.timedMockPaper.create({ data: { contestId: mockSlug, paper: { excludedListening: true } }, select: { contestId: true } }),
      prisma.submission.create({
        data: {
          userId: peer, problemId, mode: "SINGLE_PROBLEM", status: "PARTIAL", answers: { synthetic: true },
          submissionAnswers: { create: [
            { questionId, isCorrect: true, studentAnswer: "A" },
            { questionId, isCorrect: false, studentAnswer: "B" },
            { questionId, isCorrect: null, studentAnswer: "C" },
          ] },
        },
        select: { id: true },
      }),
    ]);
    const timed = (key: string, minute: number, result: Prisma.InputJsonValue, excludedListening = true) => ({
      id: `${prefix}-${key}`, userId: owner, contestId: mockSlug, startedAt: savedAt,
      deadline: timeAt(60), submittedAt: timeAt(minute), paper: { excludedListening }, answers: {}, result,
    });
    await prisma.timedMockAttempt.createMany({ data: [
      timed("mock-first", 1, mockResult(65, 100)),
      timed("mock-hidden", 2, mockResult(84, 100), false),
      timed("mock-pending", 3, mockResult(null, 100)),
      timed("mock-revised", 4, mockResult(85, 100, "v2")),
      timed("mock-record", 5, mockResult(90, 100)),
    ] });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!safeDatabase) return;
    await prisma.user.deleteMany({ where: { id: { in: [owner, peer] } } });
    await Promise.all([
      prisma.contest.deleteMany({ where: { id: { in: [contestId, mockSlug, secondContest] } } }),
      prisma.topic.deleteMany({ where: { id: topicId } }),
      prisma.problem.deleteMany({ where: { id: problemId } }),
    ]);
    await prisma.$disconnect();
  });

  it("combines scalar mastery, topic, streak, contest and mastered vocabulary data for one user", async () => {
    const summary = await getUserMasterySummary(owner);
    expect(summary?.skills.map(({ skillType }) => skillType)).toEqual(skillOrder);
    expect(summary?.masteryCounts).toEqual({ mastered: 1, learning: 1, practicing: 0, unstarted: skillOrder.length - 2 });
    expect(summary?.focusSkills).toMatchObject([{ skillType: "OPEN_CLOZE", attempted: 8, accuracy: 0.4 }]);
    expect(summary?.topics).toMatchObject([{ id: topicId, name: "Đọc suy luận", tier: "practicing" }]);
    expect(summary?.personalBests).toEqual({
      bestContestRatio: 0.9, longestStreak: 12, totalActiveDays: 34, weeklyGoalsHit: 4, masteredVocabulary: 1,
    });
  });

  it("hides a historical topic once its last eligible problem is withdrawn", async () => {
    await prisma.problem.update({ where: { id: problemId }, data: { gymRetirementReason: "fixture" } });
    try {
      expect((await getUserMasterySummary(owner))?.topics).toEqual([]);
      expect((await getUserMasterySummary(owner))?.skills.find(row => row.skillType === "READING")?.attempted).toBe(15);
    } finally {
      await prisma.problem.update({ where: { id: problemId }, data: { gymRetirementReason: null } });
    }
  });

  it("falls back to scored Gym answers only when a skill profile is absent", async () => {
    const summary = await getUserMasterySummary(peer);
    expect(summary?.focusSkills).toMatchObject([{ skillType: "READING", attempted: 2, accuracy: 0.5, tier: "learning" }]);
    expect(summary?.personalBests).toMatchObject({ bestContestRatio: 1, longestStreak: 0 });
  });

  it("compares only finalized, comparable earlier attempts on the same contest and account", async () => {
    const writeup = await getContestPersonalBestForAttempt(owner, contestId, `${prefix}-record`);
    expect(writeup).toMatchObject({ eligible: true, isNewRecord: true, bestRatio: 0.8, previousBestRatio: 0.7 });
    expect(writeup?.deltaPercentagePoints).toBeCloseTo(10);
    expect(await getContestPersonalBestForAttempt(peer, contestId, `${prefix}-record`)).toMatchObject({ eligible: false });
    expect(await getContestPersonalBestForAttempt(owner, contestId, `${prefix}-legacy-db`)).toMatchObject({ eligible: false });
  });

  it("uses the same paper version and honors the Listening gate for timed mock comparisons", async () => {
    expect(await getTimedMockPersonalBestForAttempt(owner, mockSlug, `${prefix}-mock-record`)).toMatchObject({
      eligible: true, isNewRecord: true, previousBestRatio: 0.84, bestRatio: 0.9,
    });
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    try {
      expect(await getTimedMockPersonalBestForAttempt(owner, mockSlug, `${prefix}-mock-record`)).toMatchObject({
        eligible: true, isNewRecord: true, previousBestRatio: 0.65,
      });
      expect(await getUserMasterySummary(owner)).toMatchObject({ skills: [], topics: [], personalBests: { bestContestRatio: null, longestStreak: 12 } });
    } finally {
      vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    }
  });

  it("requires a session and keeps the summary private in the API", async () => {
    expect((await GET()).status).toBe(401);
    session.user = { id: owner };
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ personalBests: { bestContestRatio: 0.9, masteredVocabulary: 1 } });
  });
});
