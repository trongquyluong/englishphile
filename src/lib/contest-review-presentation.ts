import "server-only";

import type { ContestWithProblems } from "@/lib/contests";
import type { LearnerContestQuestionResult, LearnerContestResult } from "@/lib/dto/contest-attempt";
import { learnerFeedbackForCorrectness, normalizeLearnerExplanation } from "@/lib/dto/submission";
import { gradedReviewKey } from "@/lib/graded-review-key";
import type { QuestionType, Prisma } from "@prisma/client";
import type { ListeningTranscriptReviewDTO } from "@/lib/listening-transcript-review";
import type { Option, SubmissionResultPayload } from "@/lib/problem-types";
import { normalizeReviewStudentAnswer } from "@/lib/submission-review-data";
import { collectPassages, questionNumber, type ExamPassage } from "@/components/exam/exam-questions";
import type { ReviewQuestion } from "@/components/exam/review-model";

export type ContestReviewSection = {
  id: string;
  title: string;
  questions: ReviewQuestion[];
  passages: ExamPassage[];
  result: SubmissionResultPayload;
};

type CurrentQuestion = {
  id: string;
  updatedAt: Date;
  prompt: string | null;
  type: QuestionType;
  answer?: Prisma.JsonValue;
  answerJson?: Prisma.JsonValue;
  options?: unknown;
  optionsJson?: unknown;
  passage?: string | null;
  explanation?: string | null;
};

function readOptions(value: unknown): Option[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((option) => {
    if (!option || typeof option !== "object") return [];
    const id = option.id ?? option.label;
    const text = option.text;
    if (typeof id !== "string" && typeof id !== "number") return [];
    return [{ id: String(id), text: typeof text === "string" || typeof text === "number" ? String(text) : "" }];
  });
}

function isListening(type: string | undefined) {
  return type === "LISTENING_MCQ" || type === "LISTENING_SHORT_ANSWER";
}

export function buildContestReviewSections(
  contest: ContestWithProblems,
  saved: LearnerContestResult,
  submittedAt: Date,
  transcripts: ListeningTranscriptReviewDTO[],
  allowExplanations: boolean,
): ContestReviewSection[] {
  const closed = contest.status === "DRAFT" || contest.status === "ARCHIVED";
  let offset = 0;

  function build(id: string, title: string, results: LearnerContestQuestionResult[], live: CurrentQuestion[], passage?: string | null): ContestReviewSection {
    const currentById = new Map(live.map((question) => [question.id, question]));
    const entries = results.map((item, index) => {
      const current = currentById.get(item.questionId);
      // Legacy snapshots are usable on their own. Reuse passage/options only when their
      // IDs, authored prompts and available revision timestamps match the saved review.
      const same = !closed && current && current.updatedAt <= submittedAt &&
        current.type === item.type && (current.prompt ?? "") === (item.prompt ?? "");
      const explanation = same && allowExplanations ? normalizeLearnerExplanation(current.explanation) : null;
      const key = saved.version === 2 || item.reviewKey ? item.reviewKey : same
        ? gradedReviewKey({ type: current.type, answer: current.answer ?? current.answerJson ?? null,
          options: current.options ?? current.optionsJson, explanation: current.explanation ?? null })
        : undefined;
      return {
        question: {
          id: item.questionId, number: questionNumber(item.prompt, offset + index + 1),
          prompt: item.prompt, rootWord: item.rootWord, type: item.type,
          options: same ? readOptions(current.options ?? current.optionsJson) : [],
          passage: same && !isListening(item.type) ? current.passage : undefined,
        },
        matched: Boolean(same),
        answer: {
          questionId: item.questionId, isCorrect: item.isCorrect,
          studentAnswer: normalizeReviewStudentAnswer(item.studentAnswer),
          feedback: learnerFeedbackForCorrectness(item.isCorrect),
          ...(explanation ? { explanation } : {}),
          ...key,
        },
      };
    });
    offset += results.length;
    const questions = entries.map((entry) => entry.question);
    const canShowSectionPassage = entries.length > 0 && entries.every((entry) => entry.matched && !isListening(entry.question.type));
    const passages = passage?.trim() && canShowSectionPassage
      ? [{ text: passage, questionIds: questions.map((question) => question.id) }]
      : collectPassages(questions);
    return {
      id, title, questions, passages,
      result: {
        status: "SUBMITTED", score: results.filter((item) => item.isCorrect === true).length,
        total: results.filter((item) => item.isCorrect !== null).length,
        answers: entries.map((entry) => entry.answer), listeningTranscripts: [],
      },
    };
  }

  const sections = [
    ...saved.problems.map((group) => {
      const match = (contest.problems ?? []).find((entry) => entry.problemId === group.problemId &&
        (!group.contestProblemId || entry.id === group.contestProblemId));
      const live = match?.problem.contentStatus === "PUBLISHED" && match.problem.updatedAt <= submittedAt
        ? match.problem.questions.filter((question) => question.contentStatus === "PUBLISHED") : [];
      return build(`problem:${group.problemId}`, group.title, group.results, live);
    }),
    ...saved.sectionResults.map((group) => {
      const match = (contest.sections ?? []).find((entry) => entry.id === group.sectionId);
      const live = match && match.updatedAt <= submittedAt ? match.questions : [];
      return build(`section:${group.sectionId}`, group.sectionTitle, group.results, live, match?.passageText);
    }),
  ];

  const listeningSection = sections.find((section) => section.questions.some((question) => isListening(question.type))) ?? sections[0];
  if (listeningSection) listeningSection.result.listeningTranscripts = transcripts;
  return sections;
}
