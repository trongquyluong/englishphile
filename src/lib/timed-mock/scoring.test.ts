import { expect, it } from "vitest";
import { learnerPaper, mockPaperSchema } from "./paper";
import { scoreMock } from "./scoring";
import { testMockPaper } from "./test-paper";

it("validates each part, its audio, points, and versioned Writing rubric before delivery", () => {
  expect(mockPaperSchema.safeParse(testMockPaper()).success).toBe(true);
  const broken = testMockPaper();
  broken.sections[0].audio = undefined;
  expect(mockPaperSchema.safeParse(broken).success).toBe(false);
  const learner = JSON.stringify(learnerPaper(testMockPaper(), true));
  expect(learner).not.toMatch(/variants|rubric|anchors|rightsBasis|correction":"are"/);
});

it("scores the complete and shortened versions on their actual scales", () => {
  const answers = {
    "listen-q-0": "blue", "listen-q-1": "blue", "listen-q-2": "blue",
    correction: { line: "2", mistake: "IS", correction: "are" },
    "reading-a": "blue", "reading-b": "sky blue", "reading-c": "blue", rewrite: "blue",
    letter: { choice: "", text: "I love the garden." },
    "long-task": { choice: "story", text: "One day a visitor arrived." },
  };
  const paper = testMockPaper();
  expect(scoreMock(paper, answers)).toMatchObject({ max: 200, total: null, pending: "waiting" });
  const grades = [{ id: "letter", criteria: [{ id: "content", label: "Nội dung", max: 20, score: 20 }] },
    { id: "long-task", criteria: [{ id: "content", label: "Nội dung", max: 30, score: 30 }] }];
  expect(scoreMock(paper, answers, grades)).toMatchObject({ max: 200, total: 200, pending: null,
    sections: [{ points: 50 }, { points: 20 }, { points: 70 }, { points: 60 }] });
  expect(scoreMock(testMockPaper(true), answers, grades)).toMatchObject({ max: 150, total: 150 });
  expect(scoreMock(paper, { ...answers, letter: "", "long-task": "" })).toMatchObject({ total: 150, pending: null });
  expect(scoreMock(paper, { ...answers, "long-task": { choice: "", text: "Some text" } })).toMatchObject({ total: null, pending: "selection" });
});
