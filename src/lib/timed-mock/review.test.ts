import { expect, it, vi } from "vitest";
import { learnerPaper, type MockAnswers } from "./paper";
import { answerProgress } from "./progress";
import { projectMockReview } from "./review";
import { scoreMock } from "./scoring";
import { testMockPaper } from "./test-paper";

vi.mock("server-only", () => ({}));

it("distinguishes partial corrections and a selected Writing task from complete answers", () => {
  const questions = learnerPaper(testMockPaper(), true).flatMap(section => section.questions);
  const correction = questions.find(question => question.id === "correction")!;
  const long = questions.find(question => question.id === "long-task")!;
  expect(answerProgress(correction, { line: "2", mistake: "", correction: "" })).toBe("partial");
  expect(answerProgress(correction, { line: "2", mistake: "is", correction: "are" })).toBe("answered");
  expect(answerProgress(long, { text: " ", choice: "story" })).toBe("partial");
  expect(answerProgress(long, { text: "My story.", choice: "story" })).toBe("answered");
});

it("uses identical unordered point allocations for the score and review and hides listening keys when disabled", () => {
  const paper = testMockPaper();
  const section = paper.sections.find(part => part.id === "lexico")!;
  const correction = section.questions[0];
  if (correction.type !== "correction") throw new Error("Expected a correction");
  section.correctionsInAnyOrder = true;
  section.questions = [
    { ...correction, points: 10 },
    { ...correction, id: "second", points: 10, pairs: [{ line: 4, mistake: "has", correction: "have" }] },
  ];
  const second = { line: "4", mistake: "has", correction: "have" };
  const answers: MockAnswers = {
    correction: second, second, "listen-q-0": "blue",
    "reading-a": "wrong", letter: { choice: "", text: "Dear librarian..." },
  };
  const result = scoreMock(paper, answers);
  const review = projectMockReview(paper, answers, result, false);
  expect(result.sections.find(group => group.category === "LEXICO_GRAMMAR")?.points).toBe(10);
  expect(review.items.correction).toMatchObject({ status: "correct", points: 10, accepted: { pairs: [{ line: 4 }] } });
  expect(review.items.second).toMatchObject({ status: "incorrect", points: 0, accepted: { pairs: [{ line: 4 }] } });
  expect(review.items["reading-a"]).toMatchObject({ status: "incorrect", points: 0 });
  expect(review.items["reading-b"]).toMatchObject({ status: "blank", points: 0 });
  expect(review.items.letter).toMatchObject({ status: "pending", points: null });
  expect(review.items["listen-q-0"]).toBeUndefined();
  expect(JSON.stringify(review)).not.toMatch(/playbackUrl|rightsBasis|anchors|example.invalid/);
});

it("scores either order across all correction slots and explains excluded lines only after submission", () => {
  const paper = testMockPaper();
  const section = paper.sections.find(part => part.id === "lexico")!;
  const firstKey = section.questions[0];
  if (firstKey.type !== "correction") throw new Error("Expected a correction");
  const excluded = {
    ...firstKey, id: "excluded", unscored: true as const, pairs: [],
    sourceLine: 3, explanation: "Cách viết ở dòng này hợp ngữ pháp.",
  };
  section.correctionsInAnyOrder = true;
  section.questions = [
    firstKey,
    { ...firstKey, id: "second", pairs: [{ line: 4, mistake: "has", correction: "have" }] },
    { ...excluded, id: "blank", sourceLine: 5 },
    excluded,
    { ...excluded, id: "final", sourceLine: 6 },
  ];
  const pair = firstKey.pairs[0];
  const first = { line: String(pair.line), mistake: pair.mistake, correction: pair.correction };
  const second = { line: "4", mistake: "has", correction: "have" };
  const omitted = { ...second, line: "3" };
  const projected = learnerPaper(paper, true).find(part => part.id === section.id)!;
  expect(projected.questions.map(question => question.points)).toEqual(Array(5).fill(firstKey.points));
  expect(JSON.stringify(projected)).not.toMatch(/sourceLine|explanation|pairs|unscored/i);
  for (const [early, late] of [[first, second], [second, first]]) {
    const answers = { [firstKey.id]: early, second: early, excluded: omitted, final: late };
    const result = scoreMock(paper, answers);
    expect(result.sections.find(group => group.category === "LEXICO_GRAMMAR"))
      .toMatchObject({ points: firstKey.points * 2, max: firstKey.points * 2 });
    const review = projectMockReview(paper, answers, result, true);
    expect(review.items.final).toMatchObject({ status: "correct", accepted: { pairs: [{ line: Number(late.line) }] } });
    expect(review.items.second).toMatchObject({ status: "incorrect", points: 0 });
    expect(review.items.blank).toMatchObject({ status: "blank", points: 0 });
    expect(review.items.excluded).toMatchObject({ status: "unscored", points: null });
    expect(review.items.excluded.accepted).toBeUndefined();
    expect(review.sections.find(part => part.id === section.id)?.unscoredCorrections?.map(note => note.line)).toEqual([3, 5, 6]);
  }
});
