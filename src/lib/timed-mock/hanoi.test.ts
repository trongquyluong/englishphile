import { describe, expect, it, vi } from "vitest";
import { convertHanoiPaper } from "../../../scripts/hanoi-mock-source";
import { hanoiMockSlug, hsgMockSlug, isTimedMockSlug } from "./feature";
import { formatMockPoints, learnerPaper, type MockAnswers, type MockCategory } from "./paper";
import { projectMockReview } from "./review";
import { scoreMock, writingTasks } from "./scoring";

vi.mock("server-only", () => ({}));

function fixture() {
  const groups = [
    ["LEXICO_GRAMMAR", [10, 2, 6, 5, 5, 12]],
    ["READING", [5, 10, 6, 14]],
    ["WRITING", [6, 3, 6, 1]],
  ] satisfies Array<[MockCategory, number[]]>;
  const sections = groups.flatMap(([category, counts]) => counts.map((count, index) => {
    const id = `${category.toLowerCase().replace("_", "-")}-${index + 1}`;
    const points = category === "LEXICO_GRAMMAR" ? 1 : category === "WRITING" && index === 3 ? 30 : 2;
    const questions = Array.from({ length: count }, (_, offset) => ({
      id: `${id}-q${offset + 1}`, number: offset + 1, points,
      type: "text", prompt: "Complete the sample notice.", variants: ["coffee"],
    }));
    const changes: Record<string, unknown> = {};
    if (id === "lexico-grammar-6") {
      changes.display = "fixed-numbered-lines";
      changes.cleanLineAnswer = "✓";
      changes.passage = Array.from({ length: 13 }, (_, line) => `${line} | Sample text`).join("\n");
      questions[0].variants = ["✓"];
    }
    let first: object = questions[0];
    if (id === "reading-4" || id === "writing-2") first = {
      ...first, type: "choice", choices: ["a", "b", "c", "d"].map(id => ({ id, text: id })),
      key: "b", ...(id === "reading-4" ? { acceptedKeys: ["b", "c"] } : {}), explanation: "Sample explanation",
    };
    if (id === "writing-1") first = {
      ...first, variants: ["made it possible"], minWords: 3, wordLimit: 8, requiredWord: "possible",
    };
    if (id === "writing-4") first = {
      ...first, type: "writing", choices: [], recommendedWords: { min: 200, max: 250 },
      rubric: [10, 7, 6, 7].map((max, offset) => ({ id: `criterion-${offset}`, label: "Sample", max, anchors: "Rubric anchors" })),
      modelAnswer: "Sample answer reserved for review.",
    };
    return { id, category, instructions: "Sample exam instructions", title: id, questions: [first, ...questions.slice(1)],
      expectedResponseCount: count, maxTenths: count * points, ...changes };
  }));
  return {
    format: "englishphile-hanoi-mock-source-v1",
    contest: { slug: hanoiMockSlug, title: "Thi thử HSG Tiếng Anh 9 Hà Nội 2025–2026",
      sourceName: "Sở Giáo dục và Đào tạo Hà Nội", examDate: "2026-01-10", durationMinutes: 150,
      startsAt: null, endsAt: null, recommendedMaximumTenths: 170 },
    assessment: { excludedListening: true, rightsBasis: "Synthetic example" },
    sections, listeningEditorialOnly: { privateKey: "EDITORIAL_ONLY" },
  };
}

describe("Hanoi mock scoring and delivery", () => {
  const cleanLine = "lexico-grammar-6-q1";
  const variant = "reading-4-q1";
  const rewrite = "writing-1-q1";
  const order = "writing-2-q1";
  const essay = "writing-4-q1";

  it("validates the exact sections, awards integer points, and keeps an empty essay ungraded", () => {
    const paper = convertHanoiPaper(fixture());
    const all: MockAnswers = Object.fromEntries(paper.sections.flatMap(section => section.questions)
      .flatMap(q => q.type === "text" ? [[q.id, q.variants[0]]] : q.type === "choice" && q.key ? [[q.id, q.key]] : []));
    expect(scoreMock(paper, {})).toMatchObject({ max: 170, total: 0, pending: null });
    expect(scoreMock(paper, all)).toMatchObject({ total: 140, pending: null, sections: [
      { category: "LEXICO_GRAMMAR", max: 40, points: 40 },
      { category: "READING", max: 70, points: 70 },
      { category: "WRITING", max: 60, points: 30 },
    ] });
    const partial: MockAnswers = { ...all, [cleanLine]: "" };
    for (const q of paper.sections.filter(section => section.category === "READING").flatMap(section => section.questions).slice(0, 9)) {
      partial[q.id] = "";
    }
    expect(formatMockPoints(scoreMock(paper, partial).total!, 10)).toBe("12,1");
    const submission = { ...all, [essay]: { text: "A submitted essay.", choice: "" } };
    expect(scoreMock(paper, submission)).toMatchObject({ total: null, pending: "waiting" });
    const grades = writingTasks(paper, submission).tasks.map(({ id, rubric }) => ({
      id, criteria: rubric.map(({ id, label, max }) => ({ id, label, max, score: max })),
    }));
    expect(grades).toHaveLength(1);
    expect(scoreMock(paper, submission, grades)).toMatchObject({ total: 170, pending: null });
  });

  it("shares accepted variants between scoring and review and keeps answer material server-side before submission", () => {
    const paper = convertHanoiPaper(fixture());
    const answers = { [cleanLine]: "✓", [variant]: "c", [rewrite]: "Made it possible.", [order]: "b" };
    const result = scoreMock(paper, answers);
    expect(result.total).toBe(7);
    const review = projectMockReview(paper, answers, result, false);
    expect(review.items[variant]).toMatchObject({ status: "correct", accepted: { id: "b", acceptedKeys: ["b", "c"] } });
    expect(review.items[essay].modelAnswer).toBeTruthy();
    expect(projectMockReview(paper, {}, scoreMock(paper, {}), false).items[cleanLine].status).toBe("blank");
    expect(scoreMock(paper, { [rewrite]: "it possible" }).total).toBe(0);
    expect(scoreMock(paper, { [rewrite]: "made it certain" }).total).toBe(0);
    expect(scoreMock(paper, { [rewrite]: "we made it possible for all of them yesterday" }).total).toBe(0);
    const projection = JSON.stringify(learnerPaper(paper, true));
    expect(projection).not.toMatch(/acceptedKeys|variants|modelAnswer|rubric|explanation|EDITORIAL_ONLY/);
    expect(projection).toContain("Sample text ✓");
    const invalid = fixture();
    Object.assign(invalid.sections[9].questions[0], { acceptedKeys: ["b", "other"] });
    expect(() => convertHanoiPaper(invalid)).toThrow();
  });

  it("restricts configured test slugs to non-production", () => {
    vi.stubEnv("TIMED_MOCK_TEST_SLUGS", "local-example");
    vi.stubEnv("VERCEL_ENV", "production");
    try {
      expect([hsgMockSlug, hanoiMockSlug].every(isTimedMockSlug)).toBe(true);
      expect(isTimedMockSlug("local-example")).toBe(false);
      vi.stubEnv("VERCEL_ENV", "preview");
      expect(isTimedMockSlug("local-example")).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
