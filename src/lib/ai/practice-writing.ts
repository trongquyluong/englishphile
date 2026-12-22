import "server-only";

import { WritingGraderError, type WritingProviderRequest } from "@/lib/ai/writing-grader";
import { gradeWritingTwoPass } from "@/lib/ai/writing-two-pass";
import type { WritingTask } from "@/lib/timed-mock/scoring";
import { projectWritingFeedback } from "@/lib/timed-mock/writing-feedback";
import { readWritingLength } from "@/lib/writing-task";
import type { WritingGradeResult } from "@/lib/writing-grader-shared";
import type { WritingPrompt } from "@/lib/writing-prompts";

export const PRACTICE_RUBRIC_VERSION = "practice-30-v2";

const practiceCriteria = [
  { id: "content", label: "Nội dung", max: 9 },
  { id: "organization", label: "Bố cục", max: 9 },
  { id: "vocabulary", label: "Từ vựng", max: 4 },
  { id: "grammar", label: "Ngữ pháp", max: 5 },
];

export async function gradePracticeWriting(
  prompt: WritingPrompt & { rubric: string; task?: WritingTask["description"] },
  text: string,
  provider: WritingProviderRequest,
): Promise<WritingGradeResult & { model: string }> {
  const task: WritingTask = {
    id: prompt.slug,
    optionId: null,
    prompt: prompt.statement,
    selectedPrompt: prompt.statement,
    text,
    source: prompt.source,
    description: prompt.task ?? {
      title: prompt.sourceTitle ?? prompt.title,
      genre: prompt.writingFormat,
      audience: prompt.audience,
      length: readWritingLength(prompt.targetWordCount),
      requirements: [],
    },
    rubric: practiceCriteria.map(criterion => ({ ...criterion, anchors: prompt.rubric })),
  };

  const { grades: [grade], proofread, model } = await gradeWritingTwoPass(
    [task], PRACTICE_RUBRIC_VERSION, false, provider, "practice",
  );
  const feedback = projectWritingFeedback(grade.feedback, task, PRACTICE_RUBRIC_VERSION, grade.criteria);
  const scan = proofread.get(task.id);
  if (!feedback || !scan) {
    throw new WritingGraderError("INVALID_RESPONSE", "Practice Writing feedback failed validation");
  }

  const round = (score: number) => Number(score.toFixed(1));
  const [content, organization, vocabulary, grammar] = grade.criteria.map((criterion, index) => ({
    score: criterion.score,
    maxScore: criterion.max,
    comment: feedback.criteria[index].comment,
  }));
  const mechanicsErrors = scan.errors.filter(error => error.category === "spelling" || error.category === "punctuation");
  const mechanics = {
    score: Math.max(0, 3 - mechanicsErrors.reduce((deduction, error) => deduction + (error.severity === "major" ? 1 : 0.5), 0)),
    maxScore: 3,
    comment: mechanicsErrors.length
      ? `Có ${mechanicsErrors.length} lỗi chính tả hoặc dấu câu đã đối chiếu. Xem nhận xét trong bài.`
      : "Chưa ghi nhận lỗi chính tả hoặc dấu câu trong lượt chấm này.",
  };

  return {
    model,
    totalScore: round(content.score + organization.score + vocabulary.score + grammar.score + mechanics.score),
    maxScore: 30,
    criteria: {
      content, organization, mechanics,
      language: { score: round(vocabulary.score + grammar.score), maxScore: 9, comment: `${vocabulary.comment} ${grammar.comment}` },
    },
    overallComment: feedback.summary,
    strengths: [],
    priorityIssues: [],
    detailedFeedback: [],
    nextPracticeTasks: feedback.revisionPlan,
    warnings: [],
    annotations: feedback.annotations.flatMap(({ evidence, kind, reason, revision }) => evidence?.span ? [{
      kind, excerpt: text.slice(evidence.span.start, evidence.span.end), ...evidence.span, reason, revision,
    }] : []),
  };
}
