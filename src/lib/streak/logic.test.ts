import { describe, expect, it } from "vitest";
import {
  applyActiveDay, dateInVietnam, effectiveStreak, emptyStreak, evaluateWeeklyGoal, isWeeklyGoalDays,
  isoWeekForDate, nextStreakMilestone, vietnamMidnight,
} from "./logic";

describe("Vietnam activity calendar", () => {
  it("changes date and ISO week at midnight in Vietnam", () => {
    const before = dateInVietnam(new Date("2026-12-20T16:59:00Z"));
    const after = dateInVietnam(new Date("2026-12-20T17:01:00Z"));
    expect([before, after]).toEqual(["2026-12-20", "2026-12-21"]);
    expect([isoWeekForDate(before), isoWeekForDate(after)]).toEqual(["2026-W51", "2026-W52"]);
    expect(vietnamMidnight(after).toISOString()).toBe("2026-12-20T17:00:00.000Z");
  });

  it("uses the ISO week year across New Year's Day", () => {
    expect(isoWeekForDate("2026-01-01")).toBe("2026-W01");
    expect(isoWeekForDate("2027-01-03")).toBe("2026-W53");
    expect(isoWeekForDate("2027-01-04")).toBe("2027-W01");
  });
});

describe("weekly study goal", () => {
  const state = { weeklyGoalDays: 5, weeklyGoalsHit: 2, lastWeeklyGoalAwardedWeek: "2026-W50" };
  const activity = [
    { activityDate: "2026-12-13", totalUnits: 1, freezeUsed: false },
    { activityDate: "2026-12-14", totalUnits: 3, freezeUsed: false },
    { activityDate: "2026-12-15", totalUnits: 0, freezeUsed: true },
    { activityDate: "2026-12-16", totalUnits: 1, freezeUsed: false },
    { activityDate: "2026-12-17", totalUnits: 1, freezeUsed: false },
  ];

  it("counts only the current Monday–Sunday week at the Vietnam boundary", () => {
    const sunday = dateInVietnam(new Date("2026-12-20T16:59:59Z"));
    const monday = dateInVietnam(new Date("2026-12-20T17:00:00Z"));
    expect(evaluateWeeklyGoal(sunday, activity, state).weeklyGoal).toMatchObject({ week: "2026-W51", completedDays: 3 });
    const next = evaluateWeeklyGoal(monday, activity, state).weeklyGoal;
    expect(next).toMatchObject({ week: "2026-W52", completedDays: 0 });
    expect(next.days[0]).toEqual({ activityDate: "2026-12-21", status: "empty" });
    expect(next.days[6]).toEqual({ activityDate: "2026-12-27", status: "future" });
  });

  it("lists frozen, future and inactive days without adding them to progress", () => {
    const { weeklyGoal } = evaluateWeeklyGoal("2026-12-18", activity, state);
    expect(weeklyGoal.completedDays).toBe(3);
    expect(weeklyGoal.days.map(({ status }) => status)).toEqual([
      "active", "frozen", "active", "active", "empty", "future", "future",
    ]);
  });

  it("awards exactly once when a goal changes midweek and can award again the following week", () => {
    const today = "2026-12-17";
    expect(evaluateWeeklyGoal(today, activity, state).awardWeek).toBeNull();
    const first = evaluateWeeklyGoal(today, activity, state, 3);
    expect(first).toMatchObject({ awardWeek: "2026-W51", weeklyGoal: { targetDays: 3, weeklyGoalsHit: 3, achievedThisWeek: true } });
    const awarded = { ...state, weeklyGoalsHit: 3, lastWeeklyGoalAwardedWeek: first.awardWeek };
    expect(evaluateWeeklyGoal(today, activity, awarded, 7)).toMatchObject({
      awardWeek: null, weeklyGoal: { targetDays: 7, weeklyGoalsHit: 3, achievedThisWeek: false },
    });
    expect(evaluateWeeklyGoal(today, activity, awarded, 3)).toMatchObject({
      awardWeek: null, weeklyGoal: { targetDays: 3, weeklyGoalsHit: 3, achievedThisWeek: true },
    });
    const newWeek = [21, 22, 23].map((day) => ({ activityDate: `2026-12-${day}`, totalUnits: 1, freezeUsed: false }));
    expect(evaluateWeeklyGoal("2026-12-23", newWeek, awarded, 3)).toMatchObject({
      awardWeek: "2026-W52", weeklyGoal: { weeklyGoalsHit: 4, achievedThisWeek: true },
    });
  });

  it("accepts only integer targets from 3 to 7", () => {
    expect([2, 3, 3.5, 7, 8, "5", null].map(isWeeklyGoalDays)).toEqual([false, true, false, true, false, false, false]);
  });
});

