import type { CatalogParams, PracticeDifficulty, SchoolLevel } from "@/lib/gym/catalog";
import { practiceDifficulties } from "@/lib/gym/catalog";

export const writingFormatLabels = {
  paragraph: "Paragraph",
  letter: "Letter / Email",
  essay: "Essay",
  story: "Story",
  summary: "Summary",
  report: "Report",
  transformation: "Sentence Transformation",
} as const;

type WritingFormat = keyof typeof writingFormatLabels;
export type WritingStatus = "new" | "draft" | "graded" | "saved";
type WritingFilters = {
  level: SchoolLevel;
  format: WritingFormat | "all";
  query: string;
  difficulty: PracticeDifficulty | "";
  status: WritingStatus | "";
};

export const writingFormatsByLevel = {
  THCS: ["paragraph", "letter", "essay", "story", "transformation"],
  THPT: ["summary", "report", "essay", "transformation"],
} as const satisfies Record<SchoolLevel, readonly WritingFormat[]>;

export const writingStatusLabels: Record<WritingStatus, string> = {
  new: "Chưa làm",
  draft: "Đang viết nháp",
  graded: "Đã chấm",
  saved: "Đã lưu, chưa chấm",
};

export type WritingCatalogRow = {
  slug: string;
  level: SchoolLevel;
  format: Exclude<WritingFormat, "transformation">;
  difficulty: PracticeDifficulty;
  title: string;
  topic: string;
  essayType: string;
  target: string;
  examOrigin: string;
  progress?: {
    draftKey: string;
    submittedAt: number | null;
    reviewHref?: string;
    bestScore?: string;
    status: "new" | "graded" | "saved";
  };
};

export function readWritingFilters(params: CatalogParams): WritingFilters {
  const level = params.level === "THPT" ? "THPT" : "THCS";
  const formats: readonly string[] = writingFormatsByLevel[level];
  return {
    level,
    format: typeof params.format === "string" && formats.includes(params.format) ? params.format as WritingFormat : "all",
    query: typeof params.q === "string" ? params.q.slice(0, 120) : "",
    difficulty: typeof params.difficulty === "string" && Object.hasOwn(practiceDifficulties, params.difficulty)
      ? params.difficulty as PracticeDifficulty : "",
    status: typeof params.status === "string" && Object.hasOwn(writingStatusLabels, params.status)
      ? params.status as WritingStatus : "",
  };
}

export function writingCatalogHref({ level, format, query, difficulty, status }: WritingFilters) {
  const params = new URLSearchParams({ level });
  if (format !== "all") params.set("format", format);
  if (query.trim()) params.set("q", query);
  if (difficulty) params.set("difficulty", difficulty);
  if (status) params.set("status", status);
  return "/gym/writing?" + params;
}

export function writingPromptHref(slug: string) {
  return "/gym/writing/grader?" + new URLSearchParams({ prompt: slug });
}

export function writingRowStatus(row: WritingCatalogRow, draftTimestamp?: number): WritingStatus {
  if (draftTimestamp !== undefined && draftTimestamp > (row.progress?.submittedAt ?? -1)) return "draft";
  return row.progress?.status ?? "new";
}

function fold(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/(\p{L})&(?=\p{L})/gu, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function filterWritingRows(
  rows: WritingCatalogRow[],
  filters: WritingFilters,
  drafts: ReadonlyMap<string, number>,
) {
  const words = fold(filters.query).split(" ").filter(Boolean);
  return rows.filter(row => {
    if (filters.level !== row.level ||
      (filters.format !== "all" && filters.format !== row.format) ||
      (filters.difficulty && filters.difficulty !== row.difficulty) ||
      (filters.status && filters.status !== writingRowStatus(row, drafts.get(row.slug)))) return false;
    if (!words.length) return true;
    const searchable = fold([row.title, row.topic, row.examOrigin, row.essayType].join(" "));
    return words.every(word => searchable.includes(word));
  });
}
