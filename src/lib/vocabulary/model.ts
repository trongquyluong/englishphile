export const vocabularyLevels = ["B1", "B2", "C1", "C2"] as const;
export const vocabularyKinds = ["word", "collocation", "phrasal", "expression"] as const;

export type Level = (typeof vocabularyLevels)[number];
export type Kind = (typeof vocabularyKinds)[number];
export type KindFilter = Kind | "all";
export type Mode = "review" | "flashcards" | "match" | "recall";

export const kindLabels: Record<KindFilter, string> = {
  all: "Tất cả",
  word: "Từ đơn",
  collocation: "Kết hợp từ",
  phrasal: "Cụm động từ",
  expression: "Thành ngữ & cụm cố định",
};

export const kindFilterLabels: Record<KindFilter, string> = {
  ...kindLabels,
  expression: "Thành ngữ, cụm cố định",
};

export type Gap = {
  sentence: string;
  answers: string[];
};

export type VocabularyItem = {
  id: string;
  level: Level;
  kind: Kind;
  topic: string;
  term: string;
  meaning: string;
  note: string;
  gaps: [Gap, Gap];
};

export type StudyItem = Omit<VocabularyItem, "level" | "note" | "gaps"> & {
  level: Level | null;
  note?: string;
  gaps?: VocabularyItem["gaps"];
  example?: string;
  partOfSpeech?: string;
  source?: "englishcue" | "wordnet";
  meaningVi?: string;
  meaningLanguage?: "vi" | "en";
};

export function vocabularyMeaning(item: StudyItem) {
  return item.meaningVi?.trim() || item.meaning;
}

export function meaningLanguage(item: StudyItem) {
  if (item.meaningVi?.trim()) return "vi";
  return item.meaningLanguage ?? (item.source ? "en" : "vi");
}

export const sessionSize = 10;
export const matchRoundSize = 4;

export type Outcome = "again" | "recognized" | "recalled";
export type ReviewProgress = { stage: number; dueAt: number; attempts: number; lastReviewedAt?: number };
export type Progress = Record<string, ReviewProgress>;
export const masteredVocabularyStage = 4;

const day = 24 * 60 * 60 * 1000;
const reviewIntervals = [1, 3, 7, 14];
const maxAttempts = 2_147_483_647; // PostgreSQL Int
const maxTimestamp = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

export function isLevel(value: unknown): value is Level {
  return vocabularyLevels.some((level) => level === value);
}

export function isKind(value: unknown): value is Kind {
  return vocabularyKinds.some((kind) => kind === value);
}

export function normalizeAnswer(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").trim().replace(/[.!?]+$/, "").trim().replace(/\s+/g, " ");
}

export function normalizeVocabularySearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d").trim();
}

export function matchesAnswer(input: string, answers: string[]) {
  const normalized = normalizeAnswer(input);
  return normalized.length > 0 && answers.some((answer) => normalizeAnswer(answer) === normalized);
}

export function isVocabularyItemId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z][a-z0-9-]{2,80}$/.test(id) &&
    id !== "constructor" && id !== "prototype";
}

function isVocabularyTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maxTimestamp;
}

export function isVocabularyReviewTimestamp(value: unknown): value is number {
  return isVocabularyTimestamp(value) && value > 0;
}

export function isReviewProgress(value: unknown): value is ReviewProgress {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { stage, dueAt, attempts } = value as Partial<Record<keyof ReviewProgress, unknown>>;
  return typeof stage === "number" && Number.isInteger(stage) && stage >= 0 && stage <= reviewIntervals.length &&
    isVocabularyTimestamp(dueAt) &&
    typeof attempts === "number" && Number.isSafeInteger(attempts) && attempts >= 0 && attempts <= maxAttempts &&
    (attempts > 0 || stage === 0);
}

export function sanitizeProgress(rows: unknown): Progress {
  if (!rows || typeof rows !== "object" || Array.isArray(rows)) return {};
  const entries: [string, ReviewProgress][] = [];
  for (const [id, value] of Object.entries(rows)) {
    if (isVocabularyItemId(id) && isReviewProgress(value)) {
      const { stage, dueAt, attempts, lastReviewedAt } = value;
      const row = { stage, dueAt, attempts };
      entries.push([id, attempts > 0 && isVocabularyReviewTimestamp(lastReviewedAt) ? { ...row, lastReviewedAt } : row]);
    }
  }
  return Object.fromEntries(entries);
}

