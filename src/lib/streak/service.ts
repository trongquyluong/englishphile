import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { gymMockAttemptPrefix, isGymMockAttempt } from "@/lib/timed-mock/attempt-scope";
import {
  applyActiveDay, dateInVietnam, DEFAULT_ACTIVITY_DAYS, DEFAULT_WEEKLY_GOAL_DAYS, effectiveStreak,
  emptyActivityDay, emptyStreak, evaluateWeeklyGoal, isWeeklyGoalDays, isoWeekForDate,
  MAX_ACTIVITY_DAYS, MIN_ACTIVITY_DAYS, nextStreakMilestone, refillWeeklyFreeze, shiftDate, vietnamMidnight, weekStart,
  type ActivityDay, type StreakState, type StreakSummary, type WeeklyGoalState,
} from "./logic";

type Transaction = Prisma.TransactionClient;
type StoredStreak = StreakState & WeeklyGoalState;
const activityCounters = {
  gym: "gymCount", vocabulary: "vocabSessions", contest: "contestCount", writing: "writingCount",
} as const;
export type ActivitySource = keyof typeof activityCounters;
type SubmissionSource = Exclude<ActivitySource, "vocabulary">;

const gymSubmissionWhere = {
  assignmentProblemSubmissions: { none: {} },
} satisfies Prisma.SubmissionWhereInput;
const daySelect = {
  activityDate: true, gymCount: true, vocabSessions: true, contestCount: true,
  writingCount: true, totalUnits: true, freezeUsed: true,
} satisfies Prisma.UserDailyActivitySelect;
const streakSelect = {
  currentStreak: true, longestStreak: true, totalActiveDays: true, lastActiveDate: true,
  freezeRemaining: true, freezeCap: true, lastFreezeGrantWeek: true,
  weeklyGoalDays: true, weeklyGoalsHit: true, lastWeeklyGoalAwardedWeek: true,
} satisfies Prisma.UserStreakSelect;

