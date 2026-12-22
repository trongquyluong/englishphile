import { createHash, createHmac } from "node:crypto";
import { getAuthSecret } from "@/lib/config";
import { contestEducation } from "@/lib/contest-education";
import { learnerPaper, mockPaperSchema, mockPaperSettings, type LearnerPaper, type MockPaper, type MockQuestion } from "@/lib/timed-mock/paper";
import { describeMockWritingTask, mockWritingSource } from "@/lib/timed-mock/writing-task";
import type { WritingPrompt } from "@/lib/writing-prompts";
import { practiceFormats, type PracticeDifficulty, type PracticeFormat, type SchoolLevel } from "./catalog";

export type ContestPaperRow = {
  id: string;
  slug: string;
  title: string;
  sourceName: string | null;
  createdAt: Date;
  timedMockPaper: { paper: unknown } | null;
};

type Section = MockPaper["sections"][number];
type WritingQuestion = Extract<MockQuestion, { type: "writing" }>;
type WritingFormat = NonNullable<WritingPrompt["writingFormat"]>;
type ObjectiveFormat = NonNullable<Section["gymFormat"]> | "transformation" | "pronunciation" |
  "prepositions" | "comprehension" | "gappedText" | "matchingTfng" | "sentenceArrangement" | "shortAnswer";
type ObjectiveBank = "reading" | "use-of-english";

type SectionMetadata = Pick<Section, "id" | "category" | "title" | "instructions" | "gymFormat"> & {
  passage?: unknown;
  supplementalPassage?: unknown;
  numberedLines?: unknown;
  wordBank?: unknown;
  sharedOptions?: unknown;
  subjectGroups?: Pick<NonNullable<Section["subjectGroups"]>[number], "title" | "instructions">[];
  questions: (Pick<MockQuestion, "type" | "id"> & {
    unscored?: true;
    choices?: { id: string; text?: string }[];
  })[];
};

type PracticePaperMetadata = {
  registration?: Pick<NonNullable<MockPaper["registration"]>, "slug" | "level" | "kind">;
  sections: SectionMetadata[];
};

export type ContestPracticeIndexRow = Pick<ContestPaperRow, "id" | "slug" | "createdAt"> & { paper: PracticePaperMetadata };

export type ContestPracticeCard = {
  id: string;
  contestId: string;
  sectionId: string;
  bank: ObjectiveBank;
  title: string;
  level: SchoolLevel;
  format: ObjectiveFormat;
  difficulty: PracticeDifficulty;
  previousIds?: string[];
};
const writingNames: Record<WritingFormat, string> = {
  paragraph: "Paragraph", letter: "Letter", essay: "Essay", story: "Story", summary: "Summary", report: "Report",
};

export type ProjectedWritingPrompt = WritingPrompt & {
  level: SchoolLevel;
  writingFormat: WritingFormat;
  sourceTitle: string;
  examOrigin: string;
  topic: string;
  practiceDifficulty: PracticeDifficulty;
  rubric: string;
  task: ReturnType<typeof describeMockWritingTask>;
};

function legacyWritingFormat(question: WritingQuestion, choice?: WritingQuestion["choices"][number]): WritingFormat {
  const instructions = choice ? [choice.id, choice.instructions, choice.prompt].join(" ") : question.prompt;
  const form = instructions.match(/\b(?:write|compose|produce|draft|give|prepare)\b[^.\n]{0,75}?\b(paragraph|essay|letter|e-mail|email|story|summary|report)\b/i)?.[1]?.toLowerCase();
  if (form === "email" || form === "e-mail") return "letter";
  if (form && Object.hasOwn(writingNames, form)) return form as WritingFormat;
  if (choice && Object.hasOwn(writingNames, choice.id)) return choice.id as WritingFormat;
  if (/\b(?:letter|email)\b/i.test(question.id)) return "letter";
  return "essay";
}

