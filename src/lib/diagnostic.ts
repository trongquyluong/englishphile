import { gymPracticeProblemWhere } from "@/lib/gym/publication";
import "server-only";

import { Prisma, QuestionType, type Difficulty, type SkillType } from "@prisma/client";
import { checkQuestionAnswer, getAcceptedAnswers, normalizeAnswer } from "@/lib/answer-checking";
import {
  diagnosticBlueprint,
  getDiagnosticCoverage,
  getSectionForQuestion,
  isAutoMarkableDiagnosticType,
  type DiagnosticSectionPlan,
} from "@/lib/diagnostic-blueprint";
import {
  calculateDiagnosticScore,
  diagnosticLevelExplanation,
  skillStatusLabel,
  type DiagnosticScoreSummary,
} from "@/lib/diagnostic-scoring";
import { diagnosticQuestionDataWhere, hasRequiredDiagnosticQuestionData } from "@/lib/diagnostic-question-readiness";
import {
  sanitizeDiagnosticAttemptMetadata,
  toLearnerDiagnosticAttemptSummaryDTO,
  toLearnerDiagnosticResultDTO,
  type LearnerDiagnosticMetadataDTO,
  type LearnerDiagnosticResultDTO,
} from "@/lib/dto/diagnostic";
import {
  learnerQuestionPresentationSelect,
  normalizeLearnerOptions,
  toLearnerQuestionDTO,
  type LearnerQuestionDTO,
} from "@/lib/dto/learner-question";
import { getLearnerWritingRubrics } from "@/lib/dto/learner-writing-rubric.server";
import { skillLabels } from "@/lib/labels";
export { getDiagnosticListeningTranscriptReviews } from "@/lib/listening-transcript-review";
import { prisma } from "@/lib/prisma";
import { hasListeningContent, isListeningLearnerEnabled, ListeningLearnerUnavailableError, requireLearnerQuestionsAvailable } from "@/lib/listening-learner-access";
import { runSingleWinnerTransaction } from "@/lib/security/replay-guard";
import { validateErrorIdentificationContract } from "@/lib/questions/error-identification-contract";
import { validateListeningMCQContract, validateListeningShortAnswerContract } from "@/lib/questions/listening-contract";
import { validatePronunciationContract } from "@/lib/questions/pronunciation-contract";
import { validateTriosContract } from "@/lib/questions/trios-contract";
import { signDiagnosticSafety, verifyDiagnosticSafety } from "@/lib/diagnostic-safety-proof";
import { hasDiagnosticAnswer } from "@/lib/admin-analytics/answer-evidence";

const diagnosticSelectionQuestionSelect = {
  id: true,
  type: true,
  skillType: true,
  difficulty: true,
  rootWord: true,
  orderIndex: true,
  answer: true,
  options: true,
  prompt: true,
  metadata: true,
  problem: {
    select: {
      isDiagnosticEligible: true,
      diagnosticWeight: true,
      skillType: true,
      questionType: true,
      questions: { select: { skillType: true, type: true, metadata: true } },
    },
  },
} as const;

// While learner Listening is disabled, the DB excludes every parent with a
// Listening child or non-null child metadata. Do not transfer any sibling
// rows or metadata to Node merely to classify candidates.
const diagnosticDisabledCandidateSelect = {
  id: true, type: true, skillType: true, difficulty: true, rootWord: true,
  orderIndex: true, answer: true, options: true, prompt: true,
  problem: { select: { isDiagnosticEligible: true, diagnosticWeight: true,
    _count: { select: { questions: true } } } },
} as const;

const listeningQuestionTypes = Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_"));
const disabledCandidateBoundary: Prisma.QuestionWhereInput = {
  problem: { is: {
    skillType: { not: "LISTENING" },
    questionType: { notIn: listeningQuestionTypes },
    questions: { none: { OR: [
      { skillType: "LISTENING" },
      { type: { in: listeningQuestionTypes } },
      { metadata: { not: Prisma.AnyNull } },
    ] } },
  } },
};

const diagnosticPresentationQuestionSelect = {
  ...learnerQuestionPresentationSelect,
  problem: { select: { title: true } },
} as const;

const diagnosticScoringQuestionSelect = {
  id: true,
  problemId: true,
  type: true,
  skillType: true,
  difficulty: true,
  answer: true,
  options: true,
  explanation: true,
  problem: {
    select: {
      diagnosticWeight: true,
      problemTopics: { include: { topic: { select: { id: true, name: true, slug: true } } } },
      skillType: true,
      questionType: true,
      questions: { select: { id: true, skillType: true, type: true, metadata: true } },
    },
  },
} as const;

const diagnosticAttemptSummarySelect = {
  id: true,
  status: true,
  startedAt: true,
  completedAt: true,
  score: true,
  total: true,
  estimatedLevel: true,
  createdAt: true,
  updatedAt: true,
} as const;

const diagnosticResultSelect = {
  ...diagnosticAttemptSummarySelect,
  skillBreakdownJson: true,
  topicBreakdownJson: true,
  recommendationJson: true,
} as const;

