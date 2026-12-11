import { describe, expect, it } from "vitest";
import { hasRepeatedReadingChoice, projectReadingTask, readingPublicationIssues } from "./reading-task";

const metadata = {
  readingFormat: "GAPPED_TEXT",
  readingGroupId: "passage-a",
  readingDirections: "Chọn câu cho mỗi chỗ trống.",
  readingUseOnce: true,
  keyEvidence: "Internal answer evidence",
};
const question = {
  type: "READING_MCQ",
  skillType: "READING",
  options: [{ id: "A", text: "First sentence" }, { id: "B", text: "Second sentence" }],
  answer: { correctOptionId: "A" },
  metadata,
};

describe("reading task groups", () => {
  it("projects directions and rules without editorial metadata", () => {
    expect(projectReadingTask(metadata)).toEqual({
      bank: true, directions: "Chọn câu cho mỗi chỗ trống.", id: "passage-a", useOnce: true,
    });
    expect(projectReadingTask({ ...metadata, readingGroupId: "bad id" })).toBeUndefined();
  });

  it("compares canonical choices within a group and keeps separate problems independent", () => {
    const sameGroup = [
      { ...question, id: "first", problemId: "p1" },
      { ...question, id: "second", problemId: "p1" },
    ];
    expect(hasRepeatedReadingChoice(sameGroup, { first: " a ", second: "A" })).toBe(true);
    expect(hasRepeatedReadingChoice(sameGroup, { first: "A", second: "B" })).toBe(false);
    expect(hasRepeatedReadingChoice([sameGroup[0], { ...sameGroup[1], problemId: "p2" }], { first: "A", second: "A" })).toBe(false);
  });

  it("rejects duplicated keys and incompatible shared banks at publication", () => {
    const second = { ...question, answer: { correctOptionId: "B" } };
    expect(readingPublicationIssues([question, second])).toEqual([]);
    expect(readingPublicationIssues([question, question])).toMatchObject([{ index: 1 }]);
    expect(readingPublicationIssues([question, { ...second, options: [...question.options].reverse() }]))
      .toMatchObject([{ index: 1 }]);
  });
});
