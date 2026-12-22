import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WorkspacePassage } from "./WorkspacePassage";
import { buildReviewRows } from "./review-model";

const hooks = vi.hoisted(() => ({ calls: 0, insert: false }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: (initial: boolean) => [++hooks.calls === 2 && hooks.insert ? true : initial, vi.fn()],
}));

const options = [..."ABCDEFGH"].map((id) => ({ id, text: id }));
const questions = [74, 75, 76].map((number) => ({ id: `q${number}`, number, prompt: `Gap [${number}]`, options }));
const removed = [
  "A. The volunteers brought clean notebooks.",
  "B. Rain had covered the path overnight.",
  "C. Their teacher unlocked the reading room.",
  "D. The map hung beside the coat rack.",
  "E. The group decided to return on Friday.",
  "F. A bell marked the end of the session.",
  "G. Some students stayed to compare notes.",
  "H. The last bus collected the group at noon.",
];
const passage = {
  text: ["The class gathered at the gate. [74] They began inside the library. [75] Each pair was assigned a route. [76]",
    "Removed paragraphs (A–H):", removed.join("\r\n\r\n")].join("\r\n\r\n"),
  questionIds: questions.map(({ id }) => id),
};

const rows = buildReviewRows({
  status: "PARTIAL", score: 1, total: 3,
  answers: [
    { questionId: "q74", isCorrect: true, feedback: "", studentAnswer: "C", correctAnswer: "C", correctOptionId: "C" },
    { questionId: "q75", isCorrect: false, feedback: "", studentAnswer: "B", correctAnswer: "A", correctOptionId: "A" },
    { questionId: "q76", isCorrect: false, feedback: "", studentAnswer: "", correctAnswer: "H", correctOptionId: "H" },
  ], listeningTranscripts: [],
}, questions);
const review = new Map(rows.map((row) => [row.question.id, row]));

describe("full-key Gapped Text review", () => {
  it("shows graded gap pills and tags paragraphs from a colon heading and dotted A–H labels", () => {
    hooks.calls = 0;
    hooks.insert = false;
    const html = renderToStaticMarkup(<WorkspacePassage passage={passage} questions={questions} answers={{}} review={review} jump={vi.fn()} />);
    expect(html).toContain("Removed paragraphs (A–H):");
    expect(html).toContain("[74 · ✓ C]");
    expect(html).toContain("[75 · ✕ B → A]");
    expect(html).toContain("[76 · — → H]");
    expect(html).toContain("Đoạn A · Đáp án của [75]");
    expect(html).toContain("Đoạn H · Đáp án của [76]");
    expect(html).not.toContain("review-insertion");
  });

  it("inserts the official paragraph for correct, wrong, and omitted responses", () => {
    hooks.calls = 0;
    hooks.insert = true;
    const html = renderToStaticMarkup(<WorkspacePassage passage={passage} questions={questions} answers={{}} review={review} jump={vi.fn()} />);
    expect(html.match(/review-insertion/g)).toHaveLength(3);
    expect(html).toContain("Đoạn C — Đáp án đúng cho [74] · Đúng");
    expect(html).toContain("Đoạn A — Đáp án đúng cho [75] · Sai");
    expect(html).toContain("Đoạn H — Đáp án đúng cho [76] · Bỏ trống");
    expect(html).toMatch(/Đáp án đúng cho \[76\][\s\S]*The last bus collected the group at noon\./);
  });
});
