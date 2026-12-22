import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as getChallenge } from "@/app/api/daily-challenge/route";
import { GET as getStreak } from "@/app/api/streak/route";
import { PATCH as updateGoal } from "@/app/api/streak/goal/route";
import { POST as submitGym } from "@/app/api/submissions/route";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { dateInVietnam, shiftDate, weekStart } from "@/lib/streak/logic";
import { getUserStreakSummary, recordDailyActivity } from "@/lib/streak/service";
import { getOrCreateDailyChallenge, recordDailyChallengeCompletion } from "./service";

const session = vi.hoisted(() => ({ userId: null as string | null, validOrigin: true }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => session.userId ? { id: session.userId } : null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/security/request-origin", () => ({
  getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
  validateRequestOrigin: async () => ({ valid: session.validOrigin }),
}));

const confirmed = process.env.CONFIRM_DISPOSABLE_RETENTION_DATABASE === "1";
const databaseName = "englishphile_retention_phase2_test";
const localThursday = new Date("2026-12-17T04:00:00.000Z");
const today = dateInVietnam(localThursday);
const monday = weekStart(today);
const prefix = `retention-${randomUUID()}`;
const userIds = [`${prefix}-learner`, `${prefix}-peer`, `${prefix}-submitter`];
const fixtures: string[] = [];

function requestGoal(body: unknown) {
  return new Request("http://localhost/api/streak/goal", { method: "PATCH", body: JSON.stringify(body) });
}

async function problem(key: string, overrides: Partial<Prisma.ProblemCreateInput> = {}) {
  const row = await prisma.problem.create({
    data: {
      slug: `${prefix}-${key}`, title: `Bài kiểm tra ${key}`, statement: "Choose the correct option.",
      skillType: "MULTIPLE_CHOICE", difficulty: "B2", questionType: "MCQ", estimatedMinutes: 12,
      contentStatus: "PUBLISHED",
      questions: { create: {
        skillType: "MULTIPLE_CHOICE", type: "MCQ", difficulty: "B2", prompt: "Where did you put the keys?",
        answer: { correctOptionId: "A" }, options: [{ id: "A", text: "On the desk" }, { id: "B", text: "Yesterday" }],
        contentStatus: "PUBLISHED",
      } },
      ...overrides,
    },
  });
  fixtures.push(row.id);
  return row;
}

