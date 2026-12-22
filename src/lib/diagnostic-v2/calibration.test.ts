import { expect, it } from "vitest";
import { calibrationInput, calibrationReport } from "./calibration";

const observation = {
  sample: "fake-1", split: "holdout", skill: "READING", version: "v2.1", path: "LOW",
  reference: "A2", lower: "A1", upper: "A2",
};
it("separates holdout, suppresses sparse statistics and labels synthetic data", () => {
  const data = calibrationInput.parse({ synthetic: true, referenceMethod: "synthetic fixture", minimumCellN: 10, rows: [observation] });
  const result = calibrationReport(data);
  expect(result.synthetic).toBe(true);
  const holdout = result.forms.find(report => report.split === "holdout")!;
  expect(holdout.referenceComparison.range).toEqual({ n: 1, referenceCovered: null });
  expect(holdout.boundaries[0]).toMatchObject({ n: 1, undecided: 1, belowMinimum: true });
  expect(holdout.levels.at(-1)).toMatchObject({ level: "C2", reference: 0, belowMinimum: true });
});
it("rejects cross-split learners and non-adjacent ranges", () => {
  const base = { synthetic: true, referenceMethod: "synthetic fixture", minimumCellN: 10 };
  expect(calibrationInput.safeParse({ ...base, rows: [observation, { ...observation, split: "calibration" }] }).success).toBe(false);
  expect(calibrationInput.safeParse({ ...base, rows: [{ ...observation, upper: "C2" }] }).success).toBe(false);
});
