import { readingLayoutFindings } from "@/lib/questions/reading-layout";
import { catalogTopicIssue } from "@/lib/gym/catalog";
import { MAX_IMPORT_JSON_ITEMS } from "@/lib/import/resource-limits";
import { assertImportFileSize, assertImportJsonValue, ImportTextLimitExceeded, isImportFileName, parseBoundedImportJson } from "@/lib/import/text-resource-limits";
import { z } from "zod";
import type { Difficulty, QuestionType, SkillType, SourceType } from "@prisma/client";
import {
  difficultyValues,
  type ImportIssue,
  type NormalizedProblem,
  type NormalizedQuestion,
  type NormalizedSourceCollection,
  questionTypeValues,
  skillTypeValues,
  sourceTypeValues,
} from "@/lib/import/types";
import { generateSlug } from "@/lib/import/slug";
import {
  normalizeErrorIdentificationAnswer,
  normalizeErrorIdentificationOptions,
  validateErrorIdentificationContract,
} from "@/lib/questions/error-identification-contract";
import {
  normalizeTriosAnswer,
  validateTriosContract,
} from "@/lib/questions/trios-contract";
import {
  normalizePronunciationAnswer,
  normalizePronunciationOptions,
  validatePronunciationContract,
} from "@/lib/questions/pronunciation-contract";
import {
  normalizeListeningAnswerForImport,
  normalizeListeningMetadataForImport,
  normalizeListeningOptionsForImport,
  validateListeningMCQContract,
  validateListeningShortAnswerContract,
} from "@/lib/questions/listening-contract";

const nullableString = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  });

const sourceSchema = z.object({
  name: z.string().trim().min(1, "Tên nguồn là bắt buộc."),
  description: z.string().trim().optional().default("Nguồn import thủ công."),
  originalFileName: nullableString.refine((name) => name === null || isImportFileName(name), "Tên file không hợp lệ.").optional(),
  sourceType: z.enum(sourceTypeValues, {
    message: "sourceType không hợp lệ.",
  }).default("JSON"),
  copyrightNote: nullableString.optional(),
});

const questionSchema = z.object({
  type: z.enum(questionTypeValues, { message: "questionType không hợp lệ." }),
  skillType: z.enum(skillTypeValues, { message: "skillType không hợp lệ." }),
  difficulty: z.enum(difficultyValues, { message: "difficulty không hợp lệ." }),
  prompt: z.string().optional().default(""),
  passage: nullableString.optional(),
  options: z.unknown().optional().nullable(),
  answer: z.unknown().optional().nullable(),
  explanation: nullableString.optional(),
  rootWord: nullableString.optional(),
  keyword: nullableString.optional(),
  targetSentence: nullableString.optional(),
  lineNumber: z.coerce.number().int().positive().optional().nullable(),
  metadata: z.unknown().optional().nullable(),
});

const problemSchema = z.object({
  title: z.string().trim().min(1, "Tên problem là bắt buộc."),
  slug: z.string().trim().optional().nullable(),
  skillType: z.enum(skillTypeValues, { message: "skillType không hợp lệ." }),
  questionType: z.enum(questionTypeValues, { message: "questionType không hợp lệ." }),
  difficulty: z.enum(difficultyValues, { message: "difficulty không hợp lệ." }),
  statement: z.string().trim().min(1, "Statement là bắt buộc."),
  instructions: nullableString.optional(),
  estimatedMinutes: z.coerce.number().int().positive().optional().nullable(),
  topics: z.array(z.string().max(180)).max(50, "Mỗi bài chỉ hỗ trợ tối đa 50 topic.").optional().default([]),
  questions: z.array(z.unknown()).min(1, "Problem cần ít nhất một question."),
});

export const jsonImportSchema = z.object({
  sourceCollection: sourceSchema,
  problems: z.array(z.unknown()).min(1, "Payload cần ít nhất một problem."),
});

type SourceInput = z.input<typeof sourceSchema>;

function zodIssues(error: z.ZodError, pathPrefix: string): ImportIssue[] {
  return error.issues.map((issue) => ({
    level: "error",
    path: [pathPrefix, ...issue.path.map(String)].filter(Boolean).join("."),
    message: issue.message,
  }));
}

export function parseJsonText(text: string) {
  try {
    assertImportFileSize(text);
    return { data: parseBoundedImportJson(text), issues: [] as ImportIssue[] };
  } catch (error) {
    return {
      data: null,
      issues: [
        {
          level: "error" as const,
          path: "json",
          message: error instanceof ImportTextLimitExceeded ? error.message : "JSON không hợp lệ.",
        },
      ],
    };
  }
}

