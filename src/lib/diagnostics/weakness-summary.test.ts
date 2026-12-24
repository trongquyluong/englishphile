import { describe, expect, it } from "vitest";
import { attemptWindow, parseTimeRange, summarizeWeakness } from "./weakness-summary";
import type { TaskType } from "./classify-task-type";

function answers(key: TaskType, total: number, correct: number) {
  return Array.from({ length: total }, (_, index) => ({ key, correct: index < correct }));
}

describe("weakness summary", () => {
  it("shows sparse buckets but only ranks a group after five answers", () => {
    const attempts = [...answers("open_cloze", 4, 0), ...answers("word_formation", 5, 2)];
    const summary = summarizeWeakness(attempts, ["word_formation", "reading_other"]);
    expect(summary.buckets.map(({ key }) => key)).toEqual(["open_cloze", "word_formation", "reading_other"]);
    expect(summary).toMatchObject({
      weakestBucket: { key: "word_formation", attemptedCount: 5, correctCount: 2, accuracyPct: 40, activeMistakesCount: 1 },
      hasEnoughData: true, totalObjectiveAttempted: 9, totalActiveMistakes: 2,
    });
    expect(summary.buckets[2].accuracyPct).toBeNull();
    expect(summarizeWeakness(attempts.slice(0, 4), [])).toMatchObject({ weakestBucket: null, hasEnoughData: false });
    expect(summarizeWeakness([], [])).toEqual({
      buckets: [], weakestBucket: null, hasEnoughData: false, totalObjectiveAttempted: 0, totalActiveMistakes: 0,
    });
  });

  it("breaks accuracy ties by open mistakes and then by number of answers", () => {
    const attempts = [
      ...answers("word_formation", 5, 2), ...answers("open_cloze", 10, 4), ...answers("guided_cloze", 15, 6),
    ];
    expect(summarizeWeakness(attempts, ["word_formation"]).weakestBucket?.key).toBe("word_formation");
    expect(summarizeWeakness(attempts, ["open_cloze", "guided_cloze"]).weakestBucket?.key).toBe("guided_cloze");
    expect(summarizeWeakness(attempts, []).buckets.map(bucket => bucket.key)).toEqual(["guided_cloze", "open_cloze", "word_formation"]);
  });
});

describe("attempt window", () => {
  it("uses an inclusive rolling 30 days and leaves older attempts available under all", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const cutoff = new Date("2026-11-24T12:00:00Z");
    const history = [new Date(cutoff.getTime() - 1), cutoff, now, new Date(now.getTime() + 1)];
    const within = ({ gte, lte }: ReturnType<typeof attemptWindow>) => history.filter(date => (!gte || date >= gte) && date <= lte);
    expect(within(attemptWindow("30d", now))).toEqual([cutoff, now]);
    expect(within(attemptWindow("all", now))).toEqual(history.slice(0, 3));
    expect(parseTimeRange("30d")).toBe("30d");
    expect(parseTimeRange(["30d"])).toBe("all");
  });
});
