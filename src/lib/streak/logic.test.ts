import { describe, expect, it } from "vitest";
import { applyActiveDay, dateInVietnam, effectiveStreak, emptyStreak, isoWeekForDate, nextStreakMilestone, vietnamMidnight } from "./logic";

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
