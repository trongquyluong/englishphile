import "server-only";

import { learnerPaper, type MockAnswer, type MockAnswers, type MockPaper } from "./paper";
import { answerProgress } from "./progress";
import { allocateMockPoints, type MockResult, type WritingGrade } from "./scoring";

export type MockReviewStatus = "correct" | "incorrect" | "blank" | "pending" | "graded";

type AcceptedAnswer =
  | { type: "choice"; id: string; acceptedKeys?: string[] }
  | { type: "text"; variants: string[] }
  | { type: "correction"; pairs: Array<{ line?: number; mistake: string; correction: string }> };

export type MockReviewItem = {
  answer?: MockAnswer;
  accepted?: AcceptedAnswer;
  points: number | null;
  status: MockReviewStatus;
  grade?: WritingGrade;
  explanation?: string;
  modelAnswer?: string;
  rubric?: Array<{ id: string; label: string; max: number; anchors: string }>;
};

export function projectMockReview(paper: MockPaper, answers: MockAnswers, result: MockResult, listening: boolean) {
  const sections = learnerPaper(paper, listening);
  const visible = new Map(sections.flatMap(section => section.questions.map(question => [question.id, question] as const)));
  const allocations = allocateMockPoints(paper, answers, result.writing);
  const items: Record<string, MockReviewItem> = {};
  for (const question of paper.sections.flatMap(section => section.questions)) {
    const projected = visible.get(question.id);
    if (!projected) continue;
    const answer = answers[question.id];
    const allocation = allocations.get(question.id);
    const grade = result.writing.find(item => item.id === question.id);
    const progress = answerProgress(projected, answer);

    if (question.type === "writing") {
      const hasText = typeof answer === "object" && "text" in answer && !!answer.text.trim();
      items[question.id] = {
        answer, points: hasText && !grade ? null : allocation?.points ?? 0,
        grade, explanation: question.explanation, modelAnswer: question.modelAnswer,
        rubric: paper.edition === "ha-noi" ? question.rubric : undefined, status: grade ? "graded" : hasText ? "pending" : "blank",
      };
      continue;
    }

    // An unordered row earns the points of the key it actually matched. If the
    // same line was used again, show that line's key and the zero it earned.
    const matched = allocation?.matched;
    const accepted: AcceptedAnswer = question.type === "choice" ? { type: "choice", id: question.key, ...(question.acceptedKeys ? { acceptedKeys: question.acceptedKeys } : {}) }
      : question.type === "text" ? { type: "text", variants: question.variants }
      : { type: "correction", pairs: matched?.type === "correction" ? matched.pairs : question.pairs };
    const points = allocation?.points ?? 0;
    items[question.id] = {
      answer, accepted, points, explanation: question.explanation, status: progress === "empty" ? "blank" : points ? "correct" : "incorrect",
    };
  }
  return { sections, items };
}
