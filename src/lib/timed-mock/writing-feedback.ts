import { z } from "zod";
import { countWords } from "@/lib/writing-grader-shared";
import { locateWritingExcerpt, writingParagraphs } from "@/lib/writing-task";
import type { WritingGrade, WritingTask } from "./scoring";

const text = (max: number) => z.string().min(1).max(max).refine(value => Boolean(value.trim()));
const limits = { summary: 260, criterion: 220, requirement: 180, reason: 240, revision: 220, strength: 180, excerpt: 160, plan: 180 };
const paragraphIdSchema = z.number().int().positive();
const evidence = z.strictObject({ paragraphId: paragraphIdSchema, excerpt: text(limits.excerpt) });
const feedbackKinds = ["error", "improve", "praise", "improvement"] as const;
const englishSentences = new Intl.Segmenter("en", { granularity: "sentence" });
const requirementStates = ["met", "partial", "missing"] as const;
const maxAnnotations = 8;
const maxStrengths = 2;
const maxRevisionSteps = 3;
const annotationLimit = (task: WritingTask) => task.description.genre === "letter" ? 6 : maxAnnotations;
const strength = z.strictObject({ comment: text(limits.strength), evidence });
const annotation = z.strictObject({
  criterionId: text(64),
  kind: z.enum(feedbackKinds),
  evidence: evidence.nullish(),
  requirementId: text(40).nullish(),
  paragraphId: paragraphIdSchema.nullish(),
  reason: text(limits.reason),
  revision: text(limits.revision).nullish(),
});

const feedbackBody = z.object({
  summary: text(limits.summary),
  strengths: z.array(strength).max(maxStrengths),
  annotations: z.array(annotation).max(maxAnnotations),
  revisionPlan: z.array(text(limits.plan)).max(maxRevisionSteps),
}).strict();

const criterion = z.strictObject({ score: z.number(), comment: text(limits.criterion) });
const requirement = z.strictObject({ status: z.enum(requirementStates), comment: text(limits.requirement) });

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

type Evidence = z.infer<typeof evidence>;
type FeedbackBody = StoredWritingFeedback["data"];
const storedFeedbackEnvelope = storedFeedback.extend({ data: z.unknown() });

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

function resolveEvidence(paragraphs: ReturnType<typeof writingParagraphs>, quote: Evidence) {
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

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function clipText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed || null;
  const prefix = trimmed.slice(0, max);
  if (/\s/u.test(trimmed[max])) return prefix.trimEnd();
  const boundary = prefix.search(/\s+\S*$/u);
  return boundary > 0 ? prefix.slice(0, boundary) : prefix.replace(/[\uD800-\uDBFF]$/u, "");
}

function normalizeScore(score: number, max: number, step: number) {
  const bounded = Math.min(Math.max(score, 0), max);
  const maxUnits = Math.floor(max / step + 1e-9);
  return Number((Math.min(Math.round(bounded / step + 1e-9), maxUnits) * step).toFixed(2));
}

function normalizeEvidence(value: unknown, paragraphs: ReturnType<typeof writingParagraphs>): Evidence | null {
  const raw = record(value);
  const parsed = evidence.safeParse({ paragraphId: raw?.paragraphId, excerpt: clipText(raw?.excerpt, limits.excerpt) });
  if (!parsed.success) return null;
  const verified = resolveEvidence(paragraphs, parsed.data);
  if (!verified) return null;
  const paragraph = paragraphs[verified.paragraphId - 1];
  const original = verified.span && paragraph.text.slice(verified.span.start - paragraph.start, verified.span.end - paragraph.start);
  return { paragraphId: parsed.data.paragraphId, excerpt: original && original.length <= limits.excerpt ? original : parsed.data.excerpt };
}

const notePriority = { error: 0, improve: 1, improvement: 1, praise: 2 };

