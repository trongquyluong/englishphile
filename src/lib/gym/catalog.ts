import type { GymBank, QuestionType, SkillType } from "@prisma/client";
import { readListeningPracticeLevel } from "@/lib/questions/listening-contract";

export const schoolLevels = { THCS: "THCS", THPT: "THPT" } as const;
export const practiceDifficulties = { easy: "Dễ", medium: "Trung bình", hard: "Khó" } as const;
export const practiceFormats = {
  mcq: "Trắc nghiệm",
  gap: "Điền chỗ trống",
  tf: "Đúng / Sai",
  tfng: "Đúng / Sai / Không có thông tin",
  headings: "Ghép tiêu đề",
  matching: "Ghép cặp",
  gappedText: "Điền đoạn hoặc câu",
  wordBank: "Điền từ cho sẵn",
  ordering: "Sắp xếp đoạn",
  wordForm: "Biến đổi từ",
  guidedCloze: "Điền từ có lựa chọn",
  openCloze: "Điền từ tự do",
  transformation: "Viết lại câu",
  errorId: "Tìm lỗi sai",
  pronunciation: "Phát âm",
  trios: "Điền một từ vào ba câu",
  shortAnswer: "Trả lời ngắn",
  paragraph: "Đoạn văn",
  letter: "Thư / Email",
  summary: "Tóm tắt",
  essay: "Bài luận",
  mixed: "Kết hợp",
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

type CatalogQuestion = { type: QuestionType; metadata?: unknown; options?: unknown };
export type CatalogRow = {
  id: string;
  title: string;
  href: string;
  level?: SchoolLevel;
  number?: number;
  difficulty?: PracticeDifficulty;
  genres?: ListeningGenre[];
  formats: PracticeFormat[];
  search: string;
  score?: string;
  reviewHref?: string;
  feedbackOnly?: boolean;
  draft?: { practiceKey: string; pendingKey: string | null } | { writingKey: string; submittedAt: number | null };
};

const typeFormats: Partial<Record<QuestionType, PracticeFormat>> = {
  MCQ: "mcq", LISTENING_MCQ: "mcq", READING_MCQ: "mcq", LISTENING_SHORT_ANSWER: "gap",
  SHORT_ANSWER: "shortAnswer", OPEN_CLOZE: "openCloze", GUIDED_CLOZE: "guidedCloze",
  WORD_FORMATION: "wordForm", SENTENCE_TRANSFORMATION: "transformation", ERROR_IDENTIFICATION: "errorId",
  PRONUNCIATION_ODD_ONE_OUT: "pronunciation", TRIOS_GAPPED_SENTENCES: "trios",
};

const listeningSchoolLevels = {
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

function taskFormat(question: CatalogQuestion, skill: SkillType): PracticeFormat | undefined {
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
  if (skill === "SENTENCE_TRANSFORMATION" && question.type === "SHORT_ANSWER") return "transformation";
  return typeFormats[question.type];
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

export function classifyProblem(skill: SkillType, questions: CatalogQuestion[], topics: string[], slug?: string) {
  const formats = [...new Set(questions.flatMap((question) => taskFormat(question, skill) ?? []))];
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

export type CatalogParams = Record<string, string | string[] | undefined>;
export const catalogGroups = [
  { key: "level", label: "Cấp học", values: schoolLevels },
  { key: "difficulty", label: "Độ khó", values: practiceDifficulties },
  { key: "format", label: "Dạng bài", values: practiceFormats },
  { key: "genre", label: "Thể loại nghe", values: listeningGenres },
] as const;

export function catalogSelection(params: CatalogParams) {
  function valid(key: string, choices: object) {
    const param = params[key];
    return [...new Set(Array.isArray(param) ? param : param ? [param] : [])].filter((value) => Object.hasOwn(choices, value));
  }

  return {
    level: valid("level", schoolLevels),
    difficulty: valid("difficulty", practiceDifficulties),
    format: valid("format", practiceFormats),
    genre: valid("genre", listeningGenres),
    query: typeof params.q === "string" ? params.q.trim().slice(0, 120) : "",
    page: typeof params.page === "string" && /^\d{1,6}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1,
  };
}

export function filterCatalog(rows: CatalogRow[], filters: ReturnType<typeof catalogSelection>) {
  const search = filters.query.toLocaleLowerCase("vi");
  return rows.filter((row) =>
    (!filters.level.length || (row.level && filters.level.includes(row.level))) &&
    (!filters.difficulty.length || (row.difficulty && filters.difficulty.includes(row.difficulty))) &&
    (!filters.format.length || row.formats.some(format => filters.format.includes(format))) &&
    (!filters.genre.length || row.genres?.some(genre => filters.genre.includes(genre))) &&
    (!search || row.search.toLocaleLowerCase("vi").includes(search)),
  );
}

export function sortCatalog(rows: readonly CatalogRow[]) {
  const levelRank = { THCS: 0, THPT: 1 };
  return [...rows].sort((a, b) =>
    (a.level ? levelRank[a.level] : 2) - (b.level ? levelRank[b.level] : 2) ||
    (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER),
  );
}

export function formatPracticeScore(score: number | null, total: number | null) {
  if (score === null || total === null || !Number.isFinite(score) || !Number.isFinite(total) || total <= 0) return undefined;
  const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
  return format.format(score) + "/" + format.format(total);
}