function legacyWritingLength(statement: string) {
  const range = statement.match(/\b(\d{2,4})\s*(?:[-–—]|to)\s*(\d{2,4})\s+words?\b/i);
  if (range && Number(range[1]) <= Number(range[2])) {
    return { kind: "range" as const, min: Number(range[1]), max: Number(range[2]) };
  }
  const minimum = statement.match(/\b(?:at least|a minimum of|no fewer than)\s+(\d{2,4})\s+words?\b/i);
  if (minimum) return { kind: "minimum" as const, min: Number(minimum[1]) };
  const target = statement.match(/\b(?:about|around|approximately)\s+(\d{2,4})\s+words?\b/i);
  if (target) return { kind: "target" as const, min: Number(target[1]), max: Number(target[1]) };
}

function schoolLevel(contest: { slug: string }, paper: PracticePaperMetadata): SchoolLevel | undefined {
  if (paper.registration) {
    if (paper.registration.slug !== contest.slug) return;
    const { level } = paper.registration;
    return level === "THCS" || level === "THPT" ? level : undefined;
  }
  if ((contestEducation.thcs.slugs as readonly string[]).includes(contest.slug)) return "THCS";
  if ((contestEducation.thpt.slugs as readonly string[]).includes(contest.slug)) return "THPT";
}

function sectionContext(section: SectionMetadata) {
  return [section.id, section.title, section.instructions,
    ...(section.subjectGroups ?? []).flatMap(group => [group.title, group.instructions])].join(" ").replaceAll("_", " ");
}

const arrangement = /\b(?:sentence|paragraph)[ -]?(?:arrangement|ordering|reordering)\b|\b(?:order|arrange|reorder) (?:the |these )?(?:sentences|paragraphs|utterances)\b|\bput (?:the |these )?(?:sentences|paragraphs) in (?:the )?(?:correct|right) order\b|sắp xếp (?:câu|đoạn)|xếp câu theo thứ tự/i;
const transformation = /\b(?:sentence[ -](?:rewrit(?:e|ing)|transformation)|rewrite (?:the |each )?sentences?|same meaning as|meaning stays the same)\b|(?:viết lại|viết tiếp|biến đổi) (?:câu|với từ|theo phần)/i;
const errorCorrection = /\b(?:error[ -](?:identification|correction)|(?:find|identify|correct) (?:and correct )?(?:the |each )?(?:errors?|mistakes?))\b|sửa lỗi|tìm (?:lỗi|phần gạch chân sai)/i;
const wordFormation = /\b(?:word[ -]?form(?:ation)?|(?:correct|appropriate) forms? of|words? (?:given|in brackets|in parentheses))\b|cấu tạo từ|biến đổi từ|dạng đúng của từ/i;

function readingFormat(section: SectionMetadata): ObjectiveFormat {
  const context = sectionContext(section);
  const allText = section.questions.every(question => question.type === "text");
  const trueFalse = section.questions.some(({ choices }) => {
    const labels = choices?.map(choice => choice.text?.trim().toLowerCase()) ?? [];
    return labels.some(label => label === "true" || label === "yes") && labels.some(label => label === "false" || label === "no");
  });
  if (arrangement.test(context)) return "sentenceArrangement";
  if (/\bgapped[ -]text\b|(?:sentences|paragraphs) (?:have been |are |were )?(?:removed|missing)|(?:sentences|paragraphs) (?:fits?|goes?|belong) (?:into |in )?(?:each|which)|(?:sentence|paragraph) (?:for|to fill) each gap|ghép (?:câu|đoạn)|(?:câu|đoạn) trong danh sách/i.test(context)) return "gappedText";
  if (trueFalse || /\b(?:true\W+false|not given|tfng|match(?:ing)? (?:the |each )?(?:headings?|information|statements?|paragraphs?|people|texts?)|matching)\b|ghép (?:tiêu đề|thông tin)|đúng\W+sai/i.test(context)) return "matchingTfng";
  if (section.gymFormat === "openCloze" || /\bopen[ -]cloze\b|điền (?:từ tự do|một từ)|mỗi chỗ trống một từ/i.test(context)) return "openCloze";
  if (section.gymFormat === "guidedCloze" || section.wordBank || /guided[ -]cloze|điền từ có lựa chọn/i.test(context)) return "guidedCloze";
  if (/\bcloze\b|\b(?:fill|complete)[^.]{0,80}\b(?:blanks?|gaps?)\b|\b(?:word|option) (?:for|in|fits?) (?:each|the) (?:blank|gap)|điền (?:từ|vào) chỗ trống/i.test(context)) {
    return allText ? "openCloze" : "guidedCloze";
  }
  if (section.sharedOptions && (section.passage || section.supplementalPassage)) return "matchingTfng";
  return allText ? "shortAnswer" : "comprehension";
}

