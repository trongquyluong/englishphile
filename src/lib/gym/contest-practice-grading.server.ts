import "server-only";

import { z } from "zod";
import { mockPaperSettings, type MockAnswers } from "@/lib/timed-mock/paper";
import { answerProgress } from "@/lib/timed-mock/progress";
import { projectMockReview, type MockReviewItem } from "@/lib/timed-mock/review";
import { scoreMock, validAnswer } from "@/lib/timed-mock/scoring";
import { contestPracticeQuestionId, scrubContestAttribution, toLearnerContestPractice, type ProjectedPractice } from "./contest-projection";

const answersSchema = z.record(
  z.string().regex(/^q-(?:[1-9]|[1-3][0-9]|40)$/),
  z.union([z.string().max(500), z.object({
    line: z.string().regex(/^\d{0,3}$/), mistake: z.string().max(500), correction: z.string().max(500),
  }).strict()]),
);

function objectiveReview(item: MockReviewItem, entry: ProjectedPractice): MockReviewItem {
  const clean = (text: string) => scrubContestAttribution(text, entry);
  const { answer, status, points, explanation, accepted } = item;
  return { answer, status, points, explanation: explanation && clean(explanation), accepted:
    accepted?.type === "text" ? { type: "text", variants: accepted.variants.map(clean) }
      : accepted?.type === "correction" ? { type: "correction", pairs: accepted.pairs.map(({ line, mistake, correction }) =>
        ({ line, mistake: clean(mistake), correction: clean(correction) })) } : accepted,
  };
}

export function gradeContestPractice(entry: ProjectedPractice, revision: string, input: unknown) {
  const learner = toLearnerContestPractice(entry);
  if (learner.revision !== revision) return { error: "Đề vừa thay đổi. Hãy tải lại trang rồi làm bài." };
  const parsed = answersSchema.safeParse(input);
  if (!parsed.success) return { error: "Câu trả lời chưa đúng định dạng." };
  const answers = parsed.data;
  const sourceAnswers: MockAnswers = {};
  const questions = entry.paper.sections[0].questions;
  for (const [id, answer] of Object.entries(answers)) {
    const question = questions[Number(id.slice(2)) - 1];
    if (!question || question.type === "writing" || !validAnswer(question, answer)) {
      return { error: "Câu trả lời chưa đúng định dạng." };
    }
    sourceAnswers[question.id] = answer;
  }
  if (!learner.section.questions.some(question => answerProgress(question, answers[question.id]) !== "empty")) {
    return { error: "Hãy trả lời ít nhất một câu trước khi nộp." };
  }
  const result = scoreMock(entry.paper, sourceAnswers);
  const { items: sourceItems } = projectMockReview(entry.paper, sourceAnswers, result, false);
  const items = Object.fromEntries(questions.map((question, index) =>
    [contestPracticeQuestionId(index), objectiveReview(sourceItems[question.id], entry)]));
  const scale = mockPaperSettings(entry.paper).scoreScale;
  return { answers, grade: { items, score: (result.total ?? 0) / scale, max: result.max / scale, scale } };
}

export type ContestPracticeGrade = NonNullable<ReturnType<typeof gradeContestPractice>["grade"]>;