export function readProgress(raw: string): Progress {
  try {
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function nextReview(previous: Progress[string] | undefined, outcome: Outcome, now: number): Progress[string] {
  const attempts = Math.min((previous?.attempts ?? 0) + 1, maxAttempts);
  if (outcome === "again") {
    return { stage: 0, dueAt: now + 10 * 60 * 1000, attempts };
  }
  if (previous && previous.dueAt > now) {
    return { ...previous, attempts };
  }
  if (outcome === "recognized") {
    return { stage: previous?.stage ?? 0, dueAt: now + day, attempts };
  }
  const stage = Math.min((previous?.stage ?? 0) + 1, reviewIntervals.length);
  return { stage, dueAt: now + reviewIntervals[stage - 1] * day, attempts };
}

export type PracticeStep = { item: StudyItem; activity: "flashcard" | "recall"; gapIndex: 0 | 1 };

export function shuffle<T>(items: readonly T[], random = Math.random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export type MatchGroup = { terms: StudyItem[]; meanings: StudyItem[] };

function normalizeMatchLabel(value: string) {
  return normalizeAnswer(value).replace(/[\p{P}\s]+/gu, "");
}

function normalizeMatchTerm(term: string) {
  return normalizeMatchLabel(term.replace(/\b(?:some(?:one|body|thing)|sb|sth)\b/gi, ""));
}

export function buildMatchGroups(steps: readonly PracticeStep[], random = Math.random): MatchGroup[] {
  const rounds: StudyItem[][] = [];
  for (const { item } of steps) {
    const term = normalizeMatchTerm(item.term);
    const meaning = normalizeMatchLabel(vocabularyMeaning(item));
    const round = rounds.find((items) => items.length < matchRoundSize && items.every((other) =>
      normalizeMatchTerm(other.term) !== term && normalizeMatchLabel(vocabularyMeaning(other)) !== meaning,
    ));
    if (round) round.push(item);
    else rounds.push([item]);
  }
  return rounds.map((terms) => ({ terms, meanings: shuffle(terms, random) }));
}

export function partitionStudyDeck(items: readonly StudyItem[], progress: Progress, now: number) {
  const due = items.filter((item) => progress[item.id]?.dueAt <= now);
  const fresh = items.filter((item) => !progress[item.id]);
  const learned = items.filter((item) => (progress[item.id]?.attempts ?? 0) > 0).length;
  return { due, fresh, learned };
}

export function buildSession(items: readonly StudyItem[], progress: Progress, mode: Mode, now: number, random = Math.random) {
  const due = items.filter((item) => progress[item.id] && progress[item.id].dueAt <= now);
  due.sort((left, right) => progress[left.id].dueAt - progress[right.id].dueAt);
  const fresh = shuffle(items.filter((item) => !progress[item.id]), random);
  const future = shuffle(items.filter((item) => progress[item.id]?.dueAt > now), random);
  const selected = [...due, ...fresh, ...future].slice(0, sessionSize);
  const attempts = (item: StudyItem) => progress[item.id]?.attempts ?? 0;
  const recall = (item: StudyItem, gapIndex: 0 | 1): PracticeStep => ({ item, activity: "recall", gapIndex });
  const card = (item: StudyItem): PracticeStep => ({ item, activity: "flashcard", gapIndex: 0 });

  if (mode === "review") {
    const introduced = selected.filter((item) => attempts(item) === 0);
    const returning = selected.filter((item) => attempts(item) > 0);
    return [
      ...introduced.map(card),
      ...returning.map((item) => recall(item, attempts(item) % 2 === 0 ? 0 : 1)),
      ...shuffle(introduced, random).map((item) => recall(item, 1)),
    ];
  }
  return selected.map((item) => mode === "flashcards" ? card(item) : recall(item, attempts(item) % 2 === 0 ? 0 : 1));
}
