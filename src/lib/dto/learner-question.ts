import { isSentenceRewrite } from "@/lib/gym/catalog";
import { projectReadingTask } from "@/lib/questions/reading-task";
import type {
  ContentStatus,
  Difficulty,
  QuestionType,
  SkillType,
} from "@prisma/client";
import {
  ERROR_IDENTIFICATION_PART_IDS,
  validateErrorIdentificationOptions,
} from "@/lib/questions/error-identification-contract";
import {
  validateTriosSentences,
  type TriosSentences,
} from "@/lib/questions/trios-contract";
import {
  validatePronunciationOptions,
  type PronunciationTargetSpan,
} from "@/lib/questions/pronunciation-contract";
import type { WritingRubricPresentation } from "@/lib/questions/writing-rubric-contract";
import {
  projectListeningPresentation,
  isListeningMatching,
  validateListeningMCQAnswerContract,
  type ListeningPresentationDTO,
} from "@/lib/questions/listening-contract";

export type LearnerOptionDTO = {
  id: string;
  text: string;
  targetSpan?: PronunciationTargetSpan;
};

export type LearnerQuestionDTO = {
  id: string;
  type: QuestionType;
  skillType: SkillType;
  difficulty: Difficulty;
  prompt: string;
  passage: string | null;
  options: LearnerOptionDTO[];
  rootWord: string | null;
  keyword: string | null;
  targetSentence: string | null;
  transformation?: "GAP" | "SENTENCE";
  lineNumber: number | null;
  orderIndex: number;
  problemTitle: string | null;
  audioUrl: string | null;
  sectionType: string | null;
  triosSentences: TriosSentences | null;
  writingRubric: WritingRubricPresentation | null;
  listeningPresentation: ListeningPresentationDTO | null;
  readingTask?: NonNullable<ReturnType<typeof projectReadingTask>>;
};

export type LearnerProblemDTO = {
  id: string;
  title: string;
  sourceTitle?: string | null;
  slug: string;
  skillType: SkillType;
  questionType: QuestionType;
  difficulty: Difficulty;
  contentStatus: ContentStatus;
  statement: string;
  instructions: string | null;
  estimatedMinutes: number | null;
  acceptanceRate: number | null;
  sourceCollection: { name: string } | null;
  problemTopics: Array<{ topic: { name: string; slug: string } }>;
  questions: LearnerQuestionDTO[];
};

export type LearnerQuestionSource = {
  id: string;
  type: QuestionType;
  skillType: SkillType;
  difficulty: Difficulty;
  prompt: string;
  passage: string | null;
  options: unknown;
  rootWord: string | null;
  keyword: string | null;
  targetSentence: string | null;
  lineNumber: number | null;
  metadata: unknown;
  orderIndex: number;
  problem?: { title: string } | null;
};

export type LearnerProblemSource = {
  id: string;
  title: string;
  sourceTitle?: string | null;
  slug: string;
  skillType: SkillType;
  questionType: QuestionType;
  difficulty: Difficulty;
  contentStatus: ContentStatus;
  statement: string;
  instructions: string | null;
  estimatedMinutes: number | null;
  acceptanceRate: number | null;
  sourceCollection: { name: string } | null;
  problemTopics: Array<{ topic: { name: string; slug: string } }>;
  questions: LearnerQuestionSource[];
};

/**
 * Positive database allowlist for learner question presentation. Canonical
 * answers and explanations are intentionally not loaded by learner pages.
 */
export const learnerQuestionPresentationSelect = {
  id: true,
  type: true,
  skillType: true,
  difficulty: true,
  prompt: true,
  passage: true,
  options: true,
  rootWord: true,
  keyword: true,
  targetSentence: true,
  lineNumber: true,
  metadata: true,
  orderIndex: true,
} as const;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function nullableString(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null;
}

export function normalizeLearnerOptions(value: unknown): LearnerOptionDTO[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const option = asRecord(item);
      const id = typeof option.id === "string" || typeof option.id === "number"
        ? String(option.id)
        : "";
      const text = typeof option.text === "string" || typeof option.text === "number"
        ? String(option.text)
        : "";
      return id ? { id, text } : null;
    })
    .filter((item): item is LearnerOptionDTO => item !== null);
}

