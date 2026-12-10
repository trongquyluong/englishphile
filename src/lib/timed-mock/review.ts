import "server-only";

import { learnerPaper, type MockAnswer, type MockAnswers, type MockPaper } from "./paper";
import { answerProgress } from "./progress";
import { allocateMockPoints, writingTasks, type MockResult, type WritingGrade } from "./scoring";
import { projectWritingCriteria, projectWritingFeedback, type WritingFeedback } from "./writing-feedback";
import type { WritingLength } from "@/lib/writing-task";

export type MockReviewStatus = "correct" | "partial" | "incorrect" | "blank" | "pending" | "graded" | "unscored";

type AcceptedAnswer =
  | { type: "choice"; id: string; acceptedKeys?: string[] }
  | { type: "text"; variants: string[] }
  | { type: "correction"; pairs: Array<{ line?: number; mistake: string; correction: string }> };

export type MockReviewItem = {
  answer?: MockAnswer;
  accepted?: AcceptedAnswer;
  points: number | null;
  status: MockReviewStatus;
  grade?: Pick<WritingGrade, "id" | "criteria">;
  feedback?: WritingFeedback;
  writingTitle?: string;
  length?: WritingLength;
  rubricLabel?: string;
  writingStatus?: "graded" | "blank" | "pending" | "selection";
  explanation?: string;
  modelAnswer?: string;
  rubric?: Array<{ id: string; label: string; max: number; anchors: string }>;
};

export function projectMockReview(paper: MockPaper, answers: MockAnswers, result: MockResult, listening: boolean) {
  const sourceSections = new Map(paper.sections.map(section => [section.id, section]));
  const omittedCorrections = new Map<string, Array<{ line: number; explanation: string }>>();
  const mixedCorrectionSlots = new Set<string>();
  for (const section of paper.sections) {
    const notes = section.questions.flatMap(question =>
      question.type === "correction" && question.unscored && question.sourceLine && question.explanation
        ? [{ line: question.sourceLine, explanation: question.explanation }] : []);
    if (!notes.length) continue;
    omittedCorrections.set(section.id, notes.sort((a, b) => a.line - b.line));
    section.questions.forEach(question => mixedCorrectionSlots.add(question.id));
  }
  const sections = learnerPaper(paper, listening).map(section => ({
    ...section, transcript: sourceSections.get(section.id)?.transcript,
    unscoredCorrections: omittedCorrections.get(section.id),
  }));
  const visible = new Map(sections.flatMap(section => section.questions.map(question => [question.id, { question, section }] as const)));
  const allocations = allocateMockPoints(paper, answers, result.writing);
  const tasks = new Map(writingTasks(paper, answers).tasks.map(task => [task.id, task]));
  const items: Record<string, MockReviewItem> = {};
  for (const question of paper.sections.flatMap(section => section.questions)) {
    const entry = visible.get(question.id);
    if (!entry) continue;
    const projected = entry.question;
    const answer = answers[question.id];
    const allocation = allocations.get(question.id);
    const grade = result.writing.find(item => item.id === question.id);
    const progress = answerProgress(projected, answer);

    if (question.type === "writing") {
      const hasText = typeof answer === "object" && "text" in answer && !!answer.text.trim();
      if (projected.type !== "writing") continue;
      const selected = typeof answer === "object" && "choice" in answer ? projected.choices.find(choice => choice.id === answer.choice) : undefined;
      const task = tasks.get(question.id);
      const status = grade ? "graded" : hasText ? "pending" : "blank";
      items[question.id] = {
        answer, points: hasText && !grade ? null : allocation?.points ?? 0,
        grade: grade && { id: grade.id, criteria: projectWritingCriteria(grade) },
        feedback: grade?.feedback && task ? projectWritingFeedback(grade.feedback, task, paper.version, grade.criteria) ?? undefined : undefined,
        writingTitle: selected?.title ?? projected.title, length: selected?.length ?? projected.length,
        writingStatus: hasText && !task ? "selection" : status,
        explanation: question.explanation, modelAnswer: question.modelAnswer, status,
        rubricLabel: task?.description.rubricLabel ?? (paper.edition === "ha-noi" ? "Rubric Englishphile" : undefined),
        rubric: paper.registration || paper.edition === "ha-noi" || paper.edition === "hung-yen" || paper.edition === "da-nang" ? question.rubric : undefined,
      };
      continue;
    }

    if ((question.type === "choice" || question.type === "text") && question.unscored) {
      items[question.id] = { answer, points: null, explanation: question.explanation, status: "unscored" };
      continue;
    }

    // An unordered row earns the points of the key it actually matched. If the
    // same line was used again, show that line's key and the zero it earned.
    const matched = allocation?.matched;
    if (question.type === "correction" && typeof answer === "object" && "line" in answer &&
        entry.section.unscoredCorrections?.some(note => note.line === Number(answer.line))) {
      items[question.id] = { answer, points: null, status: "unscored" };
      continue;
    }
    const correctionKey = matched ?? question;
    const accepted: AcceptedAnswer | undefined = question.type === "choice" ? { type: "choice", id: question.key!, ...(question.acceptedKeys ? { acceptedKeys: question.acceptedKeys } : {}) }
      : question.type === "text" ? { type: "text", variants: question.variants }
      : correctionKey.type === "correction" && !correctionKey.unscored ? { type: "correction", pairs: correctionKey.pairs } : undefined;
    const points = allocation?.points ?? 0;
    items[question.id] = {
      answer, accepted, points, explanation: mixedCorrectionSlots.has(question.id) ? matched?.explanation : question.explanation,
      status: progress === "empty" ? "blank" : points === question.points ? "correct" : points > 0 ? "partial" : "incorrect",
    };
  }
  return { sections, items };
}