export function normalizeSourceCollection(input: SourceInput, fallbackType: SourceType): NormalizedSourceCollection | null {
  const parsed = sourceSchema.safeParse({ ...input, sourceType: input.sourceType ?? fallbackType });
  if (!parsed.success) return null;
  return {
    name: parsed.data.name,
    description: parsed.data.description,
    originalFileName: parsed.data.originalFileName,
    sourceType: parsed.data.sourceType,
    copyrightNote: parsed.data.copyrightNote,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function normalizeMetadata(metadata: unknown) {
  return normalizeListeningMetadataForImport(metadata);
}

function getAcceptedAnswers(answer: Record<string, unknown>) {
  const accepted = answer.accepted ?? answer.acceptedAnswers;
  if (Array.isArray(accepted)) {
    return accepted.map(String).filter(Boolean);
  }
  if (typeof accepted === "string" && accepted.trim()) {
    return [accepted.trim()];
  }
  if (typeof answer.display === "string" && answer.display.trim()) {
    return [answer.display.trim()];
  }
  return [];
}

function normalizeOptions(options: unknown) {
  if (!Array.isArray(options)) return options ?? null;
  return options.map((option) => {
    if (!isRecord(option)) return option;
    const id = typeof option.id === "string" ? option.id : typeof option.label === "string" ? option.label : undefined;
    return id ? { ...option, id } : option;
  });
}

function normalizeAnswer(questionType: QuestionType, answer: unknown) {
  if (questionType === "TRIOS_GAPPED_SENTENCES") {
    return normalizeTriosAnswer(answer);
  }
  if (questionType === "PRONUNCIATION_ODD_ONE_OUT") {
    return normalizePronunciationAnswer(answer);
  }

  if (!isRecord(answer)) {
    return answer;
  }

  const normalized = { ...answer };

  if (
    ["MCQ", "GUIDED_CLOZE", "READING_MCQ"].includes(questionType) &&
    typeof normalized.correctOptionId !== "string" &&
    typeof normalized.correctOption === "string"
  ) {
    normalized.correctOptionId = normalized.correctOption;
  }

  if (questionType === "LISTENING_MCQ" && typeof normalized.correctOptionId !== "string" && typeof normalized.correctOption === "string") {
    normalized.correctOptionId = normalized.correctOption;
  }

  if ("accepted" in normalized) {
    const acceptedAnswers = getAcceptedAnswers(normalized);
    const acceptedNormalized = {
      ...normalized,
      acceptedAnswers,
      display: typeof normalized.display === "string" ? normalized.display : acceptedAnswers[0],
    };
    const normalizedAnswer = questionType === "ERROR_IDENTIFICATION"
      ? normalizeErrorIdentificationAnswer(acceptedNormalized)
      : acceptedNormalized;
    return normalizeListeningAnswerForImport(questionType, normalizedAnswer);
  }

  if (
    questionType === "WORD_FORMATION" &&
    typeof normalized.correctForm === "string" &&
    !Array.isArray(normalized.acceptedAnswers)
  ) {
    return { ...normalized, acceptedAnswers: [normalized.correctForm] };
  }

  const normalizedAnswer = questionType === "ERROR_IDENTIFICATION"
    ? normalizeErrorIdentificationAnswer(normalized)
    : normalized;
  return normalizeListeningAnswerForImport(questionType, normalizedAnswer);
}

function validateQuestionRules(question: NormalizedQuestion, path: string): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const hasPrompt = question.prompt.trim().length > 0;
  const hasPassage = Boolean(question.passage?.trim());
  const answer = isRecord(question.answer) ? question.answer : {};
  const options = Array.isArray(question.options) ? question.options : [];

  if (!hasPrompt && !hasPassage) {
    issues.push({ level: "error", path: `${path}.prompt`, message: "Question cần prompt hoặc passage." });
  }

  if (isRecord(question.metadata)) {
    if (Object.prototype.hasOwnProperty.call(question.metadata, "audioUrl")) {
      issues.push({
        level: "warning",
        path: `${path}.metadata.audioUrl`,
        message: "Sử dụng trường audioUrl cũ.",
        code: "LISTENING_LEGACY_AUDIO_URL",
      });
    }
    if (Object.prototype.hasOwnProperty.call(question.metadata, "sectionType")) {
      issues.push({
        level: "warning",
        path: `${path}.metadata.sectionType`,
        message: "Sử dụng trường sectionType cũ.",
        code: "LISTENING_LEGACY_SECTION_TYPE",
      });
    }
  }

  if (
    ["MCQ", "GUIDED_CLOZE", "READING_MCQ"].includes(question.type) &&
    options.length === 0
  ) {
    issues.push({ level: "error", path: `${path}.options`, message: "Dạng trắc nghiệm cần options." });
  }

  if (
    ["MCQ", "GUIDED_CLOZE", "READING_MCQ"].includes(question.type) &&
    typeof answer.correctOptionId !== "string"
  ) {
    issues.push({ level: "error", path: `${path}.answer`, message: "Dạng trắc nghiệm cần answer.correctOptionId." });
  }

  if (
    ["OPEN_CLOZE", "WORD_FORMATION", "SHORT_ANSWER"].includes(question.type) &&
    getAcceptedAnswers(answer).length === 0
  ) {
    issues.push({ level: "error", path: `${path}.answer`, message: "Dạng điền từ cần accepted/acceptedAnswers." });
  }

  if (question.type === "TRIOS_GAPPED_SENTENCES") {
    const contract = validateTriosContract(question.metadata, question.answer);
    issues.push(
      ...contract.issues.map((contractIssue) => ({
        level: contractIssue.importLevel,
        path: `${path}.${contractIssue.path}`,
        message: contractIssue.message,
        code: `TRIOS_${contractIssue.code}`,
      })),
    );
  }

  if (question.type === "PRONUNCIATION_ODD_ONE_OUT") {
    const contract = validatePronunciationContract(
      question.options,
      question.answer,
    );
    issues.push(
      ...contract.issues.map((contractIssue) => ({
        level: contractIssue.importLevel,
        path: `${path}.${contractIssue.path}`,
        message: contractIssue.message,
        code: `PRONUNCIATION_${contractIssue.code}`,
      })),
    );
  }

  if (question.type === "LISTENING_MCQ") {
    const contract = validateListeningMCQContract(
      question.options,
      question.answer,
      question.metadata,
      question.prompt
    );
    issues.push(
      ...contract.issues.map((contractIssue) => ({
        level: contractIssue.importLevel,
        path: `${path}.${contractIssue.path}`,
        message: contractIssue.message,
        code: contractIssue.code,
      })),
    );
  }

  if (question.type === "LISTENING_SHORT_ANSWER") {
    const contract = validateListeningShortAnswerContract(
      question.answer,
      question.metadata,
      question.prompt
    );
    issues.push(
      ...contract.issues.map((contractIssue) => ({
        level: contractIssue.importLevel,
        path: `${path}.${contractIssue.path}`,
        message: contractIssue.message,
        code: contractIssue.code,
      })),
    );
  }

  if (question.type === "ERROR_IDENTIFICATION") {
    const contract = validateErrorIdentificationContract(
      question.options,
      question.answer,
    );
    const hasOptionFailure = contract.issues.some((contractIssue) =>
      [
        "OPTIONS_REQUIRED",
        "OPTION_COUNT_NOT_FOUR",
        "INVALID_OPTION_ID",
        "DUPLICATE_OPTION_ID",
        "MISSING_CANONICAL_OPTION_ID",
        "INVALID_OPTION_TEXT",
      ].includes(contractIssue.code),
    );
    issues.push(
      ...contract.issues
        .filter(
          (contractIssue) =>
            contractIssue.code !== "CORRECT_PART_NOT_IN_OPTIONS" ||
            !hasOptionFailure,
        )
        .map((contractIssue) => ({
          level: contractIssue.importLevel,
          path: `${path}.${contractIssue.path}`,
          message: contractIssue.message,
          code: `ERROR_IDENTIFICATION_${contractIssue.code}`,
        })),
    );
  }

  if (question.type === "SENTENCE_TRANSFORMATION" && getAcceptedAnswers(answer).length === 0) {
    issues.push({ level: "warning", path: `${path}.answer`, message: "Sentence Transformation nên có accepted/model answer để đối chiếu." });
  }

  if (question.type === "WRITING_PROMPT" && !isRecord(question.answer)) {
    issues.push({ level: "error", path: `${path}.answer`, message: "Writing Prompt cần answer rubric/checklist." });
  }

  return issues;
}

export function normalizeQuestion(input: unknown, path: string, orderIndex: number) {
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) {
    return { question: null, issues: zodIssues(parsed.error, path) };
  }

  const question: NormalizedQuestion = {
    type: parsed.data.type as QuestionType,
    skillType: parsed.data.skillType as SkillType,
    difficulty: parsed.data.difficulty as Difficulty,
    prompt: parsed.data.prompt.trim(),
    passage: parsed.data.passage,
    options:
      parsed.data.type === "ERROR_IDENTIFICATION"
        ? normalizeErrorIdentificationOptions(parsed.data.options)
        : parsed.data.type === "PRONUNCIATION_ODD_ONE_OUT"
          ? normalizePronunciationOptions(parsed.data.options)
        : parsed.data.type === "LISTENING_MCQ"
          ? normalizeListeningOptionsForImport(normalizeOptions(parsed.data.options))
          : normalizeOptions(parsed.data.options),
    answer: normalizeAnswer(parsed.data.type as QuestionType, parsed.data.answer),
    explanation: parsed.data.explanation,
    rootWord: parsed.data.rootWord,
    keyword: parsed.data.keyword,
    targetSentence: parsed.data.targetSentence,
    lineNumber: parsed.data.lineNumber,
    metadata: normalizeMetadata(parsed.data.metadata),
    orderIndex,
  };

  const issues = validateQuestionRules(question, path);
  return { question: issues.some((issue) => issue.level === "error") ? null : question, issues };
}