type DisabledDiagnosticCandidate = Prisma.QuestionGetPayload<{ select: typeof diagnosticDisabledCandidateSelect }>;
type DiagnosticCandidate = Omit<DisabledDiagnosticCandidate, "problem"> & {
  metadata: Prisma.JsonValue | null;
  problem: Pick<DisabledDiagnosticCandidate["problem"], "isDiagnosticEligible" | "diagnosticWeight">;
};
type DiagnosticSelectionQuestion = Omit<DiagnosticCandidate, "answer" | "options" | "prompt" | "metadata" | "problem"> & {
  problem: Pick<DiagnosticCandidate["problem"], "isDiagnosticEligible" | "diagnosticWeight">;
};
type DiagnosticScoringQuestion = Prisma.QuestionGetPayload<{ select: typeof diagnosticScoringQuestionSelect }>;

export type DiagnosticAttemptMetadata = LearnerDiagnosticMetadataDTO;

function parseAttemptMetadata(value: unknown): DiagnosticAttemptMetadata {
  return sanitizeDiagnosticAttemptMetadata(value);
}

export const DIAGNOSTIC_UNAVAILABLE_MESSAGE = "Không thể truy cập bài diagnostic này.";
export const DIAGNOSTIC_BANK_UNAVAILABLE_MESSAGE = "Bài kiểm tra đang được chuẩn bị. Trong lúc chờ, bạn có thể vào Gym luyện trước.";
const MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS = 12;

export class DiagnosticBankUnavailableError extends Error {
  constructor() {
    super(DIAGNOSTIC_BANK_UNAVAILABLE_MESSAGE);
  }
}

function hasUsableDiagnosticAnswer(question: DiagnosticCandidate) {
  if (!hasRequiredDiagnosticQuestionData(question)) return false;
  const { type, answer, options, metadata, prompt } = question;
  if (type === "WRITING_PROMPT") return true;
  if (type === "ERROR_IDENTIFICATION") return validateErrorIdentificationContract(options, answer).valid;
  if (type === "PRONUNCIATION_ODD_ONE_OUT") return validatePronunciationContract(options, answer).valid;
  if (type === "TRIOS_GAPPED_SENTENCES") return validateTriosContract(metadata, answer).valid;
  if (type === "LISTENING_MCQ") return validateListeningMCQContract(options, answer, metadata, prompt).valid;
  if (type === "LISTENING_SHORT_ANSWER") return validateListeningShortAnswerContract(answer, metadata, prompt).valid;
  const answerObject = answer && typeof answer === "object" && !Array.isArray(answer) ? answer as Record<string, unknown> : {};
  if (type === "MCQ" || type === "GUIDED_CLOZE" || type === "READING_MCQ") {
    if (!Array.isArray(options)) return false;
    const projected = normalizeLearnerOptions(options);
    const ids = projected.map((option) => option.id.trim().toUpperCase());
    const correct = typeof answerObject.correctOptionId === "string" ? answerObject.correctOptionId.trim().toUpperCase() : "";
    return projected.length === options.length && projected.length >= 2 && ids.every(Boolean) &&
      new Set(ids).size === ids.length && projected.every((option) => option.text.trim()) && Boolean(correct) && ids.includes(correct);
  }
  if (type === "OPEN_CLOZE" || type === "WORD_FORMATION" || type === "SHORT_ANSWER" || type === "SENTENCE_TRANSFORMATION") {
    const values = getAcceptedAnswers(answerObject);
    return values.length > 0 && values.every((value) => typeof value === "string" && Boolean(normalizeAnswer(value)));
  }
  return false;
}

function selectionQuestion(question: DiagnosticCandidate): DiagnosticSelectionQuestion {
  return {
    id: question.id,
    type: question.type,
    skillType: question.skillType,
    difficulty: question.difficulty,
    rootWord: question.rootWord,
    orderIndex: question.orderIndex,
    problem: { isDiagnosticEligible: question.problem.isDiagnosticEligible, diagnosticWeight: question.problem.diagnosticWeight },
  };
}

const DIAGNOSTIC_SCAN_BATCH = 50;
const DIAGNOSTIC_SCAN_LIMIT = 500;
export const DIAGNOSTIC_SEARCH_INCOMPLETE = "Hệ thống chưa kiểm tra hết ngân hàng câu hỏi; kết quả tìm kiếm có thể chưa đầy đủ.";
type DiagnosticScan = { incomplete: boolean };