function lexicoFormat(section: SectionMetadata, question: SectionMetadata["questions"][number], context: string): ObjectiveFormat {
  if (question.type === "correction" || section.numberedLines) return "errorId";
  const label = [context, question.id].join(" ");
  if (errorCorrection.test(context)) return "errorId";
  if (/\b(?:phonology|phonetics|pronunciation|word stress|stress pattern|underlined (?:part|sound)|stressed syllable)\b|ngữ âm|trọng âm|phát âm/i.test(label)) return "pronunciation";
  if (arrangement.test(context)) return "sentenceArrangement";
  if (transformation.test(label) || (section.category === "WRITING" && question.type === "text")) return "transformation";
  if (/\bprepositions?\b|giới từ/i.test(label)) return "prepositions";
  if (section.gymFormat) return section.gymFormat;
  const cloze = Boolean(section.passage) && /\b(?:cloze|blank|gap|passage)\b|điền từ/i.test(context);
  if (question.type === "choice") return cloze || section.wordBank ? "guidedCloze" : "mcq";
  if (wordFormation.test(context)) return "wordForm";
  if (section.wordBank || section.sharedOptions) return "guidedCloze";
  return "openCloze";
}

function sectionExercises(section: SectionMetadata) {
  const groups = new Map<ObjectiveFormat, number[]>();
  if (section.category === "LISTENING") return groups;
  const reading = section.category === "READING" ? readingFormat(section) : undefined;
  const context = sectionContext(section);
  section.questions.forEach((question, index) => {
    if (question.type === "writing") return;
    const format = reading ?? lexicoFormat(section, question, context);
    const indices = groups.get(format) ?? [];
    indices.push(index);
    groups.set(format, indices);
  });
  // Voided items remain visible as context. Their points are handled by the mock scorer.
  return groups;
}

// PR #93 links encoded the old classifier. Keep those links resolvable when
// a section acquires a more specific label or splits into several exercises.
function previousExercises(section: SectionMetadata) {
  const groups = new Map<ObjectiveFormat, number[]>();
  const context = [section.id, section.title, section.instructions].join(" ");
  section.questions.forEach((question, index) => {
    let format: ObjectiveFormat | undefined;
    if (section.category === "WRITING" && question.type === "text") format = "transformation";
    if (section.category === "LEXICO_GRAMMAR" && question.type !== "writing") {
      const cloze = Boolean(section.passage) && /\b(?:cloze|blank|gap|passage)\b/i.test(context);
      if (question.type === "correction" || section.numberedLines) format = "errorId";
      else if (section.gymFormat) format = section.gymFormat;
      else if (/\b(?:error identification|find (?:and correct )?the (?:errors?|mistakes?))\b/i.test(context)) format = "errorId";
      else if (question.type === "choice") format = cloze || section.wordBank ? "guidedCloze" : "mcq";
      else if (/\b(?:word[ -]?form(?:ation)?|(?:correct|appropriate) forms? of|words? (?:given|in brackets|in parentheses))\b/i.test(context)) format = "wordForm";
      else format = section.wordBank || section.sharedOptions ? "guidedCloze" : "openCloze";
    }
    if (format) groups.set(format, [...(groups.get(format) ?? []), index]);
  });
  return groups;
}

function orderedContests<T extends Pick<ContestPaperRow, "id" | "createdAt">>(rows: readonly T[]) {
  return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id, "en"));
}

function practiceId(contestId: string, sectionId: string, format: PracticeFormat) {
  return createHash("sha256").update(JSON.stringify([contestId, sectionId, format])).digest("hex").slice(0, 32);
}

