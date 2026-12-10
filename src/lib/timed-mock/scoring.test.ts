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

it("awards split correction credit once per line and prioritizes a complete answer", () => {
  const paper = testMockPaper(true);
  paper.edition = "hcm-2017-2018";
  const section = paper.sections.find(item => item.id === "lexico")!;
  const original = section.questions[0];
  if (original.type !== "correction") throw new Error("Expected a correction question");
  section.correctionsInAnyOrder = true;
  section.questions = [
    { ...original, points: 10 },
    { ...original, id: "correction-two", points: 10, pairs: [{ line: 4, mistake: "was", correction: "were" }] },
  ];
  const partial = { line: "2", mistake: "is", correction: "" };
  const complete = { line: "2", mistake: "is", correction: "are" };
  expect(scoreMock(paper, { correction: partial }).total).toBe(5);
  expect(scoreMock(paper, { correction: partial, "correction-two": complete }).total).toBe(10);
});

it("scores only the supplied gap and keeps exact answers and partial keys out of the learner payload", () => {
  const paper = testMockPaper(true);
  paper.edition = "ptnk-2021-2022";
  const section = paper.sections.find(item => item.category === "WRITING")!;
  section.questions = [{
    type: "text", id: "gap", prompt: "Rephrase the idea.", points: 4,
    variants: ["wasn’t ready to go"], partial: { first: ["wasn’t ready"], second: ["to go"] },
    minWords: 3, wordLimit: 8, requiredWord: "ready",
    gap: { prefix: "Alex", suffix: "home." },
  }];
  expect(scoreMock(paper, { gap: "wasn't ready to go" })).toMatchObject({ total: 4, pending: null });
  expect(scoreMock(paper, { gap: "wasn't ready to leave" }).total).toBe(2);
  expect(scoreMock(paper, { gap: "Alex wasn't ready to go home." }).total).toBe(0);
  expect(scoreMock(paper, { gap: "wasn't prepared to go" }).total).toBe(0);
  const learner = JSON.stringify(learnerPaper(paper, true));
  expect(learner).toContain('"gap":{"prefix":"Alex","suffix":"home."}');
  expect(learner).not.toContain("wasn’t ready");
});

it("accepts unordered correction rows and counts each key only once", () => {
  const paper = testMockPaper();
  const section = paper.sections.find(item => item.id === "lexico")!;
  const original = section.questions[0];
  if (original.type !== "correction") throw new Error("Expected a correction question");
  section.correctionsInAnyOrder = true;
  const secondQuestion = { ...original, id: "correction-two", points: 10, pairs: [{ line: 4, mistake: "has", correction: "have" }] };
  section.questions = [{ ...original, points: 10 }, secondQuestion];
  expect(mockPaperSchema.safeParse(paper).success).toBe(true);

  const first = { line: "2", mistake: "is", correction: "are" };
  const second = { line: "4", mistake: "has", correction: "have" };
  expect(scoreMock(paper, { correction: second, "correction-two": first }).total).toBe(20);
  expect(scoreMock(paper, { correction: second, "correction-two": second }).total).toBe(10);
  expect(scoreMock(paper, { correction: { ...first, line: "3" } }).total).toBe(0);
  secondQuestion.pairs = [{ line: 2, mistake: "is", correction: "are" }];
  expect(mockPaperSchema.safeParse(paper).success).toBe(false);
});
