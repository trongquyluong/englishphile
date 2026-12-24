import "server-only";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { mockPaperSettings } from "@/lib/timed-mock/paper";
import { writingTasks, type MockResult, type WritingGrade } from "@/lib/timed-mock/scoring";
import type { MockAnswers } from "@/lib/timed-mock/paper";
import { getSubmittedMockSnapshot } from "@/lib/timed-mock/service";
import { projectWritingFeedback } from "@/lib/timed-mock/writing-feedback";
import { WRITING_GRADER_MAX_ESSAY_CHARS } from "@/lib/writing-grader-shared";
import { mockRevisionPrefix, readRevisedFrom } from "./revision";
import type { RevisionScore } from "./text-diff";

export const mockRevisionInput = z.object({
  slug: z.string().min(1).max(256),
  attemptId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  questionId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
});

type MockRevisionInput = z.infer<typeof mockRevisionInput>;
const gradeShape = z.object({
  id: z.string(),
  criteria: z.array(z.object({
    id: z.string(), label: z.string(), max: z.number().positive(), score: z.number().nonnegative(),
  }).refine(row => row.score <= row.max)).min(1).max(10),
  feedback: z.unknown(),
});

export async function getMockRevisionSource(userId: string, { slug, attemptId, questionId }: MockRevisionInput) {
  const snapshot = await getSubmittedMockSnapshot(slug, attemptId, userId);
  if (!snapshot) return null;
  const { attempt, paper } = snapshot;
  const task = writingTasks(paper, attempt.answers as MockAnswers).tasks.find(row => row.id === questionId);
  const result = attempt.result as MockResult;
  if (!task || task.text.length > WRITING_GRADER_MAX_ESSAY_CHARS || !Array.isArray(result.writing)) return null;
  const parsed = gradeShape.safeParse(result.writing.find(row => row.id === questionId));
  if (!parsed.success) return null;
  const grade = parsed.data;
  const feedback = projectWritingFeedback(grade.feedback, task, paper.version, grade.criteria);
  if (!feedback) return null;
  const scale = mockPaperSettings(paper).scoreScale;
  return {
    paper, task, scale, feedback,
    storageSlug: mockRevisionPrefix + attemptId + ":" + questionId,
    original: mockRevisionScore(task.text, grade, scale),
  };
}

export async function getSavedMockRevision(
  userId: string,
  source: NonNullable<Awaited<ReturnType<typeof getMockRevisionSource>>>,
  id?: string,
) {
  const saved = await prisma.writingSubmission.findFirst({
    where: { userId, promptSlug: source.storageSlug, ...(id ? { id } : {}) },
    select: { id: true, essayText: true, resultJson: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!saved || saved.essayText.length > WRITING_GRADER_MAX_ESSAY_CHARS) return null;
  const parsed = z.object({ mockGrade: gradeShape }).safeParse(saved.resultJson);
  if (!parsed.success || parsed.data.mockGrade.id !== source.task.id) return null;
  const grade = parsed.data.mockGrade;
  const feedback = projectWritingFeedback(grade.feedback, { ...source.task, text: saved.essayText }, source.paper.version, grade.criteria);
  if (!feedback) return null;
  return {
    id: saved.id, revisedFromId: readRevisedFrom(saved.resultJson), feedback,
    score: mockRevisionScore(saved.essayText, grade, source.scale),
  };
}

export function mockRevisionScore(essayText: string, grade: Pick<WritingGrade, "criteria">, scale: number): RevisionScore {
  const criteria = grade.criteria.map(({ id, label, max, score }) => ({ id, label, maxScore: max / scale, score: score / scale }));
  return {
    essayText, criteria,
    totalScore: criteria.reduce((total, row) => total + Math.round(row.score * 10_000), 0) / 10_000,
    maxScore: criteria.reduce((total, row) => total + row.maxScore, 0),
  };
}