export function projectContestPracticeIndex(rows: readonly ContestPracticeIndexRow[]): ContestPracticeCard[] {
  const counters = new Map<string, number>();
  return orderedContests(rows).flatMap(contest => {
    const level = schoolLevel(contest, contest.paper);
    if (!level) return [];
    const difficulty = contest.paper.registration?.kind === "CHUYEN" ? "medium" : "hard";
    return contest.paper.sections.flatMap(section => {
      const exercises = sectionExercises(section);
      const previous = previousExercises(section);
      return [...exercises].map(([format, positions]) => {
        const bank = section.category === "READING" ? "reading" : "use-of-english";
        const key = [bank, level, format].join(":");
        const number = (counters.get(key) ?? 0) + 1;
        counters.set(key, number);
        const label = format === "mcq" ? "MCQ" : practiceFormats[format];
        const previousIds = [...previous].flatMap(([oldFormat, indices]) =>
          !exercises.has(oldFormat) && positions.includes(indices[0]) ? [practiceId(contest.id, section.id, oldFormat)] : [],
        );
        return {
          id: practiceId(contest.id, section.id, format), contestId: contest.id, sectionId: section.id,
          title: bank === "reading" ? `[${level}] Reading – ${label} ${number}` : `[${level}] ${label} ${number}`,
          bank, level, format, difficulty, ...(previousIds.length ? { previousIds } : {}),
        } satisfies ContestPracticeCard;
      });
    });
  });
}

export type ProjectedPractice = ContestPracticeCard & { paper: MockPaper; attribution: string[] };

export function materializeContestPractice(card: ContestPracticeCard, contest: ContestPaperRow, paper: MockPaper): ProjectedPractice | undefined {
  if (card.contestId !== contest.id || card.level !== schoolLevel(contest, paper)) return;
  const section = paper.sections.find(item => item.id === card.sectionId);
  if (!section) return;
  const indices = sectionExercises(section).get(card.format);
  if (!indices) return;
  const subjectGroups = section.subjectGroups?.flatMap(group => {
    const first = indices.findIndex(index => index + 1 >= group.first && index + 1 <= group.last);
    if (first < 0) return [];
    const last = indices.findLastIndex(index => index + 1 <= group.last);
    return [{ ...group, first: first + 1, last: last + 1 }];
  });
  const attribution = [contest.title, contest.sourceName, contest.slug, paper.source.url].filter((value): value is string => Boolean(value?.trim()));
  return {
    ...card, attribution,
    paper: { ...paper, sections: [{ ...section, subjectGroups, questions: indices.map(index => {
      const question = section.questions[index];
      return { ...question, originalNumber: question.originalNumber ?? index + 1 };
    }) }] },
  };
}

export function contestPracticeQuestionId(index: number) {
  return `q-${index + 1}`;
}

export function scrubContestAttribution(text: string, entry: ProjectedPractice): string {
  const [title = "", ...tokens] = entry.attribution;
  const inline = [title, ...tokens.filter(token => token === entry.paper.registration?.slug || token === entry.paper.source.url)];
  const sourceLines = new Set(tokens.map(token => token.trim().toLowerCase()));
  const removed = inline.reduce((value, token) => value.replaceAll(token, ""), text);
  return removed.split("\n").filter(line =>
    !sourceLines.has(line.trim().toLowerCase()) &&
    !/^\s*(?:\[(?:CHUYÊN|HSG(?:QG)?)\]\s*)?(?:SỞ (?:GD[&ĐT]*|GIÁO DỤC)|TRƯỜNG (?:THPT|THCS)\b|KỲ THI\b|ĐỀ (?:THI|CHÍNH THỨC)\b|NĂM HỌC\b|MÃ ĐỀ\b)/iu.test(line),
  ).join("\n");
}

