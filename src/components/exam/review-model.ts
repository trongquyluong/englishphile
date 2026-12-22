import type { AnswerMap, ClientQuestion, SubmissionResultPayload } from "@/lib/problem-types";
import type { ReviewStudentAnswer } from "@/lib/submission-review-data";
import { normalizeReviewStudentAnswer } from "@/lib/submission-review-data";
import { isAnswered, optionDisplay, type ExamQuestion } from "./exam-questions";

export type ReviewStatus = "correct" | "wrong" | "blank" | "ungraded";
export type ReviewFilter = "all" | ReviewStatus;
export type ReviewQuestion = ExamQuestion & {
  rootWord?: string | null;
  type?: ClientQuestion["type"];
};
export type ReviewRow = {
  question: ReviewQuestion;
  status: ReviewStatus;
  studentAnswer?: ReviewStudentAnswer;
  selectedId?: string;
  correctOptionId?: string;
  correctAnswer?: string;
  feedback: string;
  explanation?: string;
};

export const reviewStatusLabels: Record<ReviewStatus, string> = {
  correct: "Đúng",
  wrong: "Sai",
  blank: "Bỏ trống",
  ungraded: "Chưa tính điểm",
};

function matchOption(question: ReviewQuestion, value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const id = String(value).trim().toUpperCase();
  if (!id) return undefined;
  const matches = question.options?.filter((option) => option.id.trim().toUpperCase() === id);
  return matches?.length === 1 ? matches[0].id : undefined;
}

export function buildReviewRows(
  result: SubmissionResultPayload,
  questions: ReviewQuestion[],
): ReviewRow[] {
  const presentation = new Map(questions.map((question) => [question.id, question]));
  const results = new Map(result.answers.map((answer) => [answer.questionId, answer]));
  // An owned historical result keeps its saved order even if a question has since changed.
  const ids = result.submittedAt ? result.answers.map(({ questionId }) => questionId) : [
    ...questions.filter(({ id }) => results.has(id)).map(({ id }) => id),
    ...result.answers.filter(({ questionId }) => !presentation.has(questionId)).map(({ questionId }) => questionId),
  ];
  return ids.map((id, index) => {
    const answer = results.get(id)!;
    const question = presentation.get(id) ?? { id, number: index + 1 };
    const studentAnswer = answer.studentAnswer;
    const status = answer.isCorrect === true ? "correct"
      : studentAnswer !== undefined && !isAnswered(studentAnswer) ? "blank"
        : answer.isCorrect === false ? "wrong" : "ungraded";
    const selectedId = matchOption(question, studentAnswer && typeof studentAnswer === "object" ? studentAnswer.part : studentAnswer);
    const correctOptionId = matchOption(question, answer.correctOptionId)
      ?? (answer.correctAnswer === undefined && status === "correct" ? selectedId : undefined);
    return {
      question, status, studentAnswer, selectedId, correctOptionId,
      correctAnswer: answer.correctAnswer,
      feedback: answer.feedback,
      explanation: answer.explanation,
    };
  });
}

export function withSubmittedAnswers(result: SubmissionResultPayload, answers: AnswerMap): SubmissionResultPayload {
  return {
    ...result,
    answers: result.answers.map((answer) => ({
      ...answer,
      studentAnswer: normalizeReviewStudentAnswer(Object.hasOwn(answers, answer.questionId) ? answers[answer.questionId] : null),
    })),
  };
}

export function reviewCounts(rows: ReviewRow[]) {
  const counts = { correct: 0, wrong: 0, blank: 0, ungraded: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

export function reviewOptionLabel(row: ReviewRow) {
  return row.selectedId ? optionDisplay({ id: row.selectedId, text: "" }).display : undefined;
}

export function reviewKeyLabel(row: ReviewRow) {
  return row.correctOptionId
    ? optionDisplay({ id: row.correctOptionId, text: "" }).display
    : row.correctAnswer;
}

export function nextMistake(rows: ReviewRow[], afterId?: string) {
  const index = rows.findIndex((row) => row.question.id === afterId);
  return [...rows.slice(index + 1), ...rows.slice(0, index + 1)]
    .find((row) => row.status === "wrong" || row.status === "blank");
}