async function queryDiagnosticCandidates(where: Prisma.QuestionWhereInput, take: number, scan: DiagnosticScan): Promise<DiagnosticCandidate[]> {
  const orderBy: Prisma.QuestionOrderByWithRelationInput[] = [{ difficulty: "asc" }, { orderIndex: "asc" }];
  if (isListeningLearnerEnabled()) {
    return prisma.question.findMany({ where, select: diagnosticSelectionQuestionSelect, orderBy, take });
  }
  const safeWhere: Prisma.QuestionWhereInput = { ...where, AND: [
    ...((Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : [])),
    disabledCandidateBoundary,
  ] };
  return prisma.$transaction(async (tx) => {
    const accepted: DiagnosticCandidate[] = [];
    let scanned = 0;
    let cursor: string | undefined;
    while (scanned < DIAGNOSTIC_SCAN_LIMIT && accepted.length < take) {
      const batchSize = Math.min(DIAGNOSTIC_SCAN_BATCH, DIAGNOSTIC_SCAN_LIMIT - scanned);
      const rows = await tx.question.findMany({
        where: safeWhere, select: diagnosticDisabledCandidateSelect,
        orderBy: [...orderBy, { id: "asc" }], take: batchSize,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      scanned += rows.length;
      for (const row of rows) {
        const candidate = { ...row, metadata: null };
        if (row.problem._count.questions <= 200 && hasUsableDiagnosticAnswer(candidate)) accepted.push(candidate);
        if (accepted.length >= take) break;
      }
      if (rows.length < batchSize) break;
      const lastId = rows[rows.length - 1]?.id;
      if (!lastId || lastId === cursor) { scan.incomplete = true; break; }
      cursor = lastId;
    }
    if (scanned >= DIAGNOSTIC_SCAN_LIMIT && accepted.length < take) scan.incomplete = true;
    return accepted;
  }, { isolationLevel: "RepeatableRead" });
}

async function findQuestionsForBlueprintItem(
  item: (typeof diagnosticBlueprint)[number]["items"][number],
  usedQuestionIds: Set<string>,
  scan: DiagnosticScan,
) {
  if (!isListeningLearnerEnabled() && (item.skillTypes.includes("LISTENING") || item.questionTypes.some((type) => type.startsWith("LISTENING_")))) return [];
  const baseWhere = {
    skillType: { in: item.skillTypes },
    type: { in: item.questionTypes },
    contentStatus: "PUBLISHED" as const,
    problem: { contentStatus: "PUBLISHED" as const },
    AND: [diagnosticQuestionDataWhere],
  };

  const [eligible, fallback] = await Promise.all([
    queryDiagnosticCandidates({
        ...baseWhere,
        id: { notIn: [...usedQuestionIds] },
        problem: { ...baseWhere.problem, isDiagnosticEligible: true },
      }, item.targetCount * 3, scan),
    queryDiagnosticCandidates({
        ...baseWhere,
        id: { notIn: [...usedQuestionIds] },
      }, item.targetCount * 4, scan),
  ]);

  const candidates = [...eligible, ...fallback]
    .filter((question, index, array) => array.findIndex((item) => item.id === question.id) === index)
    .filter(hasUsableDiagnosticAnswer)
    .filter((question) => isAutoMarkableDiagnosticType(question.type) || question.type === "WRITING_PROMPT")
    .sort((left, right) => {
      const eligibleDelta = Number(right.problem.isDiagnosticEligible) - Number(left.problem.isDiagnosticEligible);
      if (eligibleDelta) return eligibleDelta;
      const weightDelta = right.problem.diagnosticWeight - left.problem.diagnosticWeight;
      if (weightDelta) return weightDelta;
      return left.orderIndex - right.orderIndex;
    });

  return candidates.slice(0, item.targetCount).map(selectionQuestion);
}

export async function selectDiagnosticQuestions() {
  const selected: DiagnosticSelectionQuestion[] = [];
  const used = new Set<string>();
  const sections: DiagnosticSectionPlan[] = [];
  const scan: DiagnosticScan = { incomplete: false };
  const coverage = await getDiagnosticCoverage();

  for (const section of diagnosticBlueprint) {
    const sectionQuestions: DiagnosticSelectionQuestion[] = [];
    const scored = section.items.some((item) => item.scored);
    const optional = section.items.every((item) => item.optional);
    const targetCount = section.items.reduce((sum, item) => sum + item.targetCount, 0);

    for (const item of section.items) {
      const questions = await findQuestionsForBlueprintItem(item, used, scan);
      for (const question of questions) {
        if (used.has(question.id)) continue;
        selected.push(question);
        sectionQuestions.push(question);
        used.add(question.id);
      }
    }

    const coverageItem = coverage.sections.find((item) => item.id === section.id);
    const warning =
      sectionQuestions.length >= Math.min(targetCount, Math.max(1, targetCount))
        ? coverageItem?.status === "missing"
          ? coverageItem.message
          : undefined
        : coverageItem?.message ?? "Thiếu câu hỏi cho section này.";

    sections.push({
      id: section.id,
      title: section.title,
      description: section.description,
      scored,
      optional,
      targetCount,
      questionIds: sectionQuestions.map((question) => question.id),
      warning,
    });
  }

  const scoredCount = sections.filter((section) => section.scored && !section.optional).reduce((sum, section) => sum + section.questionIds.length, 0);
  if (scoredCount >= MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS) return {
    questions: selected, sections, searchIncomplete: scan.incomplete,
    coverageWarnings: scan.incomplete ? [...new Set([...coverage.warnings, DIAGNOSTIC_SEARCH_INCOMPLETE])] : coverage.warnings,
  };

  const fallbackWhere = {
      id: { notIn: [...used] },
      contentStatus: "PUBLISHED" as const,
      problem: { contentStatus: "PUBLISHED" as const },
      OR: [
        { type: "MCQ" as const, skillType: { in: ["MULTIPLE_CHOICE", "COLLOCATIONS", "PHRASAL_VERBS", "TRANSITIONS", "GRAMMAR_FOCUS"] as SkillType[] } },
        { type: "WORD_FORMATION" as const, skillType: "WORD_FORMATION" as const },
        { type: "OPEN_CLOZE" as const, skillType: "OPEN_CLOZE" as const },
        { type: "GUIDED_CLOZE" as const, skillType: "GUIDED_CLOZE" as const },
        { type: "READING_MCQ" as const, skillType: "READING" as const },
        { type: "ERROR_IDENTIFICATION" as const, skillType: "ERROR_IDENTIFICATION" as const },
      ],
      AND: [diagnosticQuestionDataWhere],
  };
  const [eligibleFallback, fallback] = await Promise.all([
    queryDiagnosticCandidates({ ...fallbackWhere, problem: { ...fallbackWhere.problem, isDiagnosticEligible: true } }, 20 - scoredCount, scan),
    queryDiagnosticCandidates(fallbackWhere, 20 - scoredCount, scan),
  ]);

  const fallbackSection = sections.find((section) => section.id === "use-of-english-core");
  for (const candidate of [...eligibleFallback, ...fallback].filter(hasUsableDiagnosticAnswer)) {
    const question = selectionQuestion(candidate);
    if (used.has(question.id)) continue;
    selected.push(question);
    used.add(question.id);
    (question.type === "READING_MCQ" ? sections.find((section) => section.id === "reading") : fallbackSection)?.questionIds.push(question.id);
    if (selected.length >= 20) break;
  }

  return {
    questions: selected.slice(0, 35), sections, searchIncomplete: scan.incomplete,
    coverageWarnings: scan.incomplete ? [...new Set([...coverage.warnings, DIAGNOSTIC_SEARCH_INCOMPLETE])] : coverage.warnings,
  };
}

export function isDiagnosticSelectionReady(selection: Awaited<ReturnType<typeof selectDiagnosticQuestions>>) {
  const scoredIds = new Set(selection.questions.filter((question) => isAutoMarkableDiagnosticType(question.type)).map((question) => question.id));
  const requiredScoredIds = new Set(selection.sections
    .filter((section) => section.scored && !section.optional)
    .flatMap((section) => section.questionIds)
    .filter((id) => scoredIds.has(id)));
  return requiredScoredIds.size >= MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS;
}

export function estimateLevel(score: number, total: number): Difficulty {
  const accuracy = total > 0 ? score / total : null;
  if (accuracy === null) return "B2";
  if (accuracy < 0.4) return "B2";
  if (accuracy < 0.6) return "C1";
  if (accuracy < 0.75) return "C2";
  if (accuracy < 0.88) return "CHUYEN";
  return "HSG";
}

export { skillStatusLabel };

export async function createDiagnosticAttempt(userId: string) {
  const selection = await selectDiagnosticQuestions();
  const lockKey = `diagnostic-attempt:${userId}`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ locked: string }>>`
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text AS "locked"
    `;
    const existing = await tx.diagnosticAttempt.findFirst({
      where: { userId, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      select: diagnosticAttemptSummarySelect,
    });
    if (existing) return toLearnerDiagnosticAttemptSummaryDTO(existing);

    if (!isDiagnosticSelectionReady(selection)) throw new DiagnosticBankUnavailableError();

    try {
      await requireLearnerQuestionsAvailable(tx, selection.questions.map((question) => question.id));
    } catch (error) {
      if (error instanceof ListeningLearnerUnavailableError) throw new DiagnosticBankUnavailableError();
      throw error;
    }

    const created = await tx.diagnosticAttempt.create({
      data: {
        userId,
        status: "IN_PROGRESS",
        recommendationJson: {
          questionIds: selection.questions.map((question) => question.id),
          sections: selection.sections,
          coverageWarnings: selection.coverageWarnings,
        },
      },
      select: diagnosticAttemptSummarySelect,
    });
    return toLearnerDiagnosticAttemptSummaryDTO(created);
  }, { isolationLevel: "Serializable" });
}

