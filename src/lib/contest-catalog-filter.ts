import { contestTabs, type ContestListingState, type ContestTab } from "./contest-listing";

export type ExamKind = "CHUYEN" | "HSG" | "OTHER";
const progressValues = ["todo", "in_progress", "completed"] as const;
const formatValues = ["auto", "writing", "full", "no_listening"] as const;
const sortValues = ["latest", "session", "title", "duration"] as const;

export type ContestStructure = {
  questionCount: number;
  hasWriting: boolean;
  autoScored: boolean;
  excludedListening?: boolean;
  hasListening?: boolean;
};

export type ContestCatalogEntry = {
  slug: string;
  title: string;
  displayTitle: string;
  examKind: ExamKind;
  session: string | null;
  searchText: string;
  durationMinutes: number | null;
  structure?: ContestStructure;
  progress: (typeof progressValues)[number] | null;
  state: ContestListingState;
  includeInEnded: boolean;
};

export type ContestCatalogFilters = {
  tab: ContestTab;
  q: string;
  kind: Exclude<ExamKind, "OTHER"> | "";
  session: string;
  progress: (typeof progressValues)[number] | "";
  format: (typeof formatValues)[number] | "";
  sort: (typeof sortValues)[number];
};

export const defaultContestCatalogFilters: ContestCatalogFilters = {
  tab: "all", q: "", kind: "", session: "", progress: "", format: "", sort: "latest",
};

export const contestCatalogFilterKeys = Object.keys(defaultContestCatalogFilters) as (keyof ContestCatalogFilters)[];

type Query = Record<string, string | string[] | undefined>;
type FilterAccess = { progressAvailable: boolean; listeningEnabled: boolean };
const sessionPattern = /\b((?:19|20)\d{2})\s*[-‐‑‒–—−]\s*((?:19|20)\d{2})\b/u;
const prefixPattern = /^\s*\[(CHUYÊN|HSG)\]\s*/iu;
const titleCollator = new Intl.Collator("vi", { numeric: true });

export function normalizeContestSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/đ/g, "d").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function getContestCatalogTitle(title: string, slug: string, registeredKind?: string) {
  const prefix = title.match(prefixPattern);
  const prefixKind = prefix?.[1].toUpperCase();
  const examKind: ExamKind = registeredKind === "CHUYEN" || registeredKind === "OTHER" ? registeredKind
    : registeredKind === "HSG" || registeredKind === "HSGQG" ? "HSG"
      : prefixKind === "HSG" ? "HSG" : prefixKind === "CHUYÊN" ? "CHUYEN" : "OTHER";
  const year = title.match(sessionPattern) ?? slug.match(sessionPattern);
  const session = year ? `${year[1]}-${year[2]}` : null;
  const normalizedTitle = normalizeContestSearch(title);
  const schoolAlias = normalizedTitle.includes("pho thong nang khieu") ? "ptnk" : "";

  return {
    examKind, session,
    displayTitle: title.replace(prefixPattern, "") || title,
    searchText: normalizeContestSearch(`${title} ${slug} ${session ?? ""} ${schoolAlias}`),
  };
}

export function contestCatalogProgress(attempt: { openId: string | null; submittedId: string | null } | undefined,
  available: boolean): ContestCatalogEntry["progress"] {
  if (!available) return null;
  if (attempt?.openId) return "in_progress";
  return attempt?.submittedId ? "completed" : "todo";
}

export function parseContestCatalogFilters(query: Query, { progressAvailable, listeningEnabled }: FilterAccess): ContestCatalogFilters {
  const { q, kind, session, progress, format, sort, tab } = query;
  const year = typeof session === "string" ? session.match(sessionPattern) : null;
  const selectedFormat = formatValues.find(value => value === format) ?? "";
  return {
    tab: contestTabs.find(option => option.id === tab)?.id ?? "all",
    q: typeof q === "string" ? q.slice(0, 160) : "",
    kind: kind === "CHUYEN" || kind === "HSG" ? kind : "",
    session: year && year[0] === session ? `${year[1]}-${year[2]}` : "",
    progress: progressAvailable ? progressValues.find(value => value === progress) ?? "" : "",
    format: listeningEnabled || selectedFormat === "auto" || selectedFormat === "writing" ? selectedFormat : "",
    sort: sortValues.find(value => value === sort) ?? "latest",
  };
}

export function readContestCatalogUrl(params: Pick<URLSearchParams, "getAll">, access: FilterAccess) {
  const query = Object.fromEntries(contestCatalogFilterKeys.map(key => {
    const values = params.getAll(key);
    return [key, values.length === 1 ? values[0] : undefined];
  }));
  return parseContestCatalogFilters(query, access);
}

export function contestCatalogHref(level: string, filters: ContestCatalogFilters) {
  const params = new URLSearchParams({ level });
  for (const key of contestCatalogFilterKeys) {
    const value = key === "q" ? filters.q.trim() : filters[key];
    if (value !== defaultContestCatalogFilters[key]) params.set(key, value);
  }
  return `/contests?${params}`;
}

export function hasContestCatalogFilters(filters: ContestCatalogFilters) {
  return contestCatalogFilterKeys.some(key => key !== "sort" &&
    (key === "q" ? filters.q.trim() !== "" : filters[key] !== defaultContestCatalogFilters[key]));
}

function matchesFormat(structure: ContestStructure | undefined, format: ContestCatalogFilters["format"]) {
  if (format === "auto") return structure?.autoScored === true;
  if (format === "writing") return structure?.hasWriting === true;
  if (format === "full") return structure?.hasListening === true && !structure.excludedListening;
  if (format === "no_listening") return structure?.excludedListening === true;
  return true;
}

export function filterContestCatalog<T extends ContestCatalogEntry>(entries: readonly T[], filters: ContestCatalogFilters) {
  const words = normalizeContestSearch(filters.q).split(" ").filter(Boolean);
  const results = entries.filter(entry =>
    (filters.tab === "all" || filters.tab === entry.state || (filters.tab === "ended" && entry.includeInEnded)) &&
    (!filters.kind || filters.kind === entry.examKind) &&
    (!filters.session || filters.session === entry.session) &&
    (!filters.progress || filters.progress === entry.progress) &&
    matchesFormat(entry.structure, filters.format) &&
    words.every(word => entry.searchText.includes(word)),
  );
  if (filters.sort === "title") return results.sort((a, b) => titleCollator.compare(a.displayTitle, b.displayTitle));
  if (filters.sort === "session") return results.sort((a, b) => (b.session ?? "").localeCompare(a.session ?? ""));
  if (filters.sort === "duration") return results.sort((a, b) => (a.durationMinutes ?? Infinity) - (b.durationMinutes ?? Infinity));
  return results;
}