export function toLearnerContestPractice(entry: ProjectedPractice) {
  const [section] = learnerPaper(entry.paper, false);
  const clean = (text: string) => scrubContestAttribution(text, entry);
  const optional = (text: string | undefined) => text ? clean(text) : undefined;
  const cleanOptions = (options: NonNullable<Section["sharedOptions"]>) =>
    options.map(({ id, text }) => ({ id, text: clean(text) }));
  const revision = createHmac("sha256", getAuthSecret()).update(JSON.stringify([
    "gym-practice", entry.id, entry.paper.version, entry.paper.edition, !!entry.paper.registration,
    mockPaperSettings(entry.paper).scoreScale, entry.paper.sections,
  ])).digest("hex").slice(0, 24);
  return {
    id: entry.id, title: entry.title, level: entry.level, bank: entry.bank, format: entry.format, revision,
    section: {
      instructions: clean(section.instructions), passage: optional(section.passage), supplementalPassage: optional(section.supplementalPassage),
      numberedLines: section.numberedLines?.map(clean),
      wordBank: section.wordBank?.map(({ label, words }) => ({ label: clean(label), words: words.map(clean) })),
      sharedOptions: section.sharedOptions && cleanOptions(section.sharedOptions),
      groups: section.subjectGroups?.map(({ first, last, instructions, passage }) =>
        ({ first, last, instructions: clean(instructions), passage: optional(passage) })),
      questions: section.questions.flatMap<Exclude<LearnerPaper[number]["questions"][number], { type: "writing" }>>((question, index) => {
        if (question.type === "writing") return [];
        const base = { id: contestPracticeQuestionId(index), prompt: clean(question.prompt), number: question.number, points: question.points };
        switch (question.type) {
          case "choice": return [{ ...question, ...base, choices: cleanOptions(question.choices), material: optional(question.material) }];
          case "text": return [{ ...question, ...base, gap: question.gap && {
            prefix: clean(question.gap.prefix), suffix: clean(question.gap.suffix),
          } }];
          case "correction": return [{ ...question, ...base }];
        }
      }),
    },
  };
}

export type LearnerContestPractice = ReturnType<typeof toLearnerContestPractice>;

export function projectContestPapers(rows: readonly ContestPaperRow[]) {
  const writing: ProjectedWritingPrompt[] = [];
  const validated = orderedContests(rows).flatMap(contest => {
    const parsed = mockPaperSchema.safeParse(contest.timedMockPaper?.paper);
    return parsed.success ? [{ contest, paper: parsed.data }] : [];
  });
  const papersById = new Map(validated.map(row => [row.contest.id, row]));
  const practice = projectContestPracticeIndex(validated.map(({ contest, paper }) => ({ ...contest, paper }))).flatMap(card => {
    const row = papersById.get(card.contestId)!;
    return materializeContestPractice(card, row.contest, row.paper) ?? [];
  });
  const counters = new Map<string, number>();
  function number(level: SchoolLevel, format: string) {
    const key = level + ":" + format;
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);
    return next;
  }
  for (const { contest, paper } of validated) {
    const level = schoolLevel(contest, paper);
    if (!level) continue;
    const examOrigin = [...new Set([contest.title.trim(), contest.sourceName?.trim()].filter(Boolean))].join(" · ");
    const difficulty = paper.registration?.kind === "CHUYEN" ? "medium" : "hard";
    for (const section of paper.sections) {
      for (const question of section.questions) {
        if (question.type === "writing") {
          if (!examOrigin) continue;
          for (const choice of question.choices.length ? question.choices : [undefined]) {
            const task = describeMockWritingTask(paper.version, question, choice);
            const format = task.genre ?? legacyWritingFormat(question, choice);
            const title = `[${level}] ${writingNames[format]} ${number(level, format)}`;
            const statement = choice ? [choice.prompt, choice.instructions].join("\n") : question.prompt;
            const length = task.length ?? legacyWritingLength(statement);
            writing.push({
              slug: ["contest-writing", contest.slug, question.id, ...(choice ? [choice.id] : [])].join(":"),
              title, sourceTitle: title, examOrigin, level, writingFormat: format, formatLabel: format === "letter" ? "Letter / Email" : writingNames[format],
              topic: (choice?.writingTask?.title ?? question.writingTask?.title ?? choice?.prompt ?? question.prompt).split(/\r?\n/, 1)[0],
              essayType: "Other", difficulty: difficulty === "medium" ? "Chuyên" : "HSG", practiceDifficulty: difficulty,
              statement, source: mockWritingSource(task), audience: task.audience,
              targetWordCount: length ? length.kind === "minimum" ? `${length.min}+ từ` : `${length.min}–${length.max} từ` : undefined,
              rubric: (choice?.rubric ?? question.rubric).map(item => item.label + " — " + item.anchors).join("\n"),
              task: { ...task, genre: format, length },
            });
          }
        }
      }
    }
  }
  return { writing, practice };
}
