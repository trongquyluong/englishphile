import { meaningLanguage, normalizeVocabularySearch, vocabularyMeaning, type KindFilter, type Level, type Progress, type StudyItem } from "./model";

export const learnedFilters = {
  today: "Hôm nay",
  week: "7 ngày qua",
  due: "Đến hạn ôn",
  all: "Tất cả đã học",
} as const;

export type LearnedFilter = keyof typeof learnedFilters;
export type LearnedSort = "recent" | "due" | "alphabetical";
export type LearnedItem = { item: StudyItem; dueAt: number; lastReviewedAt?: number };
export type LearnedGroups = Record<LearnedFilter, LearnedItem[]>;

export function groupLearnedVocabulary(catalog: ReadonlyMap<string, StudyItem>, progress: Progress, now: number) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);

  const groups: LearnedGroups = { today: [], week: [], due: [], all: [] };
  let hasUnloadedItems = false;
  let hasUnloadedDue = false;
  for (const [id, { dueAt, attempts, lastReviewedAt }] of Object.entries(progress)) {
    const isDue = dueAt <= now;
    if (!isDue && attempts === 0) continue;
    const item = catalog.get(id);
    if (!item) {
      hasUnloadedItems = true;
      hasUnloadedDue ||= isDue;
      continue;
    }

    const row = { item, dueAt, lastReviewedAt };
    if (isDue) groups.due.push(row);
    if (attempts === 0) continue;
    groups.all.push(row);
    if (lastReviewedAt === undefined || lastReviewedAt > now) continue;
    if (lastReviewedAt >= startOfToday.getTime()) groups.today.push(row);
    if (lastReviewedAt >= startOfWeek.getTime()) groups.week.push(row);
  }
  return { groups, hasUnloadedItems, hasUnloadedDue };
}

const terms = new Intl.Collator("en", { sensitivity: "base" });
const sorts: Record<LearnedSort, (left: LearnedItem, right: LearnedItem) => number> = {
  recent: (left, right) => (right.lastReviewedAt ?? 0) - (left.lastReviewedAt ?? 0),
  due: (left, right) => left.dueAt - right.dueAt,
  alphabetical: () => 0,
};

export function filterLearnedVocabulary(rows: readonly LearnedItem[], filters: {
  level: Level | "all";
  kind: KindFilter;
  query: string;
  sort: LearnedSort;
}) {
  const { level, kind, query, sort } = filters;
  const words = normalizeVocabularySearch(query).split(/\s+/).filter(Boolean);
  return rows.filter(({ item }) => {
    if ((level !== "all" && item.level !== level) || (kind !== "all" && item.kind !== kind)) return false;
    if (!words.length) return true;
    const searchable = normalizeVocabularySearch(`${item.term} ${vocabularyMeaning(item)}`);
    return words.every((word) => searchable.includes(word));
  }).sort((left, right) =>
    sorts[sort](left, right) || terms.compare(left.item.term, right.item.term) || terms.compare(left.item.id, right.item.id),
  );
}

export function learnedVocabularyMeaning(item: StudyItem) {
  const meaning = vocabularyMeaning(item).trim();
  return meaning ? { text: meaning, language: meaningLanguage(item) }
    : { text: item.example?.trim(), language: "en" as const };
}

export function learnedReviewLabel(row: LearnedItem, now: number, reviewedToday: boolean) {
  const remaining = row.dueAt - now;
  if (remaining <= 0) return learnedFilters.due;
  if (reviewedToday) return learnedFilters.today;
  const minutes = Math.ceil(remaining / 60_000);
  if (minutes < 60) return `Ôn lại sau ${minutes} phút`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `Ôn lại sau ${hours} giờ`;
  return `Ôn lại sau ${Math.ceil(hours / 24)} ngày`;
}
