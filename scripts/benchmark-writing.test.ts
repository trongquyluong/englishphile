import { describe, expect, it } from "vitest";
import { benchmarkWriting } from "./benchmark-writing";

const synthetic = {
  kind: "synthetic",
  items: (["paragraph", "essay", "letter", "story"] as const).map((genre, index) => ({
    genre, id: `synthetic-${index}`, group: `author-group-${index}`, split: "holdout", tolerance: 1,
    criteriaMax: { content: 10, language: 10 },
    reference: { content: 6, language: 7 },
    baseline: [{ content: 4, language: 7 }],
    upgraded: [{ content: 6, language: 8 }, { content: 7, language: 8 }],
    feedback: { upgraded: { followsTask: true, quotesAccurate: true, labelsAppropriate: false, actionable: true } },
  })),
};

describe("offline writing benchmark", () => {
  it("reports signed error, within-tolerance rates, repeat spread and separate feedback review", () => {
    expect(benchmarkWriting(synthetic)).toMatchObject({
      kind: "synthetic", holdoutN: 4,
      overall: {
        baseline: { normalized: { mae: 0.1, signedBias: -0.1 } },
        upgraded: {
          totalsByMaximum: { "20": { mae: 1, withinTolerance: 1, repeatedN: 4, meanRepeatRange: 1 } },
          feedback: { n: 4, actionable: 1, allFour: 0 },
        },
      },
      byGenre: { paragraph: expect.anything(), essay: expect.anything(), letter: expect.anything(), story: expect.anything() },
    });
  });

  it("rejects group overlap, invalid grades and teacher datasets without both independent scores", () => {
    expect(() => benchmarkWriting({ ...synthetic, items: [
      ...synthetic.items, { ...synthetic.items[0], id: "other-essay", split: "anchor" },
    ] })).toThrow(/overlapping/);
    expect(() => benchmarkWriting({ ...synthetic, kind: "teacher" })).toThrow(/independent ratings/);
    expect(() => benchmarkWriting({ ...synthetic, items: [{ ...synthetic.items[0], reference: { content: 11, language: 0 } }] })).toThrow(/maxima/);
  });
});
