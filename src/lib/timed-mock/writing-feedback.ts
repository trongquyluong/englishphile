import { z } from "zod";
import { countWords } from "@/lib/writing-grader-shared";
import { locateWritingExcerpt, truncateAtWordBoundary, writingParagraphs } from "@/lib/writing-task";
import type { WritingGrade, WritingTask } from "./scoring";
import { errorCategory, errorSeverity, scoreWritingBands, writingBands, writingCriterionGroup } from "./writing-scoring";

const text = (max: number) => z.string().min(1).max(max).refine(value => Boolean(value.trim()));
const limits = { summary: 320, criterion: 260, requirement: 180, reason: 260, revision: 220, strength: 260, excerpt: 160, plan: 180 };
const paragraphIdSchema = z.number().int().positive();
const evidence = z.strictObject({ paragraphId: paragraphIdSchema, excerpt: text(limits.excerpt) });
const feedbackKinds = ["error", "improve", "praise", "improvement"] as const;
const englishSentences = new Intl.Segmenter("en", { granularity: "sentence" });
const requirementStates = ["met", "partial", "missing"] as const;
const maxAnnotations = 8;
const maxStrengths = 2;
const maxRevisionSteps = 3;
const maxErrors = 10;
const maxImprovements = 3;
const practiceAnnotationLimit = maxErrors + maxImprovements + maxStrengths;
type WritingScope = "contest" | "practice";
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
  annotations: z.array(annotation).max(practiceAnnotationLimit),
  optionId: z.string().max(64),
  criteria: z.record(z.string(), criterion),
  requirements: z.record(z.string(), requirement),
});

const storedFeedback = z.object({
  schemaVersion: z.literal(2),
  model: z.string().min(1).max(120),
  rubricVersion: text(64),
  promptVersion: z.enum(["contest-writing-v2", "contest-writing-bands-v2", "practice-writing-bands-v2"]),
  wordCount: z.number().int().nonnegative(),
  data: bodySchema,
});

export type StoredWritingFeedback = z.infer<typeof storedFeedback>;
export type WritingFeedback = NonNullable<ReturnType<typeof projectWritingFeedback>>;

type Evidence = z.infer<typeof evidence>;
type FeedbackBody = StoredWritingFeedback["data"];
const storedFeedbackEnvelope = storedFeedback.extend({ data: z.unknown() });

export function contestTaskKey(task: Pick<WritingTask, "id" | "optionId">) {
  return task.optionId ? `${task.id}:${task.optionId}` : task.id;
}

const quoteFields = { quote: text(limits.excerpt), reason: text(limits.reason) };
const improvement = z.strictObject({ ...quoteFields, fix: text(limits.revision) });
const providerError = improvement.extend({ category: errorCategory, severity: errorSeverity });
const providerStrength = z.strictObject(quoteFields);
const proofreadResponse = z.strictObject({ errors: z.array(providerError).max(maxErrors), improvements: z.array(improvement).max(maxImprovements) });
const assessmentResponse = z.strictObject({
  strengths: z.array(providerStrength).max(maxStrengths),
  bands: writingBands,
  comments: z.strictObject({ summary: text(limits.summary), task: text(limits.criterion), coherence: text(limits.criterion),
    vocabulary: text(limits.criterion), grammar: text(limits.criterion) }),
  revisionPlan: feedbackBody.shape.revisionPlan.min(1),
});

export function contestWritingSchema(tasks: WritingTask[], pass: "proofread" | "assessment") {
  const response = pass === "proofread" ? proofreadResponse : assessmentResponse;
  return z.strictObject({ tasks: z.strictObject(Object.fromEntries(tasks.map(task => [contestTaskKey(task), response]))) });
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
  return typeof value === "string" ? truncateAtWordBoundary(value, max) || null : null;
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
  requirements: FeedbackBody["requirements"], scope: WritingScope,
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
    if (!quote && (note.evidence != null || !requirementId)) return [];
    const suppliedParagraph = paragraphIdSchema.safeParse(note.paragraphId);
    const paragraphId = quote?.paragraphId ?? (suppliedParagraph.success && paragraphs[suppliedParagraph.data - 1] ? suppliedParagraph.data : null);
    const parsed = annotation.safeParse({
      criterionId: note.criterionId, kind: note.kind === "improvement" ? "improve" : note.kind,
      requirementId, evidence: quote, paragraphId, reason: clipText(note.reason, limits.reason),
      revision: note.kind === "praise" ? null : clipText(note.revision, limits.revision),
    });
    if (!parsed.success) return [];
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
  const annotations = [...fixes, ...praise].slice(0, scope === "practice" ? practiceAnnotationLimit : annotationLimit(task));
  const strengths = list(raw.strengths).flatMap(entry => {
    const item = record(entry);
    const parsed = strength.safeParse({ comment: clipText(item?.comment, limits.strength), evidence: normalizeEvidence(item?.evidence, paragraphs) });
    return parsed.success && !praisesErroneousSentence(paragraphs, errors, parsed.data.evidence) ? [parsed.data] : [];
  }).slice(0, maxStrengths - annotations.filter(note => note.kind === "praise").length);
  return { annotations, strengths };
}

