import { z } from "zod";
import { countWords } from "@/lib/writing-grader-shared";
import { locateWritingExcerpt, writingParagraphs } from "@/lib/writing-task";
import type { WritingGrade, WritingTask } from "./scoring";

const text = (max: number) => z.string().min(1).max(max).refine(value => Boolean(value.trim()));
const evidence = z.object({ paragraphId: z.number().int().positive(), excerpt: text(96) }).strict();
const feedbackKinds = ["error", "improvement"] as const;
const requirementStates = ["met", "partial", "missing"] as const;

const feedbackBody = z.object({
  summary: text(120),
  strengths: z.array(z.object({ comment: text(80), evidence }).strict()).max(2),
  annotations: z.array(z.object({
    criterionId: text(64),
    kind: z.enum(feedbackKinds),
    evidence: evidence.optional(),
    requirementId: text(40).optional(),
    paragraphId: z.number().int().positive().optional(),
    reason: text(110),
    revision: text(110).optional(),
  }).strict()).max(6),
  revisionPlan: z.array(text(110)).min(1).max(3),
}).strict();

const criterion = z.object({ score: z.number(), comment: text(110) }).strict();
const requirement = z.object({ status: z.enum(requirementStates), comment: text(85) }).strict();

const bodySchema = feedbackBody.extend({
  optionId: z.string().max(64),
  criteria: z.record(z.string(), criterion),
  requirements: z.record(z.string(), requirement),
});

const storedFeedback = z.object({
  schemaVersion: z.literal(2),
  model: z.string().min(1).max(120),
  rubricVersion: text(64),
  promptVersion: z.literal("contest-writing-v2"),
  wordCount: z.number().int().nonnegative(),
  data: bodySchema,
});

export type StoredWritingFeedback = z.infer<typeof storedFeedback>;
export type WritingFeedback = NonNullable<ReturnType<typeof projectWritingFeedback>>;

function scoreSchema(max: number, step?: number) {
  const score = step === 1 ? z.number().int() : z.number();
  return step && step !== 1 ? score.min(0).max(max).multipleOf(step) : score.min(0).max(max);
}

export function contestWritingSchema(tasks: WritingTask[], integerPoints: boolean) {
  return z.object({ criteria: z.object(Object.fromEntries(tasks.map(task => [
    task.id,
    feedbackBody.extend({
      optionId: z.literal(task.optionId ?? ""),
      criteria: z.object(Object.fromEntries(task.rubric.map(({ id, max }) => [
        id, criterion.extend({ score: scoreSchema(max, integerPoints ? 1 : task.description.scoreStep) }),
      ]))).strict(),
      requirements: z.object(Object.fromEntries(task.description.requirements.map(({ id }) => [id, requirement]))).strict(),
      annotations: feedbackBody.shape.annotations.max(task.description.genre === "letter" ? 4 : 6),
    }),
  ]))).strict() }).strict();
}

function resolveEvidence(paragraphs: ReturnType<typeof writingParagraphs>, quote: z.infer<typeof evidence>) {
  const paragraph = paragraphs[quote.paragraphId - 1];
  const position = paragraph && locateWritingExcerpt(paragraph.text, quote.excerpt);
  if (!position) return null;
  return {
    ...quote,
    span: position.start !== null
      ? { start: paragraph.start + position.start, end: paragraph.start + position.end }
      : null,
  };
}

export function projectWritingFeedback(value: unknown, task: WritingTask, rubricVersion: string, saved: WritingGrade["criteria"]) {
  const parsed = storedFeedback.safeParse(value);
  if (!parsed.success) return null;
  const { data, wordCount } = parsed.data;
  if (data.optionId !== (task.optionId ?? "") || wordCount !== countWords(task.text) || parsed.data.rubricVersion !== rubricVersion) return null;
  if (Object.keys(data.criteria).length !== task.rubric.length ||
      Object.keys(data.requirements).length !== task.description.requirements.length ||
      data.annotations.length > (task.description.genre === "letter" ? 4 : 6)) return null;

  const criteria = task.rubric.map(({ id }) => {
    const item = data.criteria[id];
    return item && saved.find(row => row.id === id)?.score === item.score ? { id, comment: item.comment } : null;
  });
  const requirements = task.description.requirements.map(({ id, label, required }) => {
    const item = data.requirements[id];
    return item ? { id, label, required, ...item } : null;
  });
  const paragraphs = writingParagraphs(task.text);
  const strengths = data.strengths.map(({ comment, evidence }) => {
    const verified = resolveEvidence(paragraphs, evidence);
    return verified ? { comment, evidence: verified } : null;
  });
  const annotations = data.annotations.map(({ evidence, criterionId, requirementId, paragraphId, ...note }) => {
    if (!task.rubric.some(item => item.id === criterionId) ||
        (requirementId && !requirements.some(item => item?.id === requirementId && item.status !== "met"))) return null;
    const verified = evidence ? resolveEvidence(paragraphs, evidence) : null;
    if (evidence ? !verified : !requirementId) return null;
    if (paragraphId && (!paragraphs[paragraphId - 1] || (evidence && paragraphId !== evidence.paragraphId))) return null;
    return { ...note, criterionId, requirementId: requirementId ?? null, paragraphId: verified?.paragraphId ?? paragraphId ?? null, evidence: verified };
  });
  if (!criteria.every(item => item !== null) || !requirements.every(item => item !== null) ||
      !strengths.every(item => item !== null) || !annotations.every(item => item !== null)) return null;
  return { summary: data.summary, wordCount, strengths, annotations, criteria, requirements, revisionPlan: data.revisionPlan };
}

export function decodeContestWriting(value: unknown, tasks: WritingTask[], paperVersion: string, integerPoints: boolean, model: string): WritingGrade[] | null {
  const parsed = contestWritingSchema(tasks, integerPoints).safeParse(value);
  if (!parsed.success) return null;
  const grades: WritingGrade[] = [];
  for (const task of tasks) {
    const data = parsed.data.criteria[task.id];
    if (!data) return null;
    const criteria = task.rubric.map(({ id, label, max }) => ({ id, label, max, score: data.criteria[id].score }));
    const feedback: StoredWritingFeedback = {
      schemaVersion: 2, model, rubricVersion: paperVersion, promptVersion: "contest-writing-v2",
      wordCount: countWords(task.text), data,
    };
    if (!projectWritingFeedback(feedback, task, paperVersion, criteria)) return null;
    grades.push({ id: task.id, criteria, feedback });
  }
  return grades;
}

export function projectWritingCriteria(grade: WritingGrade) {
  return grade.criteria.map(({ id, label, max, score }) => ({ id, label, max, score }));
}
