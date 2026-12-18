export const STREAK_TIME_ZONE = "Asia/Ho_Chi_Minh";
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 180, 365] as const;
export const DEFAULT_ACTIVITY_DAYS = 112;
export const MIN_ACTIVITY_DAYS = 30;
export const MAX_ACTIVITY_DAYS = 365;
export const STREAK_ACTIVITY_EVENT = "englishphile-streak-activity";
export const WEEKLY_GOAL_OPTIONS = [3, 4, 5, 6, 7] as const;
export const DEFAULT_WEEKLY_GOAL_DAYS = 5;
const dayMs = 86_400_000;

const localDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: STREAK_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});

export type StreakState = {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  lastActiveDate: string | null;
  freezeRemaining: number;
  freezeCap: number;
  lastFreezeGrantWeek: string | null;
};

export type ActivityDay = {
  activityDate: string;
  gymCount: number;
  vocabSessions: number;
  contestCount: number;
  writingCount: number;
  totalUnits: number;
  freezeUsed: boolean;
};

export type StreakSummary = StreakState & {
  today: string;
  activeToday: boolean;
  nextMilestone: (typeof STREAK_MILESTONES)[number] | null;
  days: ActivityDay[];
  weeklyGoal: WeeklyGoal;
};

export type WeeklyGoalState = {
  weeklyGoalDays: number;
  weeklyGoalsHit: number;
  lastWeeklyGoalAwardedWeek: string | null;
};

export type WeeklyGoal = {
  week: string;
  targetDays: number;
  completedDays: number;
  achievedThisWeek: boolean;
  weeklyGoalsHit: number;
  days: { activityDate: string; status: "active" | "frozen" | "empty" | "future" }[];
};

export function dateInVietnam(at: Date): string {
  const parts = localDateFormatter.formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function vietnamMidnight(date: string): Date {
  return new Date(`${date}T00:00:00+07:00`);
}

function dateNumber(date: string) {
  return Date.parse(`${date}T00:00:00Z`);
}

export function shiftDate(date: string, days: number): string {
  return new Date(dateNumber(date) + days * dayMs).toISOString().slice(0, 10);
}

export function weekday(date: string): number {
  return (new Date(dateNumber(date)).getUTCDay() + 6) % 7;
}

export function isoWeekForDate(date: string): string {
  const thursday = new Date(dateNumber(date) + (3 - weekday(date)) * dayMs);
  const year = thursday.getUTCFullYear();
  const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / dayMs + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function weekStart(date: string): string {
  return shiftDate(date, -weekday(date));
}

export function isWeeklyGoalDays(days: unknown): days is (typeof WEEKLY_GOAL_OPTIONS)[number] {
  return WEEKLY_GOAL_OPTIONS.some((option) => option === days);
}

export function evaluateWeeklyGoal(
  today: string,
  activity: readonly Pick<ActivityDay, "activityDate" | "totalUnits" | "freezeUsed">[],
  state: WeeklyGoalState,
  targetDays = state.weeklyGoalDays,
): { weeklyGoal: WeeklyGoal; awardWeek: string | null } {
  const week = isoWeekForDate(today);
  const monday = weekStart(today);
  const byDate = new Map(activity.map((day) => [day.activityDate, day]));
  const days: WeeklyGoal["days"] = Array.from({ length: 7 }, (_, index) => {
    const activityDate = shiftDate(monday, index);
    const day = byDate.get(activityDate);
    if (activityDate > today) return { activityDate, status: "future" };
    if (day && day.totalUnits > 0) return { activityDate, status: "active" };
    return { activityDate, status: day?.freezeUsed ? "frozen" : "empty" };
  });
  const completedDays = days.filter(({ status }) => status === "active").length;
  const achievedThisWeek = completedDays >= targetDays;
  const awardWeek = achievedThisWeek && state.lastWeeklyGoalAwardedWeek !== week ? week : null;
  return {
    awardWeek,
    weeklyGoal: { week, targetDays, completedDays, achievedThisWeek, weeklyGoalsHit: state.weeklyGoalsHit + Number(!!awardWeek), days },
  };
}

export function emptyStreak(): StreakState {
  return {
    currentStreak: 0, longestStreak: 0, totalActiveDays: 0, lastActiveDate: null,
    freezeRemaining: 2, freezeCap: 2, lastFreezeGrantWeek: null,
  };
}

export function emptyActivityDay(activityDate: string): ActivityDay {
  return { activityDate, gymCount: 0, vocabSessions: 0, contestCount: 0, writingCount: 0, totalUnits: 0, freezeUsed: false };
}

export function refillWeeklyFreeze(state: StreakState, date: string): StreakState {
  const week = isoWeekForDate(date);
  if (state.lastFreezeGrantWeek && week <= state.lastFreezeGrantWeek) return state;
  return {
    ...state,
    freezeRemaining: Math.min(state.freezeCap, state.freezeRemaining + 1),
    lastFreezeGrantWeek: week,
  };
}

export function effectiveStreak(state: StreakState, date: string) {
  const refilled = refillWeeklyFreeze(state, date);
  // Today is still open. A freeze can only cover a completed calendar day.
  const missedDays = state.lastActiveDate
    ? Math.max(0, (dateNumber(date) - dateNumber(state.lastActiveDate)) / dayMs - 1)
    : 0;
  if (missedDays > refilled.freezeRemaining) {
    return { state: { ...refilled, currentStreak: 0 }, frozenDates: [] };
  }
  const frozenDates = Array.from({ length: missedDays }, (_, index) => shiftDate(date, index - missedDays));
  return {
    state: { ...refilled, freezeRemaining: refilled.freezeRemaining - missedDays },
    frozenDates,
  };
}

export function applyActiveDay(previous: StreakState, date: string) {
  if (previous.lastActiveDate && date <= previous.lastActiveDate) {
    return { state: previous, frozenDates: [] };
  }
  const { state, frozenDates } = effectiveStreak(previous, date);
  const currentStreak = state.currentStreak + 1;
  return {
    state: {
      ...state,
      currentStreak,
      longestStreak: Math.max(state.longestStreak, currentStreak),
      totalActiveDays: state.totalActiveDays + 1,
      lastActiveDate: date,
    },
    frozenDates,
  };
}

export function nextStreakMilestone(streak: number): StreakSummary["nextMilestone"] {
  return STREAK_MILESTONES.find((milestone) => milestone > streak) ?? null;
}
