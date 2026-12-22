import { describe, expect, it, vi } from "vitest";
import { learnerPaper, mockPaperSchema, mockPracticeCoverage } from "./paper";
import { indexMockQuestions } from "./progress";
import { projectMockReview } from "./review";
import { scoreMock, validAnswer, writingTasks } from "./scoring";

vi.mock("server-only", () => ({}));

function paper(included: number[], fallbackKey = false) {
  const omittedListeningParts = [1, 2, 3].filter(part => !included.includes(part));
  const source = { url: "https://example.invalid", rightsBasis: "Synthetic test fixture" };
  const questions = (first: number, length: number) => Array.from({ length }, (_, i) => {
    const number = first + i;
    return {
      id: "q" + String(number).padStart(2, "0"),
      originalNumber: number,
      type: "choice",
      prompt: "Synthetic question",
      points: 1,
      explanation: "Synthetic rationale",
      choices: [...(number >= 6 && number <= 10 ? "ab" : "abcd")].map(id => ({ id, text: id })),
      ...(number === 65 && fallbackKey ? { unscored: true } : { key: "a" }),
      ...(number === 27 && fallbackKey ? { key: "b", acceptedKeys: ["a", "b"] } : {}),
    };
  });
  return {
    version: "synthetic-906",
    edition: "hai-phong",
    excludedListening: omittedListeningParts.length === 3,
    omittedListeningParts,
    source,
    sections: [
      ...included.map(part => ({
        id: "listening-" + part, category: "LISTENING", title: "Nghe", instructions: "",
        audio: { ...source, playbackUrl: "https://example.invalid/audio.mp3" }, questions: questions(part * 5 - 4, 5),
      })),
      { id: "language", category: "LEXICO_GRAMMAR", title: "Ngữ pháp", instructions: "", questions: questions(16, 35) },
      { id: "reading", category: "READING", title: "Đọc", instructions: "", questions: questions(51, 30) },
    ],
  };
}

describe("Hải Phòng timed mock", () => {
  it.each([[], [3], [2, 3], [1, 2, 3]].map(parts => ({ parts })))("preserves question numbers and the scored denominator with parts $parts", ({ parts }) => {
    const snapshot = mockPaperSchema.parse(paper(parts));
    const projected = learnerPaper(snapshot, true);
    const questions = indexMockQuestions(projected);
    const answers = Object.fromEntries(questions.map(({ id }) => [id, "a"]));
    expect(questions.at(-1)?.number).toBe(80);
    expect(questions[0]?.number).toBe(parts.length ? parts[0] * 5 - 4 : 16);
    expect(mockPracticeCoverage(snapshot, true)).toMatchObject({ original: 80, available: 65 + 5 * parts.length, scored: 65 + 5 * parts.length });
    expect(mockPracticeCoverage(snapshot, false)).toMatchObject({ available: 65, scored: 65 });
    expect(scoreMock(snapshot, answers)).toMatchObject({ total: questions.length, max: questions.length, pending: null, writing: [] });
    expect(writingTasks(snapshot, answers).tasks).toEqual([]);
    expect(JSON.stringify(projected)).not.toMatch(/"(key|explanation|acceptedKeys|rightsBasis|omittedListeningParts)":/);
  });

  it("supports a fallback answer policy without requiring a fabricated key", () => {
    const snapshot = mockPaperSchema.parse(paper([2], true));
    const questions = snapshot.sections.flatMap(section => section.questions);
    const answers = Object.fromEntries(questions.map(({ id }) => [id, id === "q65" ? "c" : "a"]));
    expect(questions[0]).toMatchObject({ originalNumber: 6, choices: [{ id: "a" }, { id: "b" }] });
    expect(validAnswer(questions[0], "c")).toBe(false);
    const result = scoreMock(snapshot, answers);
    expect(result).toMatchObject({ total: 69, max: 69 });
    expect(scoreMock(snapshot, { ...answers, q27: "b", q65: "a" }).total).toBe(69);
    const review = projectMockReview(snapshot, answers, result, true);
    expect(review.items.q65).toMatchObject({ points: null, status: "unscored", answer: "c" });
    expect(review.items.q65.accepted).toBeUndefined();
    expect(review.items.q27.status).toBe("correct");
  });

  it("rejects inconsistent coverage and answer policy", () => {
    expect(mockPaperSchema.safeParse({ ...paper([3]), omittedListeningParts: [2, 2] }).success).toBe(false);
    expect(mockPaperSchema.safeParse({ ...paper([3]), omittedListeningParts: [1, 3] }).success).toBe(false);
    const value = paper([2]);
    const [part] = value.sections;
    part.questions[0].choices.push({ id: "c", text: "C" });
    expect(mockPaperSchema.safeParse(value).success).toBe(false);
    const version = paper([], true);
    version.sections[1].questions.find(item => item.id === "q65")!.key = "a";
    expect(mockPaperSchema.safeParse(version).success).toBe(false);
  });
});