export async function getDiagnosticQuestionsForAttempt(attemptId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.diagnosticAttempt.findFirst({
      where: { id: attemptId, userId },
      select: { ...diagnosticAttemptSummarySelect, recommendationJson: true },
    });
    if (!attempt) return null;
    const rawMetadata = attempt.recommendationJson;
    if (!rawMetadata || typeof rawMetadata !== "object" || Array.isArray(rawMetadata) ||
      !Array.isArray(rawMetadata.questionIds) ||
      rawMetadata.questionIds.some((id) => typeof id !== "string" || !id.trim())) return null;
    const metadata = parseAttemptMetadata(attempt.recommendationJson);
    const questionIds = metadata.questionIds;
    if (!questionIds.length || new Set(questionIds).size !== questionIds.length) return null;
    // The form renders sections, so a sanitized partial partition cannot be
    // allowed to hide or duplicate questions that the scorer will process.
    if ("sections" in rawMetadata) {
      if (!Array.isArray(rawMetadata.sections)) return null;
      if (rawMetadata.sections.length) {
        if (metadata.sections.length !== rawMetadata.sections.length ||
          new Set(metadata.sections.map((section) => section.id)).size !== metadata.sections.length) return null;
        const remaining = new Set(questionIds);
        for (const section of rawMetadata.sections) {
          if (!section || typeof section !== "object" || Array.isArray(section) || !Array.isArray(section.questionIds)) return null;
          for (const id of section.questionIds) {
            if (typeof id !== "string" || !id.trim() || !remaining.delete(id)) return null;
          }
        }
        if (remaining.size !== 0) return null;
      }
    }

    try {
      await requireLearnerQuestionsAvailable(tx, questionIds);
    } catch (error) {
      if (error instanceof ListeningLearnerUnavailableError) return null;
      throw error;
    }

    const questions = await tx.question.findMany({
      where: {
        id: { in: questionIds },
        contentStatus: "PUBLISHED",
        problem: { contentStatus: "PUBLISHED" },
      },
      select: diagnosticPresentationQuestionSelect,
    });
    const expectedIds = new Set(questionIds);
    if (questions.length !== expectedIds.size || questions.some((question) => !expectedIds.delete(question.id)) || expectedIds.size !== 0) return null;
    // Also check the rows being rendered; no unsafe result may reach the DTO.
    if (!isListeningLearnerEnabled() && questions.some((question) => hasListeningContent({ skillType: "", questionType: "" }, [question]))) return null;

    const order = new Map(questionIds.map((id, index) => [id, index]));
    const sortedQuestions = questions.sort((left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0));
    const writingRubrics = await getLearnerWritingRubrics(
      sortedQuestions.map((question) => question.id), tx,
    );
    const learnerQuestions = sortedQuestions.map((question) =>
      toLearnerQuestionDTO(
        question,
        writingRubrics.get(question.id) ?? null,
      ),
    );
    return {
      attempt: toLearnerDiagnosticAttemptSummaryDTO(attempt),
      questions: learnerQuestions,
      sections: metadata.sections.length ? metadata.sections : buildSectionsFromQuestions(learnerQuestions),
    };
  }, { isolationLevel: "RepeatableRead" });
}