export function normalizeLearnerQuestionOptions(
  questionType: QuestionType,
  value: unknown,
  metadata?: unknown,
): LearnerOptionDTO[] {
  if (questionType === "PRONUNCIATION_ODD_ONE_OUT") {
    return validatePronunciationOptions(value).options;
  }
  if (questionType === "ERROR_IDENTIFICATION") {
    const contract = validateErrorIdentificationOptions(value);
    if (!contract.valid) return [];
    return ERROR_IDENTIFICATION_PART_IDS.flatMap((partId) => {
      const option = contract.options.find((candidate) => candidate.id === partId);
      return option ? [option] : [];
    });
  }

  if (questionType === "LISTENING_MCQ") {
    return validateListeningMCQAnswerContract(value, { correctOptionId: "A" }, isListeningMatching(metadata)).options;
  }
  return normalizeLearnerOptions(value);
}

export function toLearnerQuestionDTO(
  question: LearnerQuestionSource,
  writingRubric: WritingRubricPresentation | null = null,
): LearnerQuestionDTO {
  const metadata = asRecord(question.metadata);
  const triosSentences =
    question.type === "TRIOS_GAPPED_SENTENCES"
      ? validateTriosSentences(question.metadata).sentences
      : null;

  const readingTask = question.skillType === "READING" ? projectReadingTask(question.metadata) : undefined;
  const listeningPresentation = projectListeningPresentation(
    question.metadata,
    question.options,
    question.type
  );

  const transformation = isSentenceRewrite(question, question.skillType);
  let options = normalizeLearnerQuestionOptions(question.type, question.options, question.metadata);
  if (question.type === "LISTENING_MCQ" && (!listeningPresentation || listeningPresentation.state === "UNAVAILABLE")) {
    options = [];
  }

  return {
    id: question.id,
    type: question.type,
    skillType: question.skillType,
    difficulty: question.difficulty,
    prompt: question.prompt,
    passage: question.type.startsWith("LISTENING_") ? null : question.passage,
    options,
    rootWord: question.rootWord,
    keyword: question.keyword,
    targetSentence: transformation && question.targetSentence && !/_{2,}/.test(question.targetSentence) ? null : question.targetSentence,
    ...(transformation ? { transformation: metadata.transformationAnswerMode === "GAP" ? "GAP" as const : "SENTENCE" as const } : {}),
    lineNumber: question.lineNumber,
    orderIndex: question.orderIndex,
    problemTitle: question.problem?.title ?? null,
    audioUrl: question.type.startsWith("LISTENING_") ? null : nullableString(metadata.audioUrl),
    sectionType: question.type.startsWith("LISTENING_") ? null : nullableString(metadata.sectionType),
    triosSentences,
    writingRubric:
      question.type === "WRITING_PROMPT" ? writingRubric : null,
    listeningPresentation,
    ...(readingTask ? { readingTask } : {}),
  };
}

export function toLearnerProblemDTO(
  problem: LearnerProblemSource,
  writingRubrics: ReadonlyMap<string, WritingRubricPresentation> = new Map(),
): LearnerProblemDTO {
  return {
    id: problem.id,
    title: problem.title,
    ...(problem.sourceTitle ? { sourceTitle: problem.sourceTitle } : {}),
    slug: problem.slug,
    skillType: problem.skillType,
    questionType: problem.questionType,
    difficulty: problem.difficulty,
    contentStatus: problem.contentStatus,
    statement: problem.statement,
    instructions: problem.instructions,
    estimatedMinutes: problem.estimatedMinutes,
    acceptanceRate: problem.acceptanceRate,
    sourceCollection: problem.sourceCollection
      ? { name: problem.sourceCollection.name }
      : null,
    problemTopics: problem.problemTopics.map(({ topic }) => ({
      topic: { name: topic.name, slug: topic.slug },
    })),
    questions: problem.questions.map((question) =>
      toLearnerQuestionDTO(
        question,
        writingRubrics.get(question.id) ?? null,
      ),
    ),
  };
}