describe.skipIf(process.env.RUN_RETENTION_POSTGRES_INTEGRATION !== "1")("retention on disposable PostgreSQL", () => {
  let safeDatabase = false;
  let expectedId: string;
  let otherProblemId: string;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (!confirmed || url.hostname !== "127.0.0.1" || url.pathname !== `/${databaseName}`) {
      throw new Error("Refusing a non-disposable retention test database");
    }
    const [db] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (db.name !== databaseName) throw new Error("Connected to the wrong retention test database");
    safeDatabase = true;
    vi.stubEnv("SESSION_SECRET", "retention-integration-synthetic-secret");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(localThursday);
    await prisma.user.createMany({ data: userIds.map((id) => ({
      id, email: `${id}@example.invalid`, displayName: "Học viên kiểm thử", passwordHash: "synthetic",
    })) });

    const yesterday = await problem("yesterday", { skillType: "READING" });
    const recent = await problem("recent", { skillType: "OPEN_CLOZE" });
    const expected = await problem("expected");
    const longer = await problem("long", { estimatedMinutes: 35 });
    expectedId = expected.id;
    otherProblemId = longer.id;
    await Promise.all([
      problem("draft", { contentStatus: "DRAFT" }),
      problem("retired", { gymRetirementReason: "synthetic" }),
      problem("writing", { skillType: "WRITING" }),
      problem("listening", { skillType: "LISTENING" }),
      problem("without-published-questions", { questions: undefined }),
      problem("same-skill", { skillType: "READING" }),
    ]);
    await prisma.dailyChallenge.createMany({ data: [
      { challengeDate: shiftDate(today, -1), problemId: yesterday.id },
      { challengeDate: shiftDate(today, -30), problemId: recent.id },
      { challengeDate: shiftDate(today, -31), problemId: expected.id },
    ] });
  });

  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    if (!safeDatabase) return;
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.dailyChallenge.deleteMany({ where: { problemId: { in: fixtures } } });
    await prisma.problem.deleteMany({ where: { id: { in: fixtures } } });
    await prisma.$disconnect();
  });

  it("settles concurrent selection to one published, available problem for the local date", async () => {
    const choices = await Promise.all(Array.from({ length: 8 }, () => getOrCreateDailyChallenge()));
    expect(choices.map((choice) => choice?.problemId)).toEqual(Array(8).fill(expectedId));
    expect(await prisma.dailyChallenge.count({ where: { challengeDate: today } })).toBe(1);
    expect(await prisma.dailyChallenge.findUnique({ where: { challengeDate: today } })).toMatchObject({ selectedBy: "AUTO" });
    expect((await getOrCreateDailyChallenge(today))?.problemId).toBe(expectedId);
  });

  it("records one completion per learner and exposes only the signed-in learner's score", async () => {
    const [learner, peer] = userIds;
    const saved = await prisma.submission.create({ data: {
      userId: learner, problemId: expectedId, mode: "SINGLE_PROBLEM", status: "PARTIAL",
      score: 1, total: 2, answers: {}, createdAt: localThursday,
    } });
    const other = await prisma.submission.create({ data: {
      userId: learner, problemId: otherProblemId, mode: "SINGLE_PROBLEM", status: "ACCEPTED",
      score: 2, total: 2, answers: {}, createdAt: localThursday,
    } });
    const peerSubmission = await prisma.submission.create({ data: {
      userId: peer, problemId: expectedId, mode: "SINGLE_PROBLEM", status: "ACCEPTED",
      score: 2, total: 2, answers: {}, createdAt: localThursday,
    } });
    await recordDailyChallengeCompletion(learner, other.createdAt, [other]);
    expect(await prisma.dailyChallengeCompletion.count({ where: { challengeDate: today } })).toBe(0);
    await Promise.all(Array.from({ length: 8 }, () => recordDailyChallengeCompletion(learner, saved.createdAt, [saved])));
    const later = await prisma.submission.create({ data: {
      userId: learner, problemId: expectedId, mode: "SINGLE_PROBLEM", status: "ACCEPTED",
      score: 2, total: 2, answers: {}, createdAt: localThursday,
    } });
    await recordDailyChallengeCompletion(learner, later.createdAt, [later]);
    await recordDailyChallengeCompletion(peer, peerSubmission.createdAt, [peerSubmission]);
    expect(await prisma.dailyChallengeCompletion.count({ where: { challengeDate: today } })).toBe(2);
    expect(await prisma.dailyChallengeCompletion.findUnique({ where: { userId_challengeDate: { userId: learner, challengeDate: today } } }))
      .toMatchObject({ submissionId: saved.id, score: 1, total: 2 });

    session.userId = null;
    const publicResponse = await getChallenge();
    expect(publicResponse.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await publicResponse.json()).toMatchObject({
      challengeDate: today, completedCount: 2, completion: null, nextResetAt: "2026-12-17T17:00:00.000Z",
      challenge: { slug: `${prefix}-expected` },
    });
    session.userId = learner;
    expect(await (await getChallenge()).json()).toMatchObject({ completedCount: 2, completion: { score: 1, total: 2 } });
  });

  it("withholds a challenge after content withdrawal and preserves its selection", async () => {
    await prisma.problem.update({ where: { id: expectedId }, data: { contentStatus: "NEEDS_REVIEW" } });
    try {
      expect(await getOrCreateDailyChallenge(today)).toBeNull();
      expect(await (await getChallenge()).json()).toMatchObject({ challenge: null, completedCount: 0, completion: null });
    } finally {
      await prisma.problem.update({ where: { id: expectedId }, data: { contentStatus: "PUBLISHED" } });
    }
  });

  it("authenticates goal updates, rejects invalid input and awards a reached goal once", async () => {
    const [learner] = userIds;
    const valid = { weeklyGoalDays: 3 };
    session.userId = null;
    expect((await updateGoal(requestGoal(valid))).status).toBe(401);
    session.userId = learner;
    session.validOrigin = false;
    expect((await updateGoal(requestGoal(valid))).status).toBe(403);
    session.validOrigin = true;
    for (const invalid of [2, 8, 3.5, "3"]) {
      expect((await updateGoal(requestGoal({ weeklyGoalDays: invalid }))).status).toBe(400);
    }
    expect((await updateGoal(requestGoal({ ...valid, userId: userIds[1] }))).status).toBe(400);

    await prisma.userStreak.create({ data: { userId: learner, lastActiveDate: today, currentStreak: 3, longestStreak: 3, totalActiveDays: 3 } });
    await prisma.userDailyActivity.createMany({ data: [0, 1, 2, 3].map((offset) => ({
      userId: learner, activityDate: shiftDate(monday, offset), totalUnits: offset === 1 ? 0 : 2, freezeUsed: offset === 1,
    })) });
    const updates = await Promise.all(Array.from({ length: 4 }, () => updateGoal(requestGoal(valid))));
    for (const response of updates) {
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        weeklyGoal: { targetDays: 3, completedDays: 3, achievedThisWeek: true, weeklyGoalsHit: 1 },
      });
    }
    expect(await (await updateGoal(requestGoal({ weeklyGoalDays: 7 }))).json()).toMatchObject({
      weeklyGoal: { completedDays: 3, targetDays: 7, achievedThisWeek: false, weeklyGoalsHit: 1 },
    });
    expect(await (await updateGoal(requestGoal(valid))).json()).toMatchObject({
      weeklyGoal: { completedDays: 3, achievedThisWeek: true, weeklyGoalsHit: 1 },
    });
    const streakResponse = await getStreak(new Request("http://localhost/api/streak?days=30"));
    expect(streakResponse.status).toBe(200);
    expect(await streakResponse.json()).toMatchObject({
      weeklyGoal: { targetDays: 3, days: expect.arrayContaining([{ activityDate: shiftDate(monday, 1), status: "frozen" }]) },
    });
    expect(await prisma.userStreak.findUnique({ where: { userId: userIds[1] } })).toBeNull();
  });

  it("automatically awards an additional goal after a new ISO week starts", async () => {
    const [learner] = userIds;
    try {
      for (const localDay of [21, 22, 23]) {
        vi.setSystemTime(new Date(Date.UTC(2026, 11, localDay, 4)));
        await recordDailyActivity(learner, "vocabulary");
      }
      const summary = await getUserStreakSummary(learner);
      expect(summary?.weeklyGoal).toMatchObject({ week: "2026-W52", completedDays: 3, weeklyGoalsHit: 2 });
    } finally {
      vi.setSystemTime(localThursday);
    }
  });

  it("credits the normal Gym submission path and preserves the completion on a replay", async () => {
    const userId = userIds[2];
    session.userId = userId;
    await expect(getOrCreateDailyChallenge("2026-02-30")).rejects.toBeInstanceOf(RangeError);
    const { questions } = await prisma.problem.update({
      where: { id: expectedId }, data: { estimatedMinutes: null }, include: { questions: true },
    });
    try {
      const body = {
        attemptId: randomUUID(), problemId: expectedId,
        questionSetVersion: practiceQuestionSetVersion(questions, getAuthSecret()), answers: { [questions[0].id]: "A" },
      };
      const request = () => new Request("http://localhost/api/submissions", {
        method: "POST", body: JSON.stringify(body),
      });
      const first = await submitGym(request());
      expect(first.status).toBe(200);
      const { submissionId } = await first.json();
      expect((await submitGym(request())).status).toBe(200);
      expect(await prisma.dailyChallengeCompletion.findUnique({
        where: { userId_challengeDate: { userId, challengeDate: today } },
      })).toMatchObject({ score: 1, total: 1, submissionId });
      expect(await prisma.dailyChallengeCompletion.count({ where: { userId, challengeDate: today } })).toBe(1);
    } finally {
      await prisma.problem.update({ where: { id: expectedId }, data: { estimatedMinutes: 12 } });
    }
  });
});
