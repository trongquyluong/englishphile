// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Progress, type StudyItem } from "@/lib/vocabulary/model";
import { writeProgress } from "@/lib/vocabulary/progress-store";
import { VocabularyStudy } from "./VocabularyStudy";

vi.mock("@/lib/vocabulary/lexicon", () => ({
  lexiconSize: 0,
  loadLexicon: vi.fn(async () => []),
  loadVocabularyPronunciations: vi.fn(async () => ({})),
}));

const base = { level: "B2", kind: "word", topic: "" } as const;
const terms: StudyItem[] = [
  { ...base, id: "adapt", level: "B1", term: "adapt", meaning: "thích nghi" },
  { ...base, id: "broaden", kind: "collocation", term: "broaden horizons", meaning: "mở rộng tầm nhìn" },
  { ...base, id: "odd-one", level: null, term: "odd one out", meaning: "A member that differs.", meaningLanguage: "en" },
];

let container: HTMLDivElement;
let root: Root;

function byText<T extends HTMLElement>(selector: string, text: string | RegExp, scope: ParentNode = container): T {
  const element = [...scope.querySelectorAll<T>(selector)].find((item) => {
    const label = item.textContent?.replace(/\s+/g, " ").trim() ?? "";
    return typeof text === "string" ? label === text : text.test(label);
  });
  if (!element) throw new Error(`Missing ${selector} with label ${text}`);
  return element;
}

function button(text: string | RegExp, scope: ParentNode = container) {
  return byText<HTMLButtonElement>("button", text, scope);
}

function tab(text: RegExp) {
  return byText<HTMLButtonElement>('[role="tab"]', text);
}

function panel() {
  return document.getElementById(tab(/^Từ đã học/).getAttribute("aria-controls")!)!;
}

function row(term: string) {
  return byText<HTMLHeadingElement>("li h2", term, panel()).closest("li")!;
}

function meaning(term: string, text: string) {
  return byText<HTMLParagraphElement>("p", text, row(term));
}

async function click(element: HTMLButtonElement) {
  await act(async () => element.click());
}

async function render(progress: Progress = {}, items = terms) {
  writeProgress(progress);
  await act(async () => root.render(<VocabularyStudy items={items} initialLevel="B2" initialKind="all" />));
}

function reviews(today = true): Progress {
  const now = Date.now();
  return {
    adapt: { attempts: 2, stage: 1, dueAt: now - 1, lastReviewedAt: now - (today ? 0 : 86_400_000) },
    broaden: { attempts: 2, stage: 1, dueAt: now + 86_400_000, lastReviewedAt: now - (today ? 0 : 86_400_000) },
    "odd-one": { attempts: 1, stage: 1, dueAt: now + 86_400_000 },
  };
}