function normalizeNotes(
  raw: Record<string, unknown>, task: WritingTask, paragraphs: ReturnType<typeof writingParagraphs>,
  requirements: FeedbackBody["requirements"], fromProvider: boolean,
) {
  const criterionIds = new Set(task.rubric.map(({ id }) => id));
  const seenErrors = new Set<string>();
  const notes = list(raw.annotations).flatMap(entry => {
    const note = record(entry);
    if (!note || typeof note.criterionId !== "string" || !criterionIds.has(note.criterionId)) return [];
    const requirementId = note.requirementId ?? null;
    if (requirementId !== null && (typeof requirementId !== "string" || !Object.hasOwn(requirements, requirementId) ||
      requirements[requirementId].status === "met")) return [];
    const quote = normalizeEvidence(note.evidence, paragraphs);
    if (!quote && (fromProvider || note.evidence != null || !requirementId)) return [];
    const suppliedParagraph = paragraphIdSchema.safeParse(note.paragraphId);
    const paragraphId = quote?.paragraphId ?? (suppliedParagraph.success && paragraphs[suppliedParagraph.data - 1] ? suppliedParagraph.data : null);
    const parsed = annotation.safeParse({
      criterionId: note.criterionId, kind: note.kind === "improvement" ? "improve" : note.kind,
      requirementId, evidence: quote, paragraphId, reason: clipText(note.reason, limits.reason),
      revision: note.kind === "praise" ? null : clipText(note.revision, limits.revision),
    });
    if (!parsed.success || (fromProvider && parsed.data.kind !== "praise" && !parsed.data.revision)) return [];
    if (parsed.data.kind === "error" && quote) {
      const key = JSON.stringify([quote.paragraphId, quote.excerpt, parsed.data.revision]);
      if (seenErrors.has(key)) return [];
      seenErrors.add(key);
    }
    return [parsed.data];
  });
  const errors = notes.flatMap(note => note.kind === "error" && note.evidence ? [note.evidence] : []);
  const fixes = notes.filter(note => note.kind !== "praise").sort((a, b) => notePriority[a.kind] - notePriority[b.kind]);
  const praise = notes.filter(note => note.kind === "praise" && (!note.evidence || !praisesErroneousSentence(paragraphs, errors, note.evidence)))
    .slice(0, maxStrengths);
  const annotations = [...fixes, ...praise].slice(0, annotationLimit(task));
  const strengths = list(raw.strengths).flatMap(entry => {
    const item = record(entry);
    const parsed = strength.safeParse({ comment: clipText(item?.comment, limits.strength), evidence: normalizeEvidence(item?.evidence, paragraphs) });
    return parsed.success && !praisesErroneousSentence(paragraphs, errors, parsed.data.evidence) ? [parsed.data] : [];
  }).slice(0, maxStrengths - annotations.filter(note => note.kind === "praise").length);
  return { annotations, strengths };
}

function normalizeFeedbackBody(
  value: unknown, task: WritingTask, paragraphs: ReturnType<typeof writingParagraphs>, step?: number,
): FeedbackBody | null {
  const raw = record(value);
  const rawCriteria = record(raw?.criteria);
  if (!raw || !rawCriteria) return null;
  const criteria = task.rubric.flatMap(({ id, max }) => {
    const item = Object.hasOwn(rawCriteria, id) ? record(rawCriteria[id]) : null;
    if (typeof item?.score !== "number" || !Number.isFinite(item.score)) return [];
    return [[id, { score: step === undefined ? item.score : normalizeScore(item.score, max, step),
      comment: clipText(item.comment, limits.criterion) ?? "Chưa có nhận xét cho tiêu chí này." }]] as const;
  });
  if (criteria.length !== task.rubric.length) return null;

  const rawRequirements = record(raw.requirements);
  const requirements = Object.fromEntries(task.description.requirements.flatMap(({ id }) => {
    const item = rawRequirements && Object.hasOwn(rawRequirements, id) ? record(rawRequirements[id]) : null;
    const parsed = requirement.safeParse({ status: item?.status,
      comment: clipText(item?.comment, limits.requirement) ?? "Chưa có nhận xét cho yêu cầu này." });
    return parsed.success ? [[id, parsed.data]] : [];
  }));
  const { annotations, strengths } = normalizeNotes(raw, task, paragraphs, requirements, step !== undefined);
  const parsed = bodySchema.safeParse({
    summary: clipText(raw.summary, limits.summary) ?? "Xem điểm và nhận xét theo từng tiêu chí.",
    strengths, annotations,
    revisionPlan: list(raw.revisionPlan).map(item => clipText(item, limits.plan)).filter(item => item !== null).slice(0, maxRevisionSteps),
    criteria: Object.fromEntries(criteria), requirements, optionId: task.optionId ?? "",
  });
  return parsed.success ? parsed.data : null;
}