function normalizeFeedbackBody(
  value: unknown, task: WritingTask, paragraphs: ReturnType<typeof writingParagraphs>, scope: WritingScope,
): FeedbackBody | null {
  const raw = record(value);
  const rawCriteria = record(raw?.criteria);
  if (!raw || !rawCriteria) return null;
  const criteria = task.rubric.flatMap(({ id }) => {
    const item = Object.hasOwn(rawCriteria, id) ? record(rawCriteria[id]) : null;
    if (typeof item?.score !== "number" || !Number.isFinite(item.score)) return [];
    return [[id, { score: item.score,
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
  const { annotations, strengths } = normalizeNotes(raw, task, paragraphs, requirements, scope);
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
  const scope = parsed.data.promptVersion === "practice-writing-bands-v2" ? "practice" : "contest";
  const data = normalizeFeedbackBody(parsed.data.data, task, paragraphs, scope);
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

type ValidationDiagnostic = (reason: "missing-tasks" | "missing-task" | "invalid-bands" | "invalid-proofread-lists") => void;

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

function locateUniqueQuote(quote: string, paragraphs: ReturnType<typeof writingParagraphs>) {
  let found: { span: string; evidence: Evidence } | null = null;
  for (const paragraph of paragraphs) {
    const match = locateWritingExcerpt(paragraph.text, quote);
    if (!match) continue;
    if (found || match.start === null) return null;
    const original = paragraph.text.slice(match.start, match.end);
    found = {
      span: `${paragraph.id}:${match.start}:${match.end}`,
      evidence: { paragraphId: paragraph.id, excerpt: original.length <= limits.excerpt ? original : quote },
    };
  }
  return found;
}

type LocatedNote<T> = T & { span: string; evidence: Evidence };
export type ContestProofreading = {
  rawErrorCount: number;
  errors: Array<LocatedNote<z.infer<typeof providerError>>>;
  improvements: Array<LocatedNote<z.infer<typeof improvement>>>;
};

function bindNotes<T extends { quote: string }>(
  items: T[], limit: number, paragraphs: ReturnType<typeof writingParagraphs>, usedSpans: Set<string>,
  accept: (quote: Evidence) => boolean = () => true,
): Array<LocatedNote<T>> {
  const result: Array<LocatedNote<T>> = [];
  for (const item of items) {
    const located = locateUniqueQuote(item.quote, paragraphs);
    if (!located || usedSpans.has(located.span) || !accept(located.evidence)) continue;
    usedSpans.add(located.span);
    result.push({ ...item, ...located });
    if (result.length === limit) break;
  }
  return result;
}

const quoteAndReason = (item: Record<string, unknown> | null) => ({
  quote: clipText(item?.quote, limits.excerpt), reason: clipText(item?.reason, limits.reason),
});

function readProofreading(raw: { errors: unknown[]; improvements: unknown[] }, paragraphs: ReturnType<typeof writingParagraphs>): ContestProofreading {
  const usedSpans = new Set<string>();
  const errors = list(raw.errors).flatMap(entry => {
    const item = record(entry);
    const parsed = providerError.safeParse({ ...quoteAndReason(item), fix: clipText(item?.fix, limits.revision),
      category: item?.category, severity: item?.severity });
    return parsed.success ? [parsed.data] : [];
  }).sort((a, b) => Number(b.severity === "major") - Number(a.severity === "major"));
  const verifiedErrors = bindNotes(errors, maxErrors, paragraphs, usedSpans);
  const improvements = list(raw.improvements).flatMap(entry => {
    const item = record(entry);
    const parsed = improvement.safeParse({ ...quoteAndReason(item), fix: clipText(item?.fix, limits.revision) });
    return parsed.success ? [parsed.data] : [];
  });
  return { rawErrorCount: raw.errors.length, errors: verifiedErrors, improvements: bindNotes(improvements, maxImprovements, paragraphs, usedSpans) };
}

export function decodeContestProofreading(value: unknown, tasks: WritingTask[], diagnostic?: ValidationDiagnostic) {
  const raw = record(record(value)?.tasks);
  if (!raw) {
    diagnostic?.("missing-tasks");
    return null;
  }
  const proofread = new Map<string, ContestProofreading>();
  for (const task of tasks) {
    const key = contestTaskKey(task);
    const body = Object.hasOwn(raw, key) ? record(raw[key]) : null;
    if (!body) {
      diagnostic?.("missing-task");
      return null;
    }
    if (!Array.isArray(body.errors) || !Array.isArray(body.improvements)) {
      diagnostic?.("invalid-proofread-lists");
      return null;
    }
    proofread.set(key, readProofreading({ errors: body.errors, improvements: body.improvements }, writingParagraphs(task.text)));
  }
  return proofread;
}

export function decodeContestWriting(
  value: unknown, tasks: WritingTask[], paperVersion: string, integerPoints: boolean, model: string,
  proofread: ReadonlyMap<string, ContestProofreading>, diagnostic?: ValidationDiagnostic, scope: WritingScope = "contest",
) {
  const raw = record(record(value)?.tasks);
  if (!raw) {
    diagnostic?.("missing-tasks");
    return null;
  }
  const grades: WritingGrade[] = [];
  const selectedBands: Array<z.infer<typeof writingBands>> = [];
  for (const task of tasks) {
    const key = contestTaskKey(task);
    const body = Object.hasOwn(raw, key) ? record(raw[key]) : null;
    const observations = proofread.get(key);
    if (!body || !observations) {
      diagnostic?.("missing-task");
      return null;
    }
    const bands = writingBands.safeParse(body.bands);
    if (!bands.success) {
      diagnostic?.("invalid-bands");
      return null;
    }
    const paragraphs = writingParagraphs(task.text);
    const wordCount = countWords(task.text);
    const comments = record(body.comments);
    const restrictGrammar = observations.errors.length >= 4 && ["few_errors", "clean_varied"].includes(bands.data.grammar);
    const assessedBands = { ...bands.data, grammar: restrictGrammar ? "noticeable_errors" as const : bands.data.grammar };
    selectedBands.push(assessedBands);
    const criteria = scoreWritingBands(task, assessedBands, observations.errors, wordCount, integerPoints);
    const strengthItems = list(body.strengths).flatMap(entry => {
      const parsed = providerStrength.safeParse(quoteAndReason(record(entry)));
      return parsed.success ? [parsed.data] : [];
    });
    const usedSpans = new Set([...observations.errors, ...observations.improvements].map(note => note.span));
    const errorEvidence = observations.errors.map(error => error.evidence);
    const strengths = bindNotes(strengthItems, maxStrengths, paragraphs, usedSpans,
      quote => !praisesErroneousSentence(paragraphs, errorEvidence, quote));
    const rubricGroups = task.rubric.map(criterion => ({ id: criterion.id, group: writingCriterionGroup(criterion) }));
    const noteFor = (
      kind: "error" | "improve" | "praise", group: ReturnType<typeof writingCriterionGroup>,
      note: { evidence: Evidence; reason: string; fix?: string },
    ) => ({ kind, criterionId: (rubricGroups.find(criterion => criterion.group === group) ?? rubricGroups[0]).id,
      evidence: note.evidence, paragraphId: note.evidence.paragraphId, reason: note.reason, revision: note.fix ?? null, requirementId: null });
    const annotations = [
      ...observations.errors.map(note => noteFor("error", note.category === "spelling" || note.category === "word_choice" ? "vocabulary" : "grammar", note)),
      ...observations.improvements.map(note => noteFor("improve", "vocabulary", note)),
      ...strengths.map(note => noteFor("praise", "task", note)),
    ].slice(0, scope === "practice" ? practiceAnnotationLimit : annotationLimit(task));
    const feedback: StoredWritingFeedback = {
      schemaVersion: 2, model, rubricVersion: paperVersion, promptVersion: scope === "practice" ? "practice-writing-bands-v2" : "contest-writing-bands-v2", wordCount,
      data: {
        optionId: task.optionId ?? "", summary: clipText(comments?.summary, limits.summary) ?? "Xem điểm và nhận xét theo từng tiêu chí.",
        annotations, strengths: [], requirements: {},
        revisionPlan: list(body.revisionPlan).map(item => clipText(item, limits.plan)).filter(item => item !== null).slice(0, maxRevisionSteps),
        criteria: Object.fromEntries(criteria.map(({ id, score }, index) => {
          const group = rubricGroups[index].group;
          const comment = restrictGrammar && group === "grammar"
            ? `Đã đối chiếu ${observations.errors.length} lỗi trong bài. Xem cách sửa ở từng nhận xét.`
            : clipText(comments?.[group], limits.criterion) ?? "Chưa có nhận xét cho tiêu chí này.";
          return [id, { score, comment }];
        })),
      },
    };
    grades.push({ id: task.id, criteria, feedback });
  }
  return { grades, bands: selectedBands };
}

export function projectWritingCriteria(grade: WritingGrade) {
  return grade.criteria.map(({ id, label, max, score }) => ({ id, label, max, score }));
}