function withStreakTransaction<T>(userId: string, run: (tx: Transaction) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    // Serialize backfill, reads and updates for this user across app instances.
    const key = `user-streak:${userId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
    return run(tx);
  }, { isolationLevel: "ReadCommitted", maxWait: 750, timeout: 4_000 });
}

async function loadOrBackfill(tx: Transaction, userId: string, today: string): Promise<StoredStreak> {
  const saved = await tx.userStreak.findUnique({ where: { userId }, select: streakSelect });
  if (saved) return saved;

  const range = { gte: vietnamMidnight(shiftDate(today, -89)), lt: vietnamMidnight(shiftDate(today, 1)) };
  const [gym, contests, mocks, writing] = await Promise.all([
    tx.submission.findMany({ where: { userId, createdAt: range, ...gymSubmissionWhere }, select: { createdAt: true } }),
    tx.contestAttempt.findMany({ where: { userId, submittedAt: range }, select: { submittedAt: true } }),
    tx.timedMockAttempt.findMany({ where: { userId, submittedAt: range }, select: { id: true, submittedAt: true } }),
    tx.writingSubmission.findMany({ where: { userId, createdAt: range }, select: { createdAt: true } }),
  ]);
  const days = new Map<string, ActivityDay>();
  function add(source: SubmissionSource, at: Date | null) {
    if (!at) return;
    const date = dateInVietnam(at);
    const day = days.get(date) ?? emptyActivityDay(date);
    day[activityCounters[source]]++;
    day.totalUnits++;
    days.set(date, day);
  }
  for (const row of gym) add("gym", row.createdAt);
  for (const row of contests) add("contest", row.submittedAt);
  for (const row of mocks) add(isGymMockAttempt(row.id) ? "gym" : "contest", row.submittedAt);
  for (const row of writing) add("writing", row.createdAt);

  let state = emptyStreak();
  for (const date of [...days.keys()].sort()) {
    const next = applyActiveDay(state, date);
    state = next.state;
    for (const frozen of next.frozenDates) days.set(frozen, { ...emptyActivityDay(frozen), freezeUsed: true });
  }
  const streak = await tx.userStreak.create({
    data: { userId, ...state, weeklyGoalDays: DEFAULT_WEEKLY_GOAL_DAYS }, select: streakSelect,
  });
  if (days.size) {
    await tx.userDailyActivity.createMany({ data: [...days.values()].map((day) => ({ userId, ...day })) });
  }
  return streak;
}

function currentWeekRows(tx: Transaction, userId: string, today: string) {
  return tx.userDailyActivity.findMany({
    where: { userId, activityDate: { gte: weekStart(today), lte: today } },
    select: { activityDate: true, totalUnits: true, freezeUsed: true },
  });
}

async function syncWeeklyGoal(
  tx: Transaction,
  userId: string,
  state: WeeklyGoalState,
  today: string,
  rows: readonly Pick<ActivityDay, "activityDate" | "totalUnits" | "freezeUsed">[],
  targetDays = state.weeklyGoalDays,
) {
  const { weeklyGoal, awardWeek } = evaluateWeeklyGoal(today, rows, state, targetDays);
  if (awardWeek || targetDays !== state.weeklyGoalDays) {
    await tx.userStreak.update({
      where: { userId },
      data: {
        weeklyGoalDays: targetDays,
        ...(awardWeek ? { weeklyGoalsHit: { increment: 1 }, lastWeeklyGoalAwardedWeek: awardWeek } : {}),
      },
    });
  }
  return weeklyGoal;
}

async function submittedCount(tx: Transaction, userId: string, source: SubmissionSource, date: string) {
  const range = { gte: vietnamMidnight(date), lt: vietnamMidnight(shiftDate(date, 1)) };
  if (source === "gym") {
    const [problems, projected] = await Promise.all([
      tx.submission.count({ where: { userId, createdAt: range, ...gymSubmissionWhere } }),
      tx.timedMockAttempt.count({ where: { userId, submittedAt: range, id: { startsWith: gymMockAttemptPrefix } } }),
    ]);
    return problems + projected;
  }
  if (source === "writing") return tx.writingSubmission.count({ where: { userId, createdAt: range } });
  const [contests, mocks] = await Promise.all([
    tx.contestAttempt.count({ where: { userId, submittedAt: range } }),
    tx.timedMockAttempt.count({ where: { userId, submittedAt: range, NOT: { id: { startsWith: gymMockAttemptPrefix } } } }),
  ]);
  return contests + mocks;
}

async function applyLateDay(tx: Transaction, userId: string, state: StreakState, replacedFreeze: boolean) {
  // A timed attempt can settle after a newer activity. Recount runs from their
  // existing freeze markers so late arrivals never advance the calendar backwards.
  const days = await tx.userDailyActivity.findMany({
    where: { userId }, orderBy: { activityDate: "asc" },
    select: { activityDate: true, totalUnits: true, freezeUsed: true },
  });
  let previousDate: string | null = null;
  let currentStreak = 0;
  let longestStreak = state.longestStreak;
  for (const day of days) {
    if (!day.totalUnits && !day.freezeUsed) continue;
    if (previousDate !== shiftDate(day.activityDate, -1)) currentStreak = 0;
    if (day.totalUnits) currentStreak++;
    longestStreak = Math.max(longestStreak, currentStreak);
    previousDate = day.activityDate;
  }
  return {
    ...state, currentStreak, longestStreak, totalActiveDays: state.totalActiveDays + 1,
    freezeRemaining: Math.min(state.freezeCap, state.freezeRemaining + Number(replacedFreeze)),
  };
}

export async function recordDailyActivity(userId: string, source: ActivitySource, at = new Date()): Promise<void> {
  const date = dateInVietnam(at);
  await withStreakTransaction(userId, async (tx) => {
    const today = dateInVietnam(new Date());
    const state = await loadOrBackfill(tx, userId, today);
    const where = { userId_activityDate: { userId, activityDate: date } };
    const saved = await tx.userDailyActivity.findUnique({ where, select: daySelect });
    const previous = saved ?? emptyActivityDay(date);
    const counter = activityCounters[source];
    // The submission table is authoritative. This covers replayed requests,
    // simultaneous submits, and the submission already included in first backfill.
    const count = source === "vocabulary" ? previous.vocabSessions + 1 : await submittedCount(tx, userId, source, date);
    if (count > previous[counter]) {
      const day = {
        ...previous, [counter]: count, totalUnits: previous.totalUnits + count - previous[counter], freezeUsed: false,
      };
      await tx.userDailyActivity.upsert({ where, create: { userId, ...day }, update: day });
      if (previous.totalUnits === 0) {
        const next = applyActiveDay(state, date);
        const updated = next.state === state ? await applyLateDay(tx, userId, state, previous.freezeUsed) : next.state;
        if (next.frozenDates.length) {
          await tx.userDailyActivity.createMany({
            data: next.frozenDates.map((activityDate) => ({ userId, activityDate, freezeUsed: true })),
          });
        }
        await tx.userStreak.update({ where: { userId }, data: updated });
      }
    }
    if (state.lastWeeklyGoalAwardedWeek !== isoWeekForDate(today)) {
      await syncWeeklyGoal(tx, userId, state, today, await currentWeekRows(tx, userId, today));
    }
  });
}

export async function recordSubmissionActivity(userId: string, source: SubmissionSource, at: Date | null | undefined) {
  if (!at) return;
  try {
    await recordDailyActivity(userId, source, at);
  } catch {
    // The submission has committed. Activity is supplementary.
    console.warn("SUBMISSION_ACTIVITY_UNAVAILABLE");
  }
}

export async function getUserStreakSummary(userId: string, days = DEFAULT_ACTIVITY_DAYS): Promise<StreakSummary | null> {
  const windowDays = Number.isInteger(days) ? Math.min(MAX_ACTIVITY_DAYS, Math.max(MIN_ACTIVITY_DAYS, days)) : DEFAULT_ACTIVITY_DAYS;
  try {
    return await withStreakTransaction(userId, async (tx) => {
      const today = dateInVietnam(new Date());
      const start = shiftDate(today, 1 - windowDays);
      const { weeklyGoalDays, weeklyGoalsHit, lastWeeklyGoalAwardedWeek, ...saved } = await loadOrBackfill(tx, userId, today);
      const refilled = refillWeeklyFreeze(saved, today);
      if (refilled !== saved) {
        const { freezeRemaining, lastFreezeGrantWeek } = refilled;
        await tx.userStreak.update({ where: { userId }, data: { freezeRemaining, lastFreezeGrantWeek } });
      }
      const { state, frozenDates } = effectiveStreak(refilled, today);
      const rows = await tx.userDailyActivity.findMany({
        where: { userId, activityDate: { gte: start, lte: today } }, select: daySelect,
      });
      const byDate = new Map(rows.map((row) => [row.activityDate, row]));
      const frozen = new Set(frozenDates);
      const activity = Array.from({ length: windowDays }, (_, index) => {
        const date = shiftDate(start, index);
        return byDate.get(date) ?? { ...emptyActivityDay(date), freezeUsed: frozen.has(date) };
      });
      const weeklyGoal = await syncWeeklyGoal(tx, userId, { weeklyGoalDays, weeklyGoalsHit, lastWeeklyGoalAwardedWeek }, today, activity);
      return {
        ...state, today,
        activeToday: state.lastActiveDate === today,
        nextMilestone: nextStreakMilestone(state.currentStreak),
        days: activity,
        weeklyGoal,
      };
    });
  } catch {
    return null;
  }
}

export async function updateWeeklyGoalDays(userId: string, days: number) {
  if (!isWeeklyGoalDays(days)) throw new RangeError("Weekly goal must be between 3 and 7 days");
  return withStreakTransaction(userId, async (tx) => {
    const today = dateInVietnam(new Date());
    const state = await loadOrBackfill(tx, userId, today);
    const weekRows = await currentWeekRows(tx, userId, today);
    const { frozenDates } = effectiveStreak(state, today);
    const rows = [...weekRows, ...frozenDates.map((date) => ({ ...emptyActivityDay(date), freezeUsed: true }))];
    return syncWeeklyGoal(tx, userId, state, today, rows, days);
  });
}
