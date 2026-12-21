import { z } from "zod";
import { countWords } from "@/lib/writing-grader-shared";
import { locateWritingExcerpt, writingParagraphs } from "@/lib/writing-task";
import type { WritingGrade, WritingTask } from "./scoring";

const text = (max: number) => z.string().min(1).max(max).refine(value => Boolean(value.trim()));
const evidence = z.object({ paragraphId: z.number().int().positive(), excerpt: text(140) }).strict();
const feedbackKinds = ["error", "improve", "praise", "improvement"] as const;
const englishSentences = new Intl.Segmenter("en", { granularity: "sentence" });
const requirementStates = ["met", "partial", "missing"] as const;
const maxAnnotations = 8;
const annotationLimit = (task: WritingTask) => task.description.genre === "letter" ? 6 : maxAnnotations;

const feedbackBody = z.object({
  summary: text(240),
  strengths: z.array(z.object({ comment: text(80), evidence }).strict()).max(3),
  annotations: z.array(z.object({
    criterionId: text(64),
    kind: z.enum(feedbackKinds),
    evidence: evidence.nullish(),
    requirementId: text(40).nullish(),
    paragraphId: z.number().int().positive().nullish(),
    reason: text(220),
    revision: text(220).nullish(),
  }).strict()).max(maxAnnotations),
  revisionPlan: z.array(text(180)).min(1).max(3),
}).strict();

const criterion = z.object({ score: z.number(), comment: text(200) }).strict();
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

export function contestTaskKey(task: Pick<WritingTask, "id" | "optionId">) {
  return task.optionId ? `${task.id}:${task.optionId}` : task.id;
}

