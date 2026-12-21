/** @vitest-environment happy-dom */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { learnerPaper } from "@/lib/timed-mock/paper";
import type { MockReviewItem } from "@/lib/timed-mock/review";
import { testMockPaper } from "@/lib/timed-mock/test-paper";
import { MockWritingReview } from "./MockWritingReview";

const question = learnerPaper(testMockPaper(), true).flatMap(section => section.questions).find(item => item.type === "writing")!;
const text = "The students collects books. This helps the library. Each class can choose a reading partner.";
const evidence = (excerpt: string) => {
  const start = text.indexOf(excerpt);
  return { paragraphId: 1, excerpt, span: { start, end: start + excerpt.length } };
};
const item: MockReviewItem = {
  answer: { text, choice: "" }, points: 15, status: "graded",
  grade: { id: question.id, criteria: [{ id: "language", label: "Ngôn ngữ", score: 5, max: 8 }] },
  feedback: {
    summary: "Lý do phù hợp với đề.", wordCount: 16,
    criteria: [{ id: "language", comment: "Cần sửa hòa hợp chủ vị." }],
    requirements: [{ id: "purpose", label: "Nêu mục đích", required: true, status: "met", comment: "Đã nêu lợi ích." }],
    revisionPlan: ["Soát dạng động từ theo chủ ngữ."],
    annotations: [
      { criterionId: "language", kind: "error", paragraphId: 1, requirementId: null, evidence: evidence("students collects"),
        reason: "Chủ ngữ số nhiều dùng động từ nguyên mẫu.", revision: "students collect" },
      { criterionId: "language", kind: "improve", paragraphId: 1, requirementId: null, evidence: evidence("helps the library"),
        reason: "Nêu lợi ích cụ thể hơn.", revision: "expands the library collection" },
      { criterionId: "language", kind: "improve", paragraphId: 1, requirementId: null, evidence: evidence("collects books"),
        reason: "Nêu nguồn sách.", revision: "collects donated books" },
    ],
    strengths: [{ comment: "Đề xuất có thể thực hiện.", evidence: evidence("choose a reading partner") }],
  },
};

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = async (reviewItem: MockReviewItem) => act(async () => {
  if (question.type !== "writing") throw new Error("Expected writing question");
  root.render(<MockWritingReview question={question} item={reviewItem} scoreScale={1} />);
});

it("marks all three categories and filters both the text and the cards", async () => {
  await render(item);
  expect([...host.querySelectorAll("mark")].map(mark => mark.getAttribute("data-kind")))
    .toEqual(["error", "improve", "praise"]);
  expect(host.querySelector('[lang="en"]')?.textContent).toBe(text);
  const filters = host.querySelector('[aria-label="Lọc nhận xét bài viết"]')!;
  expect([...filters.querySelectorAll("button")].map(button => button.textContent?.trim()))
    .toEqual(["Tất cả (4)", "Lỗi cần sửa (1)", "Gợi ý nâng cấp (2)", "Điểm tốt (1)"]);
  expect([...host.querySelectorAll("li[data-kind]")].map(card => card.getAttribute("data-kind")))
    .toEqual(["error", "improve", "improve", "praise"]);
  const filter = filters.querySelector<HTMLButtonElement>('button[data-kind="praise"]')!;
  await act(async () => filter.click());
  expect(filter.getAttribute("aria-pressed")).toBe("true");
  expect([...host.querySelectorAll("mark")].map(mark => mark.getAttribute("data-kind"))).toEqual(["praise"]);
  expect(host.textContent).toContain("Đề xuất có thể thực hiện.");
  expect(host.textContent).not.toContain("Nêu lợi ích cụ thể hơn.");
});

it("focuses and highlights in both directions, including an overlapping excerpt", async () => {
  await render(item);
  const mark = host.querySelector<HTMLAnchorElement>('mark[data-kind="error"] a')!;
  await act(async () => mark.click());
  const card = document.getElementById(mark.getAttribute("aria-controls")!)!;
  expect(document.activeElement).toBe(card);
  expect(card.dataset.selected).toBe("true");
  const overlapping = [...host.querySelectorAll<HTMLButtonElement>("li[id] button")]
    .find(button => button.textContent === "collects books")!;
  await act(async () => overlapping.click());
  expect(document.activeElement?.textContent).toBe("collects books");
  expect(document.activeElement?.parentElement?.dataset.selected).toBe("true");
  expect(host.querySelector("mark mark")).toBeNull();
  expect(host.querySelector('[lang="en"]')?.textContent).toBe(text);
});

it("keeps a word-wrapping highlight inside the same original text paragraph", async () => {
  const long = "The long note below continues across multiple visual lines without adding paragraph breaks.";
  const excerpt = "long note below continues across multiple visual lines";
  const start = long.indexOf(excerpt);
  const note = item.feedback!.annotations[0];
  await render({ ...item, answer: { choice: "", text: long }, feedback: {
    ...item.feedback!, strengths: [], annotations: [{ ...note, evidence: { paragraphId: 1, excerpt,
      span: { start, end: start + excerpt.length } } }],
  } });
  const paragraph = host.querySelector<HTMLElement>('[lang="en"] span[id]')!;
  expect(paragraph.textContent).toBe(long);
  expect(paragraph.querySelector("mark > a")?.textContent).toBe(excerpt);
  expect(paragraph.querySelector("br, button, div")).toBeNull();
});

it("retains the original text and criterion scores for legacy grading", async () => {
  await render({ ...item, feedback: undefined });
  expect(host.querySelectorAll("mark")).toHaveLength(0);
  expect(host.querySelector('[lang="en"]')?.textContent).toBe(text);
  expect(host.textContent).toContain("Lượt này chỉ có điểm theo tiêu chí.");
  expect(host.querySelector("progress")?.value).toBe(5);
});