export function projectWritingFeedback(value: unknown, task: WritingTask, rubricVersion: string, saved: WritingGrade["criteria"]) {
  const parsed = storedFeedbackEnvelope.safeParse(value);
  if (!parsed.success) return null;
  const { wordCount } = parsed.data;
  if (record(parsed.data.data)?.optionId !== (task.optionId ?? "") || wordCount !== countWords(task.text) || parsed.data.rubricVersion !== rubricVersion) return null;
  const paragraphs = writingParagraphs(task.text);
  const data = normalizeFeedbackBody(parsed.data.data, task, paragraphs);
  if (!data || task.rubric.some(({ id }) => saved.find(row => row.id === id)?.score !== data.criteria[id].score)) return null;

  const criteria = task.rubric.map(({ id }) => ({ id, comment: data.criteria[id].comment }));
  const requirements = task.description.requirements.flatMap(({ id, label, required }) =>
    Object.hasOwn(data.requirements, id) ? [{ id, label, required, ...data.requirements[id] }] : []);
  const strengths = data.strengths.flatMap(({ comment, evidence }) => {
    const verified = resolveEvidence(paragraphs, evidence);
    return verified ? [{ comment, evidence: verified }] : [];
  });
  const annotations = data.annotations.map(({ evidence, kind, paragraphId, requirementId, revision, ...note }) => ({
    ...note, kind: kind === "improvement" ? "improve" as const : kind, paragraphId: paragraphId ?? null,
    requirementId: requirementId ?? null, revision: revision ?? null, evidence: evidence ? resolveEvidence(paragraphs, evidence) : null,
  }));
  return { summary: data.summary, wordCount, strengths, annotations, criteria, requirements, revisionPlan: data.revisionPlan };
}

type ValidationDiagnostic = (reason: "missing-criteria" | "missing-task" | "invalid-task-scores") => void;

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
  const raw = record(record(value)?.criteria);
  if (!raw) {
    diagnostic?.("missing-criteria");
    return null;
  }
  const grades: WritingGrade[] = [];
  for (const task of tasks) {
    const key = contestTaskKey(task);
    if (!Object.hasOwn(raw, key)) {
      diagnostic?.("missing-task");
      return null;
    }
    const paragraphs = writingParagraphs(task.text);
    const wordCount = countWords(task.text);
    const step = integerPoints ? 1 : task.description.scoreStep ?? 0.1;
    const data = normalizeFeedbackBody(raw[key], task, paragraphs, step);
    if (!data) {
      diagnostic?.("invalid-task-scores");
      return null;
    }
    const errorCount = data.annotations.filter(note => note.kind === "error").length;
    const ceiling = grammarCeilingPercent(wordCount, errorCount);
    const criteria = task.rubric.map(({ id, label, max }) => {
      const score = calibrateGrammarScore({ id, label, max, score: data.criteria[id].score }, ceiling, step);
      data.criteria[id].score = score;
      return { id, label, max, score };
    });
    const feedback: StoredWritingFeedback = {
      schemaVersion: 2, model, rubricVersion: paperVersion, promptVersion: "contest-writing-v2",
      wordCount, data,
    };
    grades.push({ id: task.id, criteria, feedback });
  }
  return grades;
}

export function projectWritingCriteria(grade: WritingGrade) {
  return grade.criteria.map(({ id, label, max, score }) => ({ id, label, max, score }));
}