export function contestWritingSchema(tasks: WritingTask[], integerPoints: boolean) {
  return z.object({ criteria: z.object(Object.fromEntries(tasks.map(task => [
    contestTaskKey(task),
    z.strictObject({
      annotations: feedbackBody.shape.annotations.max(annotationLimit(task)),
      criteria: z.object(Object.fromEntries(task.rubric.map(({ id, max }) => [
        id, criterion.extend({ score: scoreSchema(max, integerPoints ? 1 : task.description.scoreStep) }),
      ]))).strict(),
      summary: feedbackBody.shape.summary,
      requirements: z.object(Object.fromEntries(task.description.requirements.map(({ id }) => [id, requirement]))).strict(),
      strengths: feedbackBody.shape.strengths,
      revisionPlan: feedbackBody.shape.revisionPlan,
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
      data.annotations.length > annotationLimit(task)) return null;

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
    return { ...note, kind: note.kind === "improvement" ? "improve" as const : note.kind,
      revision: note.revision ?? null, criterionId, requirementId: requirementId ?? null, paragraphId: verified?.paragraphId ?? paragraphId ?? null, evidence: verified };
  });
  if (!criteria.every(item => item !== null) || !requirements.every(item => item !== null) ||
      !strengths.every(item => item !== null) || !annotations.every(item => item !== null)) return null;
  return { summary: data.summary, wordCount, strengths, annotations, criteria, requirements, revisionPlan: data.revisionPlan };
}

const diagnosticFields = new Set([
  "criteria", "requirements", "status", "summary", "score", "comment", "strengths",
  "annotations", "criterionId", "kind", "evidence", "paragraphId", "excerpt",
  "reason", "requirementId", "revision", "revisionPlan",
]);

type ValidationDiagnostic = (stage: "schema" | "binding", issues?: string[]) => void;

function grammarCeilingPercent(wordCount: number, errorCount: number) {
  // These thresholds describe the density of a short response (about 150 words).
  if (wordCount < 100 || wordCount > 220 || errorCount < 3) return null;
  if (errorCount >= 7) return 48;
  if (errorCount >= 5) return 58;
  return 72;
}

function calibrateGrammarScore(
  criterion: WritingGrade["criteria"][number], ceilingPercent: number | null, step: number,
) {
  if (ceilingPercent === null || !/\b(?:grammar|grammatical|ngữ pháp)\b/iu.test(`${criterion.id} ${criterion.label}`.replace(/[_-]/g, " "))) {
    return criterion.score;
  }
  // Stay below the ceiling and respect the paper's score step (default 0.1).
  const units = Math.floor((criterion.max * ceilingPercent) / (100 * step) + 1e-9);
  return Math.min(criterion.score, Number((units * step).toFixed(2)));
}

function scoreRatio(criteria: WritingGrade["criteria"]) {
  return criteria.reduce((sum, item) => sum + item.score, 0) / criteria.reduce((sum, item) => sum + item.max, 0);
}

export function needsContestWritingRetry(grades: WritingGrade[]) {
  return grades.some(grade => scoreRatio(grade.criteria) < 0.85 &&
    !grade.feedback?.data.annotations.some(note => note.kind === "error" || note.kind === "improve" || note.kind === "improvement"));
}

function praisesErroneousSentence(
  paragraphs: ReturnType<typeof writingParagraphs>,
  errors: Array<z.infer<typeof evidence>>,
  quote: z.infer<typeof evidence>,
) {
  return errors.some(error => {
    if (error.paragraphId !== quote.paragraphId) return false;
    if (quote.excerpt.includes(error.excerpt) || error.excerpt.includes(quote.excerpt)) return true;
    return Array.from(englishSentences.segment(paragraphs[quote.paragraphId - 1].text))
      .some(({ segment }) => segment.includes(error.excerpt) && segment.includes(quote.excerpt));
  });
}

export function decodeContestWriting(
  value: unknown, tasks: WritingTask[], paperVersion: string, integerPoints: boolean, model: string,
  diagnostic?: ValidationDiagnostic,
): WritingGrade[] | null {
  const parsed = contestWritingSchema(tasks, integerPoints).safeParse(value);
  if (!parsed.success) {
    diagnostic?.("schema", parsed.error.issues.slice(0, 8).map(({ code, path }) =>
      [...path.filter(part => typeof part === "string" && diagnosticFields.has(part)), code].join(".")));
    return null;
  }
  const grades: WritingGrade[] = [];
  for (const task of tasks) {
    const data = parsed.data.criteria[contestTaskKey(task)];
    if (!data) return null;
    const paragraphs = writingParagraphs(task.text);
    const wordCount = countWords(task.text);
    // Keep criterion explanations and the requirement checklist independently
    // of optional examples. A fabricated excerpt never reaches storage or UI.
    const verified = (quote: z.infer<typeof evidence>) => resolveEvidence(paragraphs, quote) !== null;
    const seenErrors = new Set<string>();
    const annotations = data.annotations.flatMap(note => {
      if (!Object.hasOwn(data.criteria, note.criterionId)) return [];
      const evidence = note.evidence && verified(note.evidence) ? note.evidence : null;
      if (!evidence || (note.kind !== "praise" && !note.revision)) return [];
      if (note.kind === "error") {
        const key = JSON.stringify([evidence.paragraphId, evidence.excerpt.trim(), note.revision?.trim()]);
        if (seenErrors.has(key)) return [];
        seenErrors.add(key);
      }
      const requirementId = note.requirementId && Object.hasOwn(data.requirements, note.requirementId) &&
        data.requirements[note.requirementId].status !== "met" ? note.requirementId : null;
      return [{ ...note, kind: note.kind === "improvement" ? "improve" as const : note.kind, evidence,
        revision: note.kind === "praise" ? null : note.revision, requirementId, paragraphId: evidence.paragraphId }];
    });
    const errorCount = annotations.filter(note => note.kind === "error").length;
    const ceiling = grammarCeilingPercent(wordCount, errorCount);
    const step = integerPoints ? 1 : task.description.scoreStep ?? 0.1;
    const criteria = task.rubric.map(({ id, label, max }) => {
      const score = calibrateGrammarScore({ id, label, max, score: data.criteria[id].score }, ceiling, step);
      return { id, label, max, score };
    });
    const errors = data.annotations.flatMap(note =>
      note.kind === "error" && note.evidence && verified(note.evidence) ? [note.evidence] : []);
    const fixes = annotations.filter(note => note.kind !== "praise");
    const maxPraise = 2;
    const praise = annotations.filter(note => note.kind === "praise" &&
      !praisesErroneousSentence(paragraphs, errors, note.evidence)).slice(0, maxPraise);
    const strengths = data.strengths.filter(item => verified(item.evidence) &&
      !praisesErroneousSentence(paragraphs, errors, item.evidence)).slice(0, maxPraise - praise.length);
    const feedback: StoredWritingFeedback = {
      schemaVersion: 2, model, rubricVersion: paperVersion, promptVersion: "contest-writing-v2",
      wordCount,
      data: {
        summary: data.summary, strengths, annotations: [...fixes, ...praise], revisionPlan: data.revisionPlan,
        criteria: Object.fromEntries(criteria.map(({ id, score }) => [id, { ...data.criteria[id], score }])),
        requirements: data.requirements, optionId: task.optionId ?? "",
      },
    };
    if (!projectWritingFeedback(feedback, task, paperVersion, criteria)) {
      diagnostic?.("binding");
      return null;
    }
    grades.push({ id: task.id, criteria, feedback });
  }
  return grades;
}

export function projectWritingCriteria(grade: WritingGrade) {
  return grade.criteria.map(({ id, label, max, score }) => ({ id, label, max, score }));
}