async function search(value: string) {
  const input = panel().querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { await new Promise((done) => setTimeout(done, 200)); });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("Từ đã học", () => {
  it("opens Today from the learned stat and Due from the due stat, with global counts and tab keyboard focus", async () => {
    await render(reviews());
    expect(tab(/^Từ đã học/).textContent).toMatch(/3$/);
    await click(button(/^Đã học *3$/));
    expect(tab(/^Từ đã học/).getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab(/^Từ đã học/));
    expect(button(/^Hôm nay *2$/, panel()).getAttribute("aria-pressed")).toBe("true");
    expect(row("adapt").textContent).toContain("B1");

    await act(async () => tab(/^Từ đã học/).dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
    expect(tab(/^Học & ôn$/).getAttribute("aria-selected")).toBe("true");
    await click(button(/^Đến hạn ôn *1$/));
    expect(button(/^Đến hạn ôn *1$/, panel()).getAttribute("aria-pressed")).toBe("true");
    expect([...panel().querySelectorAll("li h2")].map((node) => node.textContent)).toEqual(["adapt"]);
  });

  it("falls back to all learned and gives useful actions for empty history, dates and search", async () => {
    await render();
    await click(button(/^Đã học *0$/));
    expect(panel().textContent).toContain("Bạn chưa học từ nào");
    await click(button("Sang Học & ôn", panel()));
    expect(tab(/^Học & ôn$/).getAttribute("aria-selected")).toBe("true");

    await act(async () => writeProgress(reviews(false)));
    await click(button(/^Đã học *3$/));
    expect(button(/^Tất cả đã học *3$/, panel()).getAttribute("aria-pressed")).toBe("true");
    await click(button(/^Hôm nay *0$/, panel()));
    expect(panel().textContent).toContain("Hôm nay bạn chưa học hoặc ôn từ nào");
    await click(button("Xem tất cả từ đã học", panel()));
    expect(meaning("odd one out", "A member that differs.").lang).toBe("en");

    await search("no results");
    expect(panel().textContent).toContain("Không tìm thấy từ phù hợp");
    await click(button("Xóa bộ lọc", panel()));
    expect(panel().querySelectorAll("li")).toHaveLength(3);
  });

  it("shows a new guest review in Today as soon as the learner returns to the deck", async () => {
    await render();
    await click(button(/^Học 1 mục mới/));
    const run = container.querySelector("progress")!.parentElement!;
    await click(button("Lật thẻ", run));
    await click(button("Đã nhớ", run));
    await click(button("Về bộ từ", run));
    await click(button(/^Đã học *1$/));
    expect(button(/^Hôm nay *1$/, panel()).getAttribute("aria-pressed")).toBe("true");
    expect(row("broaden horizons").textContent).toContain("Hôm nay");
    const saved = JSON.parse(window.localStorage.getItem("englishphile-vocabulary-v1")!);
    expect(saved.broaden).toMatchObject({ attempts: 1, lastReviewedAt: expect.any(Number) });
  });

  it("uses synchronized activity on a signed-in browser with no local history", async () => {
    const progress = reviews();
    const fetchProgress = vi.fn(async () => Response.json({ progress, dueCount: 1 }));
    vi.stubGlobal("fetch", fetchProgress);
    await act(async () => root.render(
      <VocabularyStudy items={terms} initialLevel="B2" initialKind="all" ownerId="test-account" />,
    ));
    expect(fetchProgress).toHaveBeenCalledWith("/api/vocabulary/progress", expect.objectContaining({
      headers: { "X-Vocabulary-Owner": "test-account" },
    }));
    await click(button(/^Đã học *3$/));
    expect(button(/^Hôm nay *2$/, panel()).getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem("englishphile-vocabulary-v1")).toBeNull();
  });

  it("hides meanings globally and reveals and conceals one row without exposing the others", async () => {
    await render(reviews());
    await click(tab(/^Từ đã học/));
    const vietnamese = meaning("adapt", "thích nghi");
    const english = meaning("odd one out", "A member that differs.");
    const hide = button("Ẩn nghĩa", panel());
    expect(vietnamese.hidden).toBe(false);
    await click(hide);
    expect(hide.getAttribute("aria-pressed")).toBe("true");
    expect(vietnamese.hidden).toBe(true);
    expect(english.hidden).toBe(true);
    const reveal = button("Hiện nghĩa", row("adapt"));
    expect(reveal.getAttribute("aria-controls")).toBe(vietnamese.id);
    await click(reveal);
    expect(reveal.getAttribute("aria-expanded")).toBe("true");
    expect(vietnamese.hidden).toBe(false);
    expect(english.hidden).toBe(true);
    await click(reveal);
    expect(vietnamese.hidden).toBe(true);
    await click(hide);
    expect(english.hidden).toBe(false);
  });

  it.each(["Lật thẻ", "Ghép nghĩa", "Tự gõ"])("uses only the filtered words in %s", async (mode) => {
    await render(reviews());
    await click(button(/^Đã học *3$/));
    await search("mo rong");
    expect(panel().textContent).toContain("Ôn lại nhóm này (1 từ)");
    expect([...panel().querySelectorAll("li h2")].map((item) => item.textContent)).toEqual(["broaden horizons"]);

    await click(button(mode, panel()));
    const run = container.querySelector("progress")!.parentElement!;
    expect(byText("h1", mode, run)).toBeTruthy();
    expect(run.textContent).toContain("1 mục");
    if (mode === "Tự gõ") await click(button("Xem đáp án", run));
    expect(run.textContent).toContain("broaden horizons");
    expect(run.textContent).not.toContain("adapt");
    await click(button("Về bộ từ", run));
    expect(panel().querySelector<HTMLInputElement>('input[type="search"]')!.value).toBe("mo rong");
  });

  it("shows 40 rows at a time and limits a practice round to the first 10 in the chosen order", async () => {
    const items = Array.from({ length: 42 }, (_, index) => {
      const id = String(index + 1).padStart(2, "0");
      return { ...base, id: `word-${id}`, term: `Placement ${id}`, meaning: `Mục ${id}` };
    });
    const now = Date.now();
    await render(Object.fromEntries(items.map(({ id }, index) => [
      id, { attempts: 1, stage: 1, dueAt: now + 86_400_000, lastReviewedAt: now - index },
    ])), items);
    await click(tab(/^Từ đã học/));
    expect(panel().querySelectorAll("li")).toHaveLength(40);
    await click(button("Xem thêm", panel()));
    expect(panel().querySelectorAll("li")).toHaveLength(42);
    expect(panel().textContent).toContain("Mỗi lượt ôn 10 từ đầu danh sách.");
    await click(button("Ghép nghĩa", panel()));
    const run = container.querySelector("progress")!.parentElement!;
    expect(run.textContent).toContain("10 mục");
    expect(run.textContent).not.toMatch(/Placement (?:1[1-9]|[2-4][0-9])/);
  });
});
