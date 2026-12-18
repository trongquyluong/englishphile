import { describe, expect, it } from "vitest";
import {
  evaluateContestPersonalBest, getMasteryProgress, selectFocusSkills,
  type ContestRecordAttempt,
} from "./logic";

describe("skill mastery", () => {
  it.each([
    [0, null, "unstarted"],
    [4, 0.8, "learning"],
    [5, 0.59, "learning"],
    [5, 0.60, "practicing"],
    [14, 0.80, "practicing"],
    [15, 0.79, "practicing"],
    [15, 0.80, "mastered"],
  ])("places %s attempts at %s accuracy in %s", (attempted, accuracy, tier) => {
    expect(getMasteryProgress(attempted, accuracy)).toMatchObject({ tier });
  });

  it("reaches 100% only when both mastery thresholds are met", () => {
    expect(getMasteryProgress(0, null)).toMatchObject({ progressPercent: 0, nextGoalText: "Làm câu đầu tiên" });
    expect(getMasteryProgress(4, 1).progressPercent).toBe(26);
    expect(getMasteryProgress(15, 0.79).progressPercent).toBeLessThan(100);
    expect(getMasteryProgress(90, 1)).toMatchObject({ progressPercent: 100, nextGoalText: "Duy trì độ chính xác từ 80%" });
  });

  it("handles missing and invalid historical accuracy without a non-finite progress value", () => {
    expect(getMasteryProgress(0, 1)).toMatchObject({ accuracy: null, progressPercent: 0, tier: "unstarted" });
    expect(getMasteryProgress(8, Number.NaN)).toMatchObject({ accuracy: null, progressPercent: 0, tier: "learning" });
  });

  it("selects up to three practiced skills by lowest accuracy, then highest volume", () => {
    const skills = [
      { id: "practicing", ...getMasteryProgress(5, 0.6) },
      { id: "unstarted", ...getMasteryProgress(0, null) },
      { id: "less-practiced", ...getMasteryProgress(2, 0.35) },
      { id: "mastered", ...getMasteryProgress(18, 0.9) },
      { id: "more-practiced", ...getMasteryProgress(12, 0.35) },
      { id: "lowest-accuracy", ...getMasteryProgress(1, 0.2) },
    ];
    expect(selectFocusSkills(skills).map(({ id }) => id)).toEqual(["lowest-accuracy", "more-practiced", "less-practiced"]);
    expect(skills[0].id).toBe("practicing");
  });
});

function result(id: string, score: number, total = 100): ContestRecordAttempt {
  return { id, score, total };
}

describe("contest personal best", () => {
  it("tracks the first valid score without awarding a badge", () => {
    expect(evaluateContestPersonalBest([result("first", 70)], "first")).toEqual({
      eligible: false, isNewRecord: false, isTiedBest: false,
      bestRatio: 0.7, previousBestRatio: null, deltaPercentagePoints: null,
    });
  });

  it("compares ratios at submission time and reports a gain in percentage points", () => {
    const attempts = [result("first", 7, 10), result("record", 42, 50), result("later", 100)];
    const record = evaluateContestPersonalBest(attempts, "record");
    expect(record).toMatchObject({ eligible: true, isNewRecord: true, isTiedBest: false, bestRatio: 0.84, previousBestRatio: 0.7 });
    expect(record.deltaPercentagePoints).toBeCloseTo(14);
  });

  it("treats scores within 1e-4 as ties", () => {
    for (const score of [79.99, 80, 80.01]) {
      expect(evaluateContestPersonalBest([result("first", 80), result("current", score)], "current")).toMatchObject({
        eligible: true, isNewRecord: false, isTiedBest: true, deltaPercentagePoints: 0,
      });
    }
  });

  it("keeps the prior record when the new score is lower", () => {
    const lower = evaluateContestPersonalBest([result("best", 82), result("current", 72)], "current");
    expect(lower).toMatchObject({ eligible: true, isNewRecord: false, isTiedBest: false, bestRatio: 0.82, previousBestRatio: 0.82 });
    expect(lower.deltaPercentagePoints).toBeCloseTo(-10);
  });

  it("ignores zero denominators, invalid scores and legacy totals", () => {
    const legacy = { ...result("legacy", 99), hasLegacyContestTotal: true };
    const attempts = [legacy, result("zero", 0, 0), result("negative", 3, -1), result("overflow", 101), result("current", 72)];
    expect(evaluateContestPersonalBest(attempts, "current")).toMatchObject({ eligible: false, bestRatio: 0.72, previousBestRatio: null });
    for (const id of ["legacy", "zero", "missing"]) {
      expect(evaluateContestPersonalBest(attempts, id).eligible).toBe(false);
    }
    expect(evaluateContestPersonalBest([...attempts, result("valid", 80)], "valid").previousBestRatio).toBe(0.72);
  });
});
