import { z } from "zod";
import type { WritingGradeResult } from "@/lib/writing-grader-shared";

const boundedText = z.string().max(4_000);
const boundedList = z.array(boundedText).max(10);

function criterionSchema(maxScore: 9 | 3) {
  return z.object({
    score: z.number().min(0).max(maxScore),
    maxScore: z.literal(maxScore),
    comment: boundedText,
  });
}

const writingAnnotation = z.object({
  kind: z.enum(["error", "improve", "praise"]),
  excerpt: z.string().min(1).max(1_000),
  start: z.number().int().min(0).max(30_000),
  end: z.number().int().min(1).max(30_000),
  reason: boundedText,
  revision: boundedText.nullable(),
}).refine(note => note.end - note.start === note.excerpt.length);

const writingGradeResultSchema = z.object({
  annotations: z.array(writingAnnotation).max(15).optional().catch(undefined),
  totalScore: z.number().min(0).max(30),
  maxScore: z.literal(30),
  criteria: z.object({
    content: criterionSchema(9),
    organization: criterionSchema(9),
    language: criterionSchema(9),
    mechanics: criterionSchema(3),
  }),
  overallComment: boundedText,
  strengths: boundedList,
  priorityIssues: boundedList,
  detailedFeedback: z
    .array(
      z.object({
        quote: boundedText,
        issue: boundedText,
        explanation: boundedText,
        suggestedRevision: boundedText,
      }),
    )
    .max(10),
  suggestedRewrite: z
    .object({
      thesis: boundedText.optional(),
      paragraph: boundedText.optional(),
    })
    .optional(),
  nextPracticeTasks: boundedList,
  warnings: boundedList,
});

/**
 * Positive mapper for learner-facing Writing feedback loaded from JSON storage.
 * Unknown keys are discarded and malformed or oversized historical rows fail
 * closed instead of crossing the Server Component boundary.
 */
export function toLearnerWritingGradeResult(value: unknown): WritingGradeResult | null {
  const parsed = writingGradeResultSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const writingFeedbackSchema = z.object({
  totalScore: z.null().optional(),
  maxScore: z.null().optional(),
  overallComment: z.string().trim().min(1).max(4_000),
});

export function toLearnerWritingFeedback(value: unknown): string | null {
  const parsed = writingFeedbackSchema.safeParse(value);
  return parsed.success ? parsed.data.overallComment : null;
}