describe("unified daily streak", () => {
  it("counts one active day across multiple sources on the same day", () => {
    const first = applyActiveDay(emptyStreak(), "2026-12-15").state;
    const second = applyActiveDay(first, "2026-12-15").state;
    expect(second).toBe(first);
    expect(second).toMatchObject({ currentStreak: 1, totalActiveDays: 1, longestStreak: 1, freezeRemaining: 2 });
  });

  it("extends consecutive days and keeps today open until the next midnight", () => {
    const first = applyActiveDay(emptyStreak(), "2026-12-15").state;
    const second = applyActiveDay(first, "2026-12-16").state;
    const third = applyActiveDay(second, "2026-12-17").state;
    expect(third).toMatchObject({ currentStreak: 3, longestStreak: 3, totalActiveDays: 3 });
    expect(effectiveStreak(third, "2026-12-18")).toEqual({ state: third, frozenDates: [] });
  });

  it("spends one freeze on one missed day while counting only active days", () => {
    const first = applyActiveDay(emptyStreak(), "2026-12-15").state;
    const date = "2026-12-17";
    expect(effectiveStreak(first, date)).toMatchObject({
      state: { currentStreak: 1, totalActiveDays: 1, freezeRemaining: 1 },
      frozenDates: ["2026-12-16"],
    });
    expect(applyActiveDay(first, date)).toMatchObject({
      state: { currentStreak: 2, longestStreak: 2, totalActiveDays: 2, freezeRemaining: 1 },
      frozenDates: ["2026-12-16"],
    });
  });

  it("resets after two missed days with one freeze and retains the longest streak", () => {
    const first = applyActiveDay(emptyStreak(), "2026-12-14").state;
    const second = applyActiveDay(first, "2026-12-16").state;
    const date = "2026-12-19";
    expect(effectiveStreak(second, date)).toMatchObject({
      state: { currentStreak: 0, longestStreak: 2, freezeRemaining: 1 }, frozenDates: [],
    });
    expect(applyActiveDay(second, date)).toMatchObject({
      state: { currentStreak: 1, longestStreak: 2, totalActiveDays: 3, freezeRemaining: 1 }, frozenDates: [],
    });
  });

  it("uses both freezes when two missed days can be covered", () => {
    const first = applyActiveDay(emptyStreak(), "2026-12-14").state;
    expect(applyActiveDay(first, "2026-12-17")).toMatchObject({
      state: { currentStreak: 2, freezeRemaining: 0, totalActiveDays: 2 },
      frozenDates: ["2026-12-15", "2026-12-16"],
    });
  });

  it("grants one freeze on a new local week, with no repeat and a cap of two", () => {
    const state = { ...emptyStreak(), freezeRemaining: 0, lastFreezeGrantWeek: "2026-W51" };
    const monday = effectiveStreak(state, "2026-12-21").state;
    expect(monday).toMatchObject({ freezeRemaining: 1, lastFreezeGrantWeek: "2026-W52" });
    expect(effectiveStreak(monday, "2026-12-27").state.freezeRemaining).toBe(1);
    const nextYear = effectiveStreak(monday, "2027-01-04").state;
    expect(nextYear).toMatchObject({ freezeRemaining: 2, lastFreezeGrantWeek: "2027-W01" });
    expect(effectiveStreak(nextYear, "2027-01-11").state.freezeRemaining).toBe(2);
    expect(effectiveStreak({ ...state, lastFreezeGrantWeek: "2026-W47" }, "2026-12-21").state.freezeRemaining).toBe(1);
  });

  it("selects the first milestone strictly above the effective streak", () => {
    expect([0, 3, 7, 14, 30, 60, 100, 180, 365, 400].map(nextStreakMilestone))
      .toEqual([3, 7, 14, 30, 60, 100, 180, 365, null, null]);
  });
});
