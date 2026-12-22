import "server-only";

import { z } from "zod";
import { mockPaperSettings } from "@/lib/timed-mock/paper";
import { answerProgress } from "@/lib/timed-mock/progress";
import { projectMockReview } from "@/lib/timed-mock/review";
import { scoreMock, validAnswer } from "@/lib/timed-mock/scoring";
import { toLearnerContestPractice, type ProjectedPractice } from "./contest-projection";

const answersSchema = z.record(
  z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  z.union([z.string().max(500), z.object({
    line: z.string().regex(/^\d{0,3}$/), mistake: z.string().max(500), correction: z.string().max(500),
  }).strict()]),
);

export function gradeContestPractice(entry: ProjectedPractice, revision: string, input: unknown) {
  const learner = toLearnerContestPractice(entry);
  if (learner.revision !== revision) return { error: "Đề vừa thay đổi. Hãy tải lại trang rồi làm bài." };
  const parsed = answersSchema.safeParse(input);
  if (!parsed.success) return { error: "Câu trả lời chưa đúng định dạng." };
  const answers = parsed.data;
  const questions = new Map(entry.paper.sections[0].questions.map(question => [question.id, question]));
  for (const [id, answer] of Object.entries(answers)) {
    const question = questions.get(id);
    if (!question || question.type === "writing" || !validAnswer(question, answer)) {
      return { error: "Câu trả lời chưa đúng định dạng." };
    }
  }
  if (!learner.section.questions.some(question => answerProgress(question, answers[question.id]) !== "empty")) {
    return { error: "Hãy trả lời ít nhất một câu trước khi nộp." };
  }
  const result = scoreMock(entry.paper, answers);
  const { items } = projectMockReview(entry.paper, answers, result, false);
  const scale = mockPaperSettings(entry.paper).scoreScale;
  return { grade: { items, score: (result.total ?? 0) / scale, max: result.max / scale, scale } };
}

export type ContestPracticeGrade = NonNullable<ReturnType<typeof gradeContestPractice>["grade"]>;
