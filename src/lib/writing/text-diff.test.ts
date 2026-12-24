import { describe, expect, it } from "vitest";
import { computeRevisionDelta, computeWordDiff, type RevisionScore } from "./text-diff";

describe("word diff", () => {
  it("keeps spaces and paragraph breaks while replacing words", () => {
    expect(computeWordDiff("A basic plan.\r\n\r\nA result.", "A detailed plan.\n\nA result.")).toEqual([
      { type: "equal", text: "A " },
      { type: "removed", text: "basic" },
      { type: "added", text: "detailed" },
      { type: "equal", text: " plan.\n\nA result." },
    ]);
    expect(computeWordDiff("", "")).toEqual([]);
    expect(computeWordDiff("", " New.  ")).toEqual([{ type: "added", text: " New.  " }]);
  });

  it("reconstructs both essays and keeps common edges on oversized rewrites", () => {
    const before = "Start " + "word ".repeat(5_000) + "end";
    const after = "Start " + "new ".repeat(5_000) + "end";
    const result = computeWordDiff(before, after);
    expect(result.length).toBe(4);
    expect(result.filter(token => token.type !== "added").map(token => token.text).join("")).toBe(before);
    expect(result.filter(token => token.type !== "removed").map(token => token.text).join("")).toBe(after);
  });
});

describe("writing revision delta", () => {
  const before: RevisionScore = {
    totalScore: 8.4, maxScore: 10, essayText: "A local project.",
    criteria: [{ id: "content", label: "Nội dung", score: 4.4, maxScore: 5 }, { id: "grammar", label: "Ngữ pháp", score: 4, maxScore: 5 }],
  };
  const after: RevisionScore = {
    totalScore: 8.8, maxScore: 10, essayText: "A well documented local project.",
    criteria: [{ id: "grammar", label: "Ngữ pháp", score: 3.8, maxScore: 5 }, { id: "content", label: "Nội dung", score: 5, maxScore: 5 }],
  };

  it("joins criteria by ID and handles signed point and word counts", () => {
    expect(computeRevisionDelta(before, after)).toMatchObject({
      totalScoreDelta: 0.4, wordCountDelta: 2, beforeWords: 3, afterWords: 5,
      criteria: [{ id: "grammar", delta: -0.2 }, { id: "content", delta: 0.6 }],
    });
  });

  it("withholds the total delta and mismatched rows if the rubric changed", () => {
    expect(computeRevisionDelta(before, { ...after, maxScore: 12, criteria: [
      { ...after.criteria[0], maxScore: 7 }, after.criteria[1],
    ] })).toMatchObject({ totalScoreDelta: null, criteria: [{ id: "content", delta: 0.6 }] });
  });
});
