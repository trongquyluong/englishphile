import { describe, expect, it } from "vitest";
import type { SubmissionResultPayload } from "@/lib/problem-types";
import { normalizeReviewStudentAnswer } from "@/lib/submission-review-data";
import { buildReviewRows, nextMistake, reviewCounts, withSubmittedAnswers } from "./review-model";

describe("exam review model", () => {
  const result: SubmissionResultPayload = {
    status: "NEEDS_REVIEW", score: 1, total: 3, listeningTranscripts: [],
    answers: [
      { questionId: "blank", isCorrect: false, feedback: "Test", correctAnswer: "A", correctOptionId: "A" },
      { questionId: "wrong", isCorrect: false, feedback: "Test", correctAnswer: "B", correctOptionId: "B" },
      { questionId: "correct", isCorrect: true, feedback: "Test", correctAnswer: "B", correctOptionId: "B" },
      { questionId: "writing", isCorrect: null, feedback: "Test" },
    ],
  };
  const options = [{ id: "A", text: "A" }, { id: "B", text: "B" }];
  const questions = [
    { id: "correct", number: 74, options }, { id: "wrong", number: 75, options },
    { id: "blank", number: 76, options }, { id: "writing", number: 77 },
  ];

  it("keeps workspace order and distinguishes blank answers from ungraded work", () => {
    const saved = withSubmittedAnswers(result, { correct: "B", wrong: "A", writing: { essay: "A draft." } });
    const rows = buildReviewRows(saved, questions);
    expect(rows.map((row) => [row.question.number, row.status, row.correctOptionId])).toEqual([
      [74, "correct", "B"], [75, "wrong", "B"],
      [76, "blank", "A"], [77, "ungraded", undefined],
    ]);
    expect(reviewCounts(rows)).toEqual({ correct: 1, wrong: 1, blank: 1, ungraded: 1 });
    expect(nextMistake(rows, "wrong")?.question.id).toBe("blank");
    expect(nextMistake(rows, "blank")?.question.id).toBe("wrong");
  });

  it("keeps old grade-only records readable and omits options when presentation is missing", () => {
    const rows = buildReviewRows(result, []);
    expect(rows[0]).toMatchObject({ question: { id: "blank" }, status: "wrong" });
    expect(rows.every((row) => row.correctOptionId === undefined)).toBe(true);
    expect(rows[0].correctAnswer).toBe("A");
  });

  it("leaves a changed question in its place in a historical review", () => {
    const saved = { ...result, submittedAt: "2026-12-22T00:00:00.000Z" };
    const rows = buildReviewRows(saved, questions.filter(({ id }) => id !== "blank"));
    expect(rows.map((row) => row.question.id)).toEqual(["blank", "wrong", "correct", "writing"]);
    expect(rows[0].question).toEqual({ id: "blank", number: 1 });
  });

  it("rejects legacy response objects with fields outside the learner answer shape", () => {
    expect(normalizeReviewStudentAnswer({ essay: "Mine", correctAnswer: "Key" })).toBeUndefined();
    expect(normalizeReviewStudentAnswer({ part: "A", correction: "example" })).toEqual({ part: "A", correction: "example" });
  });
});
