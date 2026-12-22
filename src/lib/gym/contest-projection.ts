import { createHash } from "node:crypto";
import { contestEducation } from "@/lib/contest-education";
import { learnerPaper, mockPaperSchema, type MockPaper, type MockQuestion } from "@/lib/timed-mock/paper";
import { describeMockWritingTask, mockWritingSource } from "@/lib/timed-mock/writing-task";
import type { WritingPrompt } from "@/lib/writing-prompts";
import { practiceFormats, type PracticeDifficulty, type SchoolLevel } from "./catalog";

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
type ObjectiveFormat = NonNullable<Section["gymFormat"]> | "transformation";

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

function schoolLevel(contest: ContestPaperRow, paper: MockPaper): SchoolLevel | undefined {
  if (paper.registration) return paper.registration.slug === contest.slug ? paper.registration.level : undefined;
  if ((contestEducation.thcs.slugs as readonly string[]).includes(contest.slug)) return "THCS";
  if ((contestEducation.thpt.slugs as readonly string[]).includes(contest.slug)) return "THPT";
}

function objectiveFormat(section: Section, question: MockQuestion): ObjectiveFormat | undefined {
  if (section.category === "WRITING") return question.type === "text" ? "transformation" : undefined;
  if (section.category !== "LEXICO_GRAMMAR" || question.type === "writing") return;
  const context = [section.id, section.title, section.instructions].join(" ");
  const cloze = Boolean(section.passage) && /\b(?:cloze|blank|gap|passage)\b/i.test(context);
  if (question.type === "correction" || section.numberedLines) return "errorId";
  if (section.gymFormat) return section.gymFormat;
  if (/\b(?:error identification|find (?:and correct )?the (?:errors?|mistakes?))\b/i.test(context)) return "errorId";
  if (question.type === "choice") return cloze || section.wordBank ? "guidedCloze" : "mcq";
  if (/\b(?:word[ -]?form(?:ation)?|(?:correct|appropriate) forms? of|words? (?:given|in brackets|in parentheses))\b/i.test(context)) return "wordForm";
  if (section.wordBank || section.sharedOptions) return "guidedCloze";
  return "openCloze";
}

export type ProjectedPractice = {
  id: string;
  title: string;
  level: SchoolLevel;
  format: ObjectiveFormat;
  difficulty: PracticeDifficulty;
  paper: MockPaper;
};

export function toLearnerContestPractice(entry: ProjectedPractice) {
  const [section] = learnerPaper(entry.paper, false);
  return {
    id: entry.id, title: entry.title, level: entry.level, format: entry.format,
    revision: createHash("sha256").update(entry.paper.version).digest("hex").slice(0, 16),
    section: {
      instructions: section.instructions, passage: section.passage, supplementalPassage: section.supplementalPassage,
      numberedLines: section.numberedLines, wordBank: section.wordBank, sharedOptions: section.sharedOptions,
      groups: section.subjectGroups?.map(({ first, last, instructions, passage }) => ({ first, last, instructions, passage })),
      questions: section.questions,
    },
  };
}

export type LearnerContestPractice = ReturnType<typeof toLearnerContestPractice>;

export function projectContestPapers(rows: readonly ContestPaperRow[]) {
  const writing: ProjectedWritingPrompt[] = [];
  const practice: ProjectedPractice[] = [];
  const counters = new Map<string, number>();
  function number(level: SchoolLevel, format: string) {
    const key = level + ":" + format;
    const next = (counters.get(key) ?? 0) + 1;
    counters.set(key, next);
    return next;
  }
  // Use insertion order in the archive independently of catalog display order, locale or filters.
  const ordered = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id, "en"));
  for (const contest of ordered) {
    const parsed = mockPaperSchema.safeParse(contest.timedMockPaper?.paper);
    if (!parsed.success) continue;
    const paper = parsed.data;
    const level = schoolLevel(contest, paper);
    if (!level) continue;
    const examOrigin = [...new Set([contest.title.trim(), contest.sourceName?.trim()].filter(Boolean))].join(" · ");
    const difficulty = paper.registration?.kind === "CHUYEN" ? "medium" : "hard";
    for (const section of paper.sections) {
      const groups = new Map<ObjectiveFormat, { question: MockQuestion; index: number }[]>();
      section.questions.forEach((question, index) => {
        if (question.type === "writing") {
          if (!examOrigin) return;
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
          return;
        }
        const format = objectiveFormat(section, question);
        if (!format) return;
        const entries = groups.get(format) ?? [];
        entries.push({ question, index });
        groups.set(format, entries);
      });
      for (const [format, entries] of groups) {
        if (!entries.some(({ question }) => question.type !== "writing" && !question.unscored)) continue;
        const id = createHash("sha256").update(JSON.stringify([contest.id, section.id, format])).digest("hex").slice(0, 32);
        const title = `[${level}] ${format === "mcq" ? "MCQ" : practiceFormats[format]} ${number(level, format)}`;
        const subjectGroups = section.subjectGroups?.flatMap(group => {
          const first = entries.findIndex(({ index }) => index + 1 >= group.first && index + 1 <= group.last);
          if (first < 0) return [];
          const last = entries.findLastIndex(({ index }) => index + 1 <= group.last);
          return [{ ...group, first: first + 1, last: last + 1 }];
        });
        practice.push({
          id, title, level, format, difficulty,
          paper: { ...paper, sections: [{ ...section, subjectGroups, questions: entries.map(({ question, index }) => ({
            ...question, originalNumber: question.originalNumber ?? index + 1,
          })) }] },
        });
      }
    }
  }
  return { writing, practice };
}