export function normalizeProblem(
  input: unknown,
  sourceCollection: NormalizedSourceCollection,
  path: string,
  orderIndex: number,
) {
  const parsed = problemSchema.safeParse(input);
  if (!parsed.success) {
    return { problem: null, issues: zodIssues(parsed.error, path) };
  }

  const issues: ImportIssue[] = [];
  const questions: NormalizedQuestion[] = [];
  parsed.data.questions.forEach((rawQuestion, index) => {
    const result = normalizeQuestion(rawQuestion, `${path}.questions.${index}`, index);
    issues.push(...result.issues);
    if (result.question) {
      questions.push(result.question);
    }
  });

  if (questions.length === 0) {
    issues.push({ level: "error", path: `${path}.questions`, message: "Problem không còn question hợp lệ để import." });
  }

  const problem: NormalizedProblem = {
    title: parsed.data.title,
    slug: generateSlug(parsed.data.slug || parsed.data.title),
    skillType: parsed.data.skillType as SkillType,
    questionType: parsed.data.questionType as QuestionType,
    difficulty: parsed.data.difficulty as Difficulty,
    sourceCollection,
    statement: parsed.data.statement,
    instructions: parsed.data.instructions,
    estimatedMinutes: parsed.data.estimatedMinutes,
    topics: parsed.data.topics.map((topic) => topic.trim()).filter(Boolean),
    questions,
    orderIndex,
  };

  issues.push(...readingLayoutFindings(problem).map(({ path: field, code, message }) => ({
    level: "warning" as const, path: `${path}.${field}`, code, message,
  })));
  const topicIssue = catalogTopicIssue(problem.topics);
  if (topicIssue) issues.push({ level: "error", path: path + ".topics", message: topicIssue });
  return { problem: topicIssue || issues.some((issue) => issue.level === "error" && issue.path.endsWith(".questions")) ? null : problem, issues };
}