function buildSectionsFromQuestions(
  questions: Array<Pick<LearnerQuestionDTO, "id" | "skillType" | "type">>,
): DiagnosticSectionPlan[] {
  return diagnosticBlueprint.map((section) => {
    const questionIds = questions
      .filter((question) => getSectionForQuestion(question.skillType, question.type as QuestionType).id === section.id)
      .map((question) => question.id);
    return {
      id: section.id,
      title: section.title,
      description: section.description,
      scored: section.items.some((item) => item.scored),
      optional: section.items.every((item) => item.optional),
      targetCount: section.items.reduce((sum, item) => sum + item.targetCount, 0),
      questionIds,
    };
  });
}

async function getDiagnosticScoringDataForAttempt(attemptId: string, userId: string) {
  const attempt = await prisma.diagnosticAttempt.findFirst({
    where: { id: attemptId, userId, status: "IN_PROGRESS" },
    select: { id: true, status: true, recommendationJson: true },
  });
  if (!attempt) return null;
  const metadata = parseAttemptMetadata(attempt.recommendationJson);
  return { attempt, metadata };
}

export async function scoreDiagnosticAttempt(attemptId: string, userId: string, answers: Record<string, unknown>) {
  const data = await getDiagnosticScoringDataForAttempt(attemptId, userId);
  if (!data) throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
  try {
    await requireLearnerQuestionsAvailable(prisma, data.metadata.questionIds);
  } catch (error) {
    if (error instanceof ListeningLearnerUnavailableError) throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
    throw error;
  }

  let scoring: { scoreSummary: DiagnosticScoreSummary; estimatedLevel: Difficulty } | undefined;

  // Use a transaction to atomically:
  // 1. Check attempt is still IN_PROGRESS
  // 2. Apply all side effects (profiles, recommendations)
  // 3. Mark attempt as COMPLETED/NEEDS_REVIEW
  //
  // The conditional UPDATE ensures only one concurrent request wins.
  // If the attempt was already finalized by another request, updateMany returns 0
  // and we throw an error.
  await runSingleWinnerTransaction<Prisma.TransactionClient, void>(
    (operation) => prisma.$transaction(operation, { isolationLevel: "Serializable" }),
    async (tx) => {
      const currentAttempt = await tx.diagnosticAttempt.findFirst({
        where: { id: attemptId, userId, status: "IN_PROGRESS" },
        select: { id: true, status: true, startedAt: true, createdAt: true, recommendationJson: true },
      });
      if (!currentAttempt) return 0;
      const existingMetadata = parseAttemptMetadata(currentAttempt.recommendationJson);
      await requireLearnerQuestionsAvailable(tx, existingMetadata.questionIds);
      const ids = existingMetadata.questionIds;
      if (!ids.length || new Set(ids).size !== ids.length) throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
      const questions: DiagnosticScoringQuestion[] = await tx.question.findMany({
        where: { id: { in: ids }, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED" } },
        select: diagnosticScoringQuestionSelect,
      });
      if (questions.length !== ids.length || new Set(questions.map((question) => question.id)).size !== ids.length) {
        throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
      }
      const order = new Map(ids.map((id, index) => [id, index]));
      const results = questions.sort((left, right) => (order.get(left.id) ?? 0) - (order.get(right.id) ?? 0)).map((question) => {
        const studentAnswer = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
        const result = checkQuestionAnswer(question, studentAnswer);
        return {
          questionId: question.id, problemId: question.problemId, skillType: question.skillType,
          difficulty: question.difficulty, isCorrect: result.isCorrect,
          hasNonBlankAnswer: hasDiagnosticAnswer(question.type, studentAnswer),
          diagnosticWeight: question.problem.diagnosticWeight,
          topics: question.problem.problemTopics.map(({ topic }) => topic),
        };
      });
      const scoreSummary = calculateDiagnosticScore(results);
      const estimatedLevel = scoreSummary.estimatedLevel;
      const finalStatus = results.some((result) => result.isCorrect === null) ? "NEEDS_REVIEW" : "COMPLETED";
      scoring = { scoreSummary, estimatedLevel };
      const completedAt = new Date();
      const recommendationJson = JSON.parse(JSON.stringify({
        hasNonBlankAnswer: results.some(result => result.hasNonBlankAnswer),
        questionIds: existingMetadata.questionIds,
        sections: existingMetadata.sections,
        coverageWarnings: existingMetadata.coverageWarnings,
        results: results.map((result) => ({
          questionId: result.questionId, problemId: result.problemId, skillType: result.skillType,
          difficulty: result.difficulty, isCorrect: result.isCorrect,
        })),
        scoring: {
          weightedAccuracy: scoreSummary.weightedAccuracy, rawCorrect: scoreSummary.rawCorrect,
          rawAttempted: scoreSummary.rawAttempted, confidence: scoreSummary.confidence,
          confidenceLabel: scoreSummary.confidenceLabel, confidenceReason: scoreSummary.confidenceReason,
          strengths: scoreSummary.strengths, weakAreas: scoreSummary.weakAreas,
          levelExplanation: diagnosticLevelExplanation(estimatedLevel),
        },
      }));
      const safetyProven = questions.every((question) => {
        const parent = question.problem;
        return parent && typeof parent.skillType === "string" && typeof parent.questionType === "string" &&
          Array.isArray(parent.questions) && parent.questions.some((sibling) => sibling.id === question.id &&
            sibling.skillType === question.skillType && sibling.type === question.type) &&
          parent.questions.every((sibling) => typeof sibling.id === "string" && typeof sibling.skillType === "string" &&
            typeof sibling.type === "string" && Object.hasOwn(sibling, "metadata")) &&
          !hasListeningContent(parent, parent.questions);
      });
      if (!isListeningLearnerEnabled() && !safetyProven) throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
      const storedRecommendation = !safetyProven ? recommendationJson : {
        ...recommendationJson,
        listeningSafetyProof: { version: 1, signature: signDiagnosticSafety({
          attemptId, userId, status: finalStatus, completedAt: completedAt.toISOString(),
          startedAt: currentAttempt.startedAt.toISOString(), createdAt: currentAttempt.createdAt.toISOString(),
          updatedAt: completedAt.toISOString(),
          score: scoreSummary.score, total: scoreSummary.total, estimatedLevel,
          skillBreakdownJson: scoreSummary.skillBreakdown, topicBreakdownJson: scoreSummary.topicBreakdown,
          recommendationJson,
        }) },
      };
      const claimed = await tx.diagnosticAttempt.updateMany({
        where: {
          id: attemptId,
          userId,
          status: "IN_PROGRESS",
        },
        data: {
          status: finalStatus,
          completedAt,
          ...(safetyProven ? { updatedAt: completedAt } : {}),
          score: scoreSummary.score,
          total: scoreSummary.total,
          estimatedLevel,
          skillBreakdownJson: scoreSummary.skillBreakdown,
          topicBreakdownJson: scoreSummary.topicBreakdown,
          recommendationJson: storedRecommendation,
        },
      });
      return claimed.count;
    },
    async (tx) => {
      if (!scoring) throw new Error(DIAGNOSTIC_UNAVAILABLE_MESSAGE);
      const { scoreSummary, estimatedLevel } = scoring;
      for (const item of scoreSummary.skillBreakdown) {
        await tx.userSkillProfile.upsert({
          where: { userId_skillType: { userId, skillType: item.skillType } },
          create: {
            userId,
            skillType: item.skillType,
            estimatedLevel,
            accuracy: item.accuracy,
            attempted: item.attempted,
            correct: item.correct,
            confidence: Math.min(1, item.attempted / 10),
          },
          update: {
            estimatedLevel,
            accuracy: item.accuracy,
            attempted: item.attempted,
            correct: item.correct,
            confidence: Math.min(1, item.attempted / 10),
            lastUpdatedAt: new Date(),
          },
        });
      }

      for (const item of scoreSummary.topicBreakdown) {
        await tx.userTopicProfile.upsert({
          where: { userId_topicId: { userId, topicId: item.topicId } },
          create: {
            userId,
            topicId: item.topicId,
            estimatedLevel,
            accuracy: item.accuracy,
            attempted: item.attempted,
            correct: item.correct,
            confidence: Math.min(1, item.attempted / 8),
          },
          update: {
            estimatedLevel,
            accuracy: item.accuracy,
            attempted: item.attempted,
            correct: item.correct,
            confidence: Math.min(1, item.attempted / 8),
            lastUpdatedAt: new Date(),
          },
        });
      }

      await tx.learningRecommendation.updateMany({
        where: { userId, status: "ACTIVE", recommendationType: { not: "WRONG_QUESTION_RETRY" } },
        data: { status: "DISMISSED" },
      });
      await createDiagnosticRecommendationsTx(tx, userId, scoreSummary, estimatedLevel);
    },
    DIAGNOSTIC_UNAVAILABLE_MESSAGE,
  );
}

/**
 * Create diagnostic recommendations within a transaction.
 */
async function createDiagnosticRecommendationsTx(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  scoreSummary: DiagnosticScoreSummary,
  estimatedLevel: Difficulty
) {
  const solved = await tx.userProblemStatus.findMany({
    where: { userId, status: "SOLVED" },
    select: { problemId: true },
  });
  const solvedIds = solved.map((item) => item.problemId);

  for (const [index, skill] of scoreSummary.weakAreas.entries()) {
    const problem = await tx.problem.findFirst({
      where: {
        contentStatus: "PUBLISHED",
        ...gymPracticeProblemWhere,
        skillType: skill.skillType,
        id: { notIn: solvedIds },
      },
      orderBy: [{ recommendedMinLevel: "asc" }, { difficulty: "asc" }, { orderIndex: "asc" }],
    });
    await tx.learningRecommendation.create({
      data: {
        userId,
        recommendationType: problem ? "NEXT_PROBLEM" : "SKILL_FOCUS",
        skillType: skill.skillType,
        problemId: problem?.id,
        reason: `Diagnostic cho thấy bạn cần luyện thêm ${skill.label}.`,
        priority: 120 - index * 10,
      },
    });
  }

  const weakTopics = scoreSummary.topicBreakdown
    .filter((topic) => topic.attempted >= 2 && (topic.accuracy ?? 1) < 0.7)
    .slice(0, 3);
  for (const [index, topic] of weakTopics.entries()) {
    const problem = await tx.problem.findFirst({
      where: {
        contentStatus: "PUBLISHED",
        ...gymPracticeProblemWhere,
        id: { notIn: solvedIds },
        problemTopics: { some: { topicId: topic.topicId } },
      },
      orderBy: [{ difficulty: "asc" }, { orderIndex: "asc" }],
    });
    await tx.learningRecommendation.create({
      data: {
        userId,
        recommendationType: "TOPIC_REVIEW",
        topicId: topic.topicId,
        problemId: problem?.id,
        reason: `Bạn thường sai các câu liên quan đến ${topic.topicName}.`,
        priority: 90 - index * 10,
      },
    });
  }

  const levelProblem = await tx.problem.findFirst({
    where: {
      contentStatus: "PUBLISHED",
        ...gymPracticeProblemWhere,
      difficulty: estimatedLevel,
      id: { notIn: solvedIds },
    },
    orderBy: [{ orderIndex: "asc" }],
  });
  if (levelProblem) {
    await tx.learningRecommendation.create({
      data: {
        userId,
        recommendationType: "NEXT_PROBLEM",
        skillType: levelProblem.skillType,
        problemId: levelProblem.id,
        reason: `Bài này phù hợp với level ${estimatedLevel} hiện tại của bạn.`,
        priority: 70,
      },
    });
  }
}

export async function getLatestDiagnosticAttempt(userId: string, status?: "IN_PROGRESS" | "COMPLETED" | "NEEDS_REVIEW" | "ABANDONED") {
  const attempt = await prisma.diagnosticAttempt.findFirst({
    where: { userId, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    select: diagnosticAttemptSummarySelect,
  });
  return attempt ? toLearnerDiagnosticAttemptSummaryDTO(attempt) : null;
}

// A finished attempt = the learner submitted the test. NEEDS_REVIEW counts as
// finished: the auto-scored result exists; non-auto-scored content remains pending review.
const FINISHED_DIAGNOSTIC_STATUSES = ["COMPLETED", "NEEDS_REVIEW"] as const;

async function safeDiagnosticResult(
  userId: string,
  attempt: Prisma.DiagnosticAttemptGetPayload<{ select: typeof diagnosticResultSelect }> | null,
) {
  if (!attempt) return null;
  if (!isListeningLearnerEnabled()) {
    const recorded = parseAttemptMetadata(attempt.recommendationJson);
    const ids = new Set(recorded.questionIds);
    if (ids.size === 0 || ids.size !== recorded.questionIds.length || recorded.results.length !== ids.size ||
      recorded.results.some((result) => result.skillType === "LISTENING" || !ids.delete(result.questionId)) || ids.size !== 0) return null;
    const summaryDates = [attempt.startedAt, attempt.createdAt, attempt.updatedAt];
    if (!(attempt.completedAt instanceof Date) || !Number.isFinite(attempt.completedAt.getTime()) ||
      summaryDates.some((value) => !(value instanceof Date) || !Number.isFinite(value.getTime())) ||
      !attempt.recommendationJson || typeof attempt.recommendationJson !== "object" || Array.isArray(attempt.recommendationJson)) return null;
    const { listeningSafetyProof, ...recommendationJson } = attempt.recommendationJson;
    if (!verifyDiagnosticSafety({
      attemptId: attempt.id, userId, status: attempt.status, completedAt: attempt.completedAt.toISOString(),
      startedAt: attempt.startedAt.toISOString(), createdAt: attempt.createdAt.toISOString(),
      updatedAt: attempt.updatedAt.toISOString(),
      score: attempt.score, total: attempt.total, estimatedLevel: attempt.estimatedLevel,
      skillBreakdownJson: attempt.skillBreakdownJson, topicBreakdownJson: attempt.topicBreakdownJson, recommendationJson,
    }, listeningSafetyProof)) return null;
  }
  return toLearnerDiagnosticResultDTO(attempt);
}

export async function getLatestFinishedDiagnosticAttempt(userId: string) {
  const attempt = await prisma.diagnosticAttempt.findFirst({
    where: {
      userId,
      status: { in: [...FINISHED_DIAGNOSTIC_STATUSES] },
      completedAt: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: diagnosticAttemptSummarySelect,
  });
  return attempt ? toLearnerDiagnosticAttemptSummaryDTO(attempt) : null;
}

export async function getLearnerDiagnosticResult(
  attemptId: string,
  userId: string,
): Promise<LearnerDiagnosticResultDTO | null> {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.diagnosticAttempt.findFirst({
      where: {
        id: attemptId,
        userId,
        status: { in: [...FINISHED_DIAGNOSTIC_STATUSES] },
        completedAt: { not: null },
      },
      select: diagnosticResultSelect,
    });
    return safeDiagnosticResult(userId, attempt);
  }, { isolationLevel: "RepeatableRead" });
}

export async function getLatestLearnerDiagnosticResult(
  userId: string,
): Promise<LearnerDiagnosticResultDTO | null> {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.diagnosticAttempt.findFirst({
      where: {
        userId,
        status: { in: [...FINISHED_DIAGNOSTIC_STATUSES] },
        completedAt: { not: null },
      },
      orderBy: { createdAt: "desc" },
      select: diagnosticResultSelect,
    });
    return safeDiagnosticResult(userId, attempt);
  }, { isolationLevel: "RepeatableRead" });
}

