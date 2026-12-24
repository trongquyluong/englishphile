import { describe, expect, it } from "vitest";
import { drillProgress } from "./srs";

describe("mistake review schedule", () => {
  const submitted = new Date("2026-12-24T23:59:59.000Z");

  it("resets a streak after a mistake and schedules the next day", () => {
    expect(drillProgress(false, 1, submitted)).toEqual({
      status: "ACTIVE", correctStreak: 0, nextReviewAt: new Date("2026-12-25T23:59:59.000Z"),
    });
  });

  it("waits three days after the first correct answer and masters after the second", () => {
    expect(drillProgress(true, 0, submitted)).toEqual({
      status: "ACTIVE", correctStreak: 1, nextReviewAt: new Date("2026-12-27T23:59:59.000Z"),
    });
    expect(drillProgress(true, 1, submitted)).toEqual({ status: "MASTERED", correctStreak: 2, nextReviewAt: submitted });
  });
});
