import { describe, expect, it } from "vitest";
import { filterLearnedVocabulary, groupLearnedVocabulary, learnedReviewLabel, learnedVocabularyMeaning } from "./learned";
import type { Progress, StudyItem } from "./model";

// Construct calendar boundaries independently in the machine's local zone.
// This range also crosses the US spring DST change when run in America/New_York.
const now = +new Date(2026, 2, 10, 12);
const midnight = +new Date(2026, 2, 10);
const weekStart = +new Date(2026, 2, 4);
const tomorrow = +new Date(2026, 2, 11);
const base = { level: "B2", kind: "word", topic: "", meaning: "nghĩa" } as const;
const items: StudyItem[] = [
  { ...base, id: "adapt", term: "Adapt", meaning: "thích nghi" },
  { ...base, id: "broaden", term: "Broaden horizons", kind: "collocation", meaning: "mở rộng tầm nhìn" },
  { ...base, id: "draw-down", term: "Draw down", kind: "phrasal", meaning: "rút dần" },
  { ...base, id: "deadline", term: "Deadline", meaning: "hạn chót" },
  { ...base, id: "expand", term: "Expand", level: "C1", meaning: "mở rộng" },
  { ...base, id: "look-up", term: "Look up", kind: "phrasal", meaning: "tra cứu" },
  { ...base, id: "odd-one", term: "Odd one out", level: null, source: "wordnet", meaning: "The member that differs." },
  { ...base, id: "legacy", term: "Legacy", meaning: "di sản" },
  { ...base, id: "caveat", term: "Caveat", meaning: "lưu ý" },
];
const catalog = new Map(items.map((item) => [item.id, item]));
const schedule = (dueAt: number, lastReviewedAt?: number) => ({ stage: 1, attempts: 1, dueAt, lastReviewedAt });
const progress: Progress = {
  adapt: schedule(now, now),
  broaden: schedule(tomorrow, midnight),
  "draw-down": schedule(now - 1, midnight - 1),
  deadline: schedule(tomorrow, weekStart),
  expand: schedule(tomorrow, weekStart - 1),
  "look-up": { stage: 0, attempts: 0, dueAt: now },
  "odd-one": schedule(tomorrow, now - 1),
  legacy: schedule(tomorrow),
  caveat: schedule(tomorrow, now + 1),
  "unknown-due": schedule(now, now),
};
const ids = (rows: { item: StudyItem }[]) => rows.map(({ item }) => item.id);

describe("learned vocabulary", () => {
  it("uses inclusive local midnight and a seven-calendar-day window through now", () => {
    const { groups } = groupLearnedVocabulary(catalog, progress, now);
    expect(ids(groups.today)).toEqual(["adapt", "broaden", "odd-one"]);
    expect(ids(groups.week)).toEqual(["adapt", "broaden", "draw-down", "deadline", "odd-one"]);
  });

  it("keeps queued items due, separates reviewed items, and detects missing catalog entries", () => {
    const { groups, hasUnloadedItems, hasUnloadedDue } = groupLearnedVocabulary(catalog, progress, now);
    expect(ids(groups.due)).toEqual(["adapt", "draw-down", "look-up"]);
    expect(ids(groups.all)).toEqual(["adapt", "broaden", "draw-down", "deadline", "expand", "odd-one", "legacy", "caveat"]);
    expect(hasUnloadedItems).toBe(true);
    expect(hasUnloadedDue).toBe(true);
    const future = groupLearnedVocabulary(catalog, { "unknown-future": schedule(tomorrow, now) }, now);
    expect(future.hasUnloadedItems).toBe(true);
    expect(future.hasUnloadedDue).toBe(false);
  });

  it("combines level, kind, and accent-insensitive English or Vietnamese search", () => {
    const { groups } = groupLearnedVocabulary(catalog, progress, now);
    const filters = { level: "B2", kind: "collocation", sort: "recent" } as const;
    expect(ids(filterLearnedVocabulary(groups.all, { ...filters, query: "MO RONG" }))).toEqual(["broaden"]);
    expect(ids(filterLearnedVocabulary(groups.today, { ...filters, query: "broad horizons" }))).toEqual(["broaden"]);
    expect(ids(filterLearnedVocabulary(groups.due, { ...filters, query: "mở rộng" }))).toEqual([]);
    expect(ids(filterLearnedVocabulary(groups.all, { ...filters, kind: "all", query: "rut dan" }))).toEqual(["draw-down"]);
    expect(ids(filterLearnedVocabulary(groups.all, { ...filters, level: "all", kind: "all", query: "odd" }))).toEqual(["odd-one"]);
  });

  it("sorts by latest study, due date and alphabetical order, with a stable fallback", () => {
    const { groups } = groupLearnedVocabulary(catalog, progress, now);
    const filters = { level: "all", kind: "all", query: "" } as const;
    expect(ids(filterLearnedVocabulary(groups.week, { ...filters, sort: "recent" }))).toEqual(
      ["adapt", "odd-one", "broaden", "draw-down", "deadline"],
    );
    expect(ids(filterLearnedVocabulary(groups.week, { ...filters, sort: "due" }))).toEqual(
      ["draw-down", "adapt", "broaden", "deadline", "odd-one"],
    );
    expect(ids(filterLearnedVocabulary(groups.week, { ...filters, sort: "alphabetical" }))).toEqual(
      ["adapt", "broaden", "deadline", "draw-down", "odd-one"],
    );
  });

  it("shows due and today before relative dates and falls back to English meanings or examples", () => {
    const { groups } = groupLearnedVocabulary(catalog, progress, now);
    expect(learnedReviewLabel(groups.today[0], now, true)).toBe("Đến hạn ôn");
    expect(learnedReviewLabel(groups.today[1], now, true)).toBe("Hôm nay");
    expect(learnedReviewLabel(groups.today[1], now, false)).toBe("Ôn lại sau 12 giờ");
    const item = catalog.get("odd-one")!;
    expect(learnedVocabularyMeaning(item)).toEqual({ text: item.meaning, language: "en" });
    expect(learnedVocabularyMeaning({ ...item, meaningVi: "khác biệt" })).toEqual({ text: "khác biệt", language: "vi" });
    expect(learnedVocabularyMeaning({ ...item, meaning: "", example: "She was the odd one out." }))
      .toEqual({ text: "She was the odd one out.", language: "en" });
  });
});