export function normalizeJsonPayload(raw: unknown) {
  try {
    assertImportJsonValue(raw);
  } catch (error) {
    if (!(error instanceof ImportTextLimitExceeded)) throw error;
    return { payload: null, issues: [{ level: "error" as const, path: "json", message: error.message }] };
  }
  const parsed = jsonImportSchema.safeParse(raw);
  if (!parsed.success) {
    return { payload: null, issues: zodIssues(parsed.error, "") };
  }

  const questionCount = parsed.data.problems.reduce<number>((total, problem) => {
    const questions = problem && typeof problem === "object" && "questions" in problem ? problem.questions : null;
    return total + (Array.isArray(questions) ? questions.length : 0);
  }, 0);
  if (questionCount > MAX_IMPORT_JSON_ITEMS) {
    return { payload: null, issues: [{ level: "error" as const, path: "problems", message: "Mỗi file chỉ hỗ trợ tối đa 1.000 câu hỏi." }] };
  }

  const sourceCollection = normalizeSourceCollection(parsed.data.sourceCollection, "JSON");
  if (!sourceCollection) {
    return {
      payload: null,
      issues: [{ level: "error" as const, path: "sourceCollection", message: "Source collection không hợp lệ." }],
    };
  }

  const issues: ImportIssue[] = [];
  const problems: NormalizedProblem[] = [];
  parsed.data.problems.forEach((rawProblem, index) => {
    const result = normalizeProblem(rawProblem, sourceCollection, `problems.${index}`, index);
    issues.push(...result.issues);
    if (result.problem) {
      problems.push(result.problem);
    }
  });

  return {
    payload: {
      importType: "JSON" as const,
      problems,
    },
    issues,
  };
}
