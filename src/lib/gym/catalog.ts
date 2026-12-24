import type { GymBank, QuestionType, SkillType } from "@prisma/client";
import { readListeningPracticeLevel } from "@/lib/questions/listening-contract";

export const schoolLevels = { THCS: "THCS", THPT: "THPT" } as const;
export const practiceDifficulties = { easy: "Dễ", medium: "Trung bình", hard: "Khó" } as const;
export const practiceFormats = {
  mcq: "Multiple Choice",
  comprehension: "Reading Comprehension",
  matchingTfng: "Matching & T/F/NG",
  sentenceArrangement: "Sentence Arrangement",
  prepositions: "Prepositions",
  gap: "Gap Fill",
  tf: "True / False",
  tfng: "True / False / Not Given",
  headings: "Matching Headings",
  matching: "Matching",
  gappedText: "Gapped Text",
  wordBank: "Word Bank",
  ordering: "Ordering",
  wordForm: "Word Formation",
  guidedCloze: "Guided Cloze",
  openCloze: "Open Cloze",
  transformation: "Sentence Transformation",
  errorId: "Error Identification",
  pronunciation: "Pronunciation",
  trios: "Trios",
  shortAnswer: "Short Answer",
  paragraph: "Paragraph",
  letter: "Letter / Email",
  summary: "Summary",
  essay: "Essay",
  mixed: "Mixed",
} as const;

export const listeningGenres = {
  ielts: "IELTS",
  cambridgeEnglish: "Cambridge English",
  authentic: "Nguồn thực tế",
  original: "Tự biên soạn",
  other: "Khác",
} as const;

export type ListeningGenre = keyof typeof listeningGenres;
export type SchoolLevel = keyof typeof schoolLevels;
export type PracticeDifficulty = keyof typeof practiceDifficulties;
export type PracticeFormat = keyof typeof practiceFormats;

export const lexicoSkills = [
  "USE_OF_ENGLISH", "PRONUNCIATION", "MULTIPLE_CHOICE", "OPEN_CLOZE", "GUIDED_CLOZE",
  "WORD_FORMATION", "SENTENCE_TRANSFORMATION", "ERROR_IDENTIFICATION", "TRIOS",
  "COLLOCATIONS", "PHRASAL_VERBS", "TRANSITIONS", "GRAMMAR_FOCUS",
] satisfies SkillType[];

export function gymBankForSkill(skill: SkillType): GymBank {
  return skill === "READING" || skill === "LISTENING" || skill === "WRITING" ? skill : "LEXICO";
}

type CatalogQuestion = { type: QuestionType; metadata?: unknown; options?: unknown; prompt?: string; targetSentence?: string | null };
export type CatalogRow = {
  id: string;
  title: string;
  href: string;
  score?: string;
  reviewHref?: string;
  feedbackOnly?: boolean;
  timed?: { active: boolean };
  draft?: { practiceKey: string; pendingKey: string | null } | { writingKey: string; submittedAt: number | null };
};

const typeFormats: Partial<Record<QuestionType, PracticeFormat>> = {
  MCQ: "mcq", LISTENING_MCQ: "mcq", READING_MCQ: "mcq", LISTENING_SHORT_ANSWER: "gap",
  SHORT_ANSWER: "shortAnswer", OPEN_CLOZE: "openCloze", GUIDED_CLOZE: "guidedCloze",
  WORD_FORMATION: "wordForm", SENTENCE_TRANSFORMATION: "transformation", ERROR_IDENTIFICATION: "errorId",
  PRONUNCIATION_ODD_ONE_OUT: "pronunciation", TRIOS_GAPPED_SENTENCES: "trios",
};

export const listeningSchoolLevels = {
  LOWER_SECONDARY_STARTER: "THCS",
  LOWER_SECONDARY_ADVANCED: "THCS",
  UPPER_SECONDARY_ADVANCED: "THPT",
} as const;