export async function hasCompletedDiagnostic(userId: string) {
  const attempt = await prisma.diagnosticAttempt.findFirst({
    where: { userId, status: { in: [...FINISHED_DIAGNOSTIC_STATUSES] } },
    select: { id: true },
  });
  return Boolean(attempt);
}

export async function getActiveLearningRecommendations(userId: string, take = 6) {
  return prisma.learningRecommendation.findMany({
    where: {
      userId,
      status: "ACTIVE",
      OR: [{ problemId: null }, { problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere } }],
    },
    include: {
      problem: {
        include: { problemTopics: { include: { topic: true } } },
      },
      topic: true,
    },
    orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    take,
  });
}

export async function getRecommendedModeCounts(userId: string) {
  const [reading, writing, listening, useOfEnglish] = await Promise.all([
    prisma.problem.count({ where: { contentStatus: "PUBLISHED", skillType: "READING" } }),
    prisma.problem.count({ where: { contentStatus: "PUBLISHED", skillType: "WRITING" } }),
    prisma.problem.count({ where: { contentStatus: "PUBLISHED", skillType: "LISTENING" } }),
    prisma.problem.count({
      where: {
        contentStatus: "PUBLISHED",
        skillType: { notIn: ["READING", "WRITING", "LISTENING"] },
        userStatuses: { none: { userId, status: "SOLVED" } },
      },
    }),
  ]);
  return { reading, writing, listening, useOfEnglish };
}

export function getDiagnosticMetadata(value: unknown) {
  return parseAttemptMetadata(value);
}

export function getReadableSkillStatus(accuracy: number | null | undefined, attempted: number | undefined) {
  return skillStatusLabel(accuracy ?? null, attempted ?? 0);
}

export function getSkillLabel(skillType: SkillType) {
  return skillLabels[skillType];
}