const calibratedListening: Partial<Record<string, PracticeDifficulty>> = {
  "keeping-a-conversation-going-v2": "easy",
  "an-outdoor-laboratory-at-a-museum-v2": "medium",
  "drones-on-the-night-shift-v1": "hard",
  "observing-earth-from-orbit-v1": "medium",
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

const readingFormats: Record<string, PracticeFormat> = {
  MCQ: "mcq",
  GUIDED_CLOZE: "guidedCloze",
  OPEN_CLOZE: "openCloze",
  GAPPED_TEXT: "gappedText",
  WORD_BANK: "wordBank",
  TRUE_FALSE: "tf",
  TRUE_FALSE_NOT_GIVEN: "tfng",
  TFNG: "tfng",
  MATCHING: "matching",
  MATCHING_HEADINGS: "headings",
  PARAGRAPH_ORDERING: "ordering",
  SHORT_ANSWER: "shortAnswer",
  MIXED: "mixed",
};

const listeningFormats: Record<string, PracticeFormat> = {
  MULTIPLE_CHOICE: "mcq",
  MCQ: "mcq",
  MATCHING: "matching",
  GAP_FILLING: "gap",
  TRUE_FALSE: "tf",
  TRUE_FALSE_NOT_GIVEN: "tfng",
  TFNG: "tfng",
  SHORT_ANSWER: "shortAnswer",
  MIXED: "mixed",
};

function taggedFormat(value: unknown, choices: Record<string, PracticeFormat>) {
  return typeof value === "string" && Object.hasOwn(choices, value) ? choices[value] : undefined;
}

export function taskFormat(question: CatalogQuestion, skill: SkillType): PracticeFormat | undefined {
  const metadata = record(question.metadata);
  const listening = record(metadata.listening);
  if (skill === "READING") {
    const format = taggedFormat(metadata.readingFormat, readingFormats);
    if (format) return format;
  }
  if (skill === "LISTENING") {
    const format = taggedFormat(listening.practiceFormat, listeningFormats);
    if (format) return format;
    if (listening.exerciseGroup === "TRUE_FALSE") return "tf";
  }
  if (question.type === "LISTENING_MCQ" || question.type === "READING_MCQ" || (question.type === "MCQ" && skill === "READING")) {
    const labels = Array.isArray(question.options) ? question.options.map((option) =>
      String(record(option).text ?? record(option).label ?? "").trim().toLowerCase().replace(/\s+/g, " "),
    ) : [];
    if (labels.includes("true") && labels.includes("false")) {
      if (labels.length === 2) return "tf";
      if (labels.length === 3 && labels.includes("not given")) return "tfng";
    }
  }
  if (isSentenceRewrite(question, skill)) return "transformation";
  return typeFormats[question.type];
}

export function isSentenceRewrite(question: CatalogQuestion, skill: SkillType) {
  if (question.type === "SENTENCE_TRANSFORMATION") return true;
  if (skill !== "SENTENCE_TRANSFORMATION" || question.type !== "SHORT_ANSWER") return false;
  return record(question.metadata).transformationKind === "REWRITE" ||
    Boolean(question.targetSentence?.trim()) ||
    /^(?:Khung câu[：:]|→)/m.test(question.prompt ?? "");
}

export function normalizeCatalogFilters(
  filters: CatalogSelection,
  formats: ReadonlySet<PracticeFormat>,
  genres: ReadonlySet<ListeningGenre>,
): CatalogSelection {
  const format = filters.format.filter(value => formats.has(value as PracticeFormat));
  const genre = filters.genre.filter(value => genres.has(value as ListeningGenre));
  const changed = format.length !== filters.format.length || genre.length !== filters.genre.length;
  return { ...filters, format, genre, page: changed ? 1 : filters.page };
}

function listeningGenre(question: CatalogQuestion): ListeningGenre {
  const listening = record(record(question.metadata).listening);
  const genre = listening.genre;
  if (typeof genre === "string" && Object.hasOwn(listeningGenres, genre)) return genre as ListeningGenre;
  return "other";
}

function taggedLevels(topics: readonly string[]) {
  return (Object.keys(schoolLevels) as SchoolLevel[]).filter(level => topics.some(topic => topic.trim().toUpperCase() === level));
}

function taggedDifficulties(topics: readonly string[]) {
  return (Object.keys(practiceDifficulties) as PracticeDifficulty[]).filter(key =>
    topics.some(topic => topic.trim().toLocaleLowerCase("vi") === practiceDifficulties[key].toLocaleLowerCase("vi")),
  );
}

export function catalogSchoolLevel(topics: readonly string[]) {
  const levels = taggedLevels(topics);
  return levels.length === 1 ? levels[0] : undefined;
}

export function catalogTopicIssue(topics: readonly string[]) {
  if (taggedLevels(topics).length > 1) return "Chọn một cấp học chính cho bài luyện.";
  if (taggedDifficulties(topics).length > 1) return "Chọn một độ khó cho bài luyện.";
}

export function classifyProblem(skill: SkillType, questions: CatalogQuestion[], topics: string[], slug?: string, questionType?: QuestionType) {
  const formats = [...new Set(questions.flatMap((question) => taskFormat(question, skill) ?? []))];
  if (!formats.length && questionType && gymBankForSkill(skill) === "LEXICO") {
    const format = taskFormat({ type: questionType }, skill);
    if (format) formats.push(format);
  }
  if (formats.length > 1) formats.unshift("mixed");

  const levels = new Set(questions.flatMap((question) => readListeningPracticeLevel(question.metadata) ?? []));
  const [listeningLevel] = levels;
  const explicitLevel = catalogSchoolLevel(topics);
  const explicitDifficulties = taggedDifficulties(topics);
  return {
    level: skill === "LISTENING" && levels.size === 1 && listeningLevel ? listeningSchoolLevels[listeningLevel] :
      explicitLevel,
    difficulty: explicitDifficulties.length === 1 ? explicitDifficulties[0] :
      skill === "LISTENING" && slug && Object.hasOwn(calibratedListening, slug) ? calibratedListening[slug] : undefined,
    formats,
    ...(skill === "LISTENING" ? { genres: [...new Set(questions.map(listeningGenre))] } : {}),
  };
}

const lexicoFormatTitles: Partial<Record<PracticeFormat, string>> = {
  mcq: "MCQ",
  guidedCloze: "GUIDED CLOZE",
  openCloze: "OPEN CLOZE",
  wordForm: "WORD FORMATION",
  transformation: "SENTENCE TRANSFORMATION",
  errorId: "ERROR IDENTIFICATION",
  pronunciation: "PRONUNCIATION",
  trios: "TRIOS",
  shortAnswer: "SHORT ANSWER",
  mixed: "MIXED",
};

export function lexicoDisplayTitle(
  problem: { title: string; gymNumber: number | null; skillType: SkillType },
  formats: readonly PracticeFormat[],
) {
  const format = formats[0] && lexicoFormatTitles[formats[0]];
  return gymBankForSkill(problem.skillType) === "LEXICO" && problem.gymNumber && format
    ? format + " " + problem.gymNumber
    : problem.title;
}

export type CatalogParams = Record<string, string | string[] | undefined>;
export const catalogGroups = [
  { key: "difficulty", label: "Độ khó", values: practiceDifficulties },
  { key: "format", label: "Dạng bài", values: practiceFormats },
  { key: "genre", label: "Thể loại nghe", values: listeningGenres },
] as const;

export type CatalogFilter = (typeof catalogGroups)[number]["key"];
export const catalogStatuses = { new: "Chưa làm", done: "Đã làm" } as const;
export type CatalogStatus = keyof typeof catalogStatuses;
export type CatalogSelection = Record<CatalogFilter, string[]> & { level?: SchoolLevel; query?: string; status?: CatalogStatus; page: number };
export type CatalogCounts = Record<SchoolLevel, number>;
export type CatalogPage = {
  counts: CatalogCounts;
  pendingFilters?: CatalogSelection;
  selected?: {
    filters: CatalogSelection & { level: SchoolLevel };
    formats: Set<PracticeFormat>;
    genres: Set<ListeningGenre>;
    count: number;
    page: number;
    pages: number;
    rows: CatalogRow[];
    randomHref?: string;
  };
};

export const catalogPageSize = 24;

export function catalogSelection(params: CatalogParams, showGenres = false, showProgress = false): CatalogSelection {
  const level = params.level;
  // Reject ambiguous URLs, including multiple occurrences of the same level.
  const selectedLevel = level === "THCS" || level === "THPT" ? level : undefined;
  function valid(key: CatalogFilter, choices: object) {
    const param = params[key];
    return [...new Set(Array.isArray(param) ? param : param ? [param] : [])].filter((value) => Object.hasOwn(choices, value));
  }

  return {
    level: selectedLevel,
    ...(showProgress && typeof params.q === "string" ? { query: params.q.trim().slice(0, 120) } : {}),
    ...(showProgress && (params.status === "new" || params.status === "done") ? { status: params.status } : {}),
    difficulty: valid("difficulty", practiceDifficulties),
    format: valid("format", practiceFormats),
    genre: showGenres ? valid("genre", listeningGenres) : [],
    page: typeof params.page === "string" && /^\d{1,6}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1,
  };
}

export function catalogHref(base: string, selection: Partial<CatalogSelection>) {
  const query = new URLSearchParams();
  if (selection.level) query.set("level", selection.level);
  for (const { key } of catalogGroups) selection[key]?.forEach(value => query.append(key, value));
  if (selection.query) query.set("q", selection.query);
  if (selection.status) query.set("status", selection.status);
  if (selection.page && selection.page > 1) query.set("page", String(selection.page));
  return query.size ? base + "?" + query : base;
}

type CatalogClassification = {
  difficulty?: PracticeDifficulty;
  formats: PracticeFormat[];
  genres?: ListeningGenre[];
};

export function matchCatalogFilters(row: CatalogClassification, filters: CatalogSelection) {
  return (
    (!filters.difficulty.length || (row.difficulty && filters.difficulty.includes(row.difficulty))) &&
    (!filters.format.length || row.formats.some(format => filters.format.includes(format))) &&
    (!filters.genre.length || row.genres?.some(genre => filters.genre.includes(genre)))
  );
}

export function foldCatalogSearch(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/(\p{L})&(?=\p{L})/gu, "$1")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function matchCatalogSearch(search: string, title: string, formats: readonly PracticeFormat[]) {
  const searchable = foldCatalogSearch([title, ...formats.map(format => practiceFormats[format])].join(" "));
  return search.split(" ").every(word => searchable.includes(word));
}

export function catalogPagination(count: number, requested: number) {
  const pages = Math.max(1, Math.ceil(count / catalogPageSize));
  return { page: Math.min(requested, pages), pages };
}

export function formatPracticeScore(score: number | null, total: number | null) {
  if (score === null || total === null || !Number.isFinite(score) || !Number.isFinite(total) || total <= 0) return undefined;
  const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
  return format.format(score) + "/" + format.format(total);
}

export const gymPathBySkill = {
  READING: "/gym/reading",
  LISTENING: "/gym/listening",
  WRITING: "/gym/writing",
  USE_OF_ENGLISH: "/gym/use-of-english",
} satisfies Partial<Record<SkillType, string>>;

export function legacyGymCatalogHref(params: CatalogParams, listeningEnabled: boolean) {
  const { mode, skill } = params;
  const bank = Object.entries(gymPathBySkill).find(([key, path]) =>
    (mode === undefined || mode === path.slice("/gym/".length)) &&
    (skill === undefined || skill === key) &&
    (mode !== undefined || skill !== undefined),
  );
  if (!bank || (!listeningEnabled && bank[0] === "LISTENING")) return;

  // Keep queries using the legacy search, taxonomy, progress and admin workflows.
  if (Object.keys(params).some(key => params[key] && !["mode", "skill", "level", "format", "genre", "difficulty", "page"].includes(key))) return;
  const difficulties = Array.isArray(params.difficulty) ? params.difficulty : [params.difficulty];
  if (difficulties.some(value => value && !Object.hasOwn(practiceDifficulties, value))) return;

  return catalogHref(bank[1], catalogSelection(params, bank[0] === "LISTENING"));
}
