import { z } from "zod";

export const archiveSlug = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const archiveScoreScales = [1, 10, 100] as const;
export const archiveCategories = ["LISTENING", "LEXICO_GRAMMAR", "READING", "WRITING", "SPEAKING"] as const;
export const archiveOmissionSchema = z.object({
  category: z.enum(archiveCategories),
  title: z.string().trim().min(1).max(180),
  reason: z.string().trim().min(1).max(500),
  questions: z.number().int().min(1).max(800),
  points: z.number().int().min(0).max(100_000),
}).strict();

const practiceScoringSchema = z.object({
  questions: z.number().int().min(1).max(800),
  points: z.number().int().min(1).max(100_000),
  basis: z.string().trim().min(1).max(500),
  scopeNote: z.string().trim().min(1).max(500),
}).strict();

export const archiveRegistrationSchema = z.object({
  version: z.literal(1),
  slug: z.string().regex(archiveSlug),
  level: z.enum(["THCS", "THPT"]),
  kind: z.enum(["CHUYEN", "HSG", "HSGQG"]),
  durationMinutes: z.number().int().min(1).max(360),
  scoreScale: z.literal(archiveScoreScales),
  originalPoints: z.number().int().min(1).max(100_000).optional(),
  originalQuestions: z.number().int().min(1).max(800).optional(),
  practiceScoring: practiceScoringSchema.optional(),
  omitted: z.array(archiveOmissionSchema).max(20).default([]),
}).strict().refine(value => value.kind === "HSG" || value.level === (value.kind === "CHUYEN" ? "THCS" : "THPT"),
  { path: ["level"], message: "Cấp học không phù hợp với loại đề." })
  .refine(value => value.practiceScoring
    ? value.originalPoints === undefined && value.originalQuestions === undefined && value.omitted.length === 0
    : value.originalPoints !== undefined && value.originalQuestions !== undefined,
  { path: ["practiceScoring"], message: "Khai báo điểm luyện và phạm vi nguồn, hoặc khai báo đầy đủ điểm và số câu đề gốc." });

export type ArchiveRegistration = z.infer<typeof archiveRegistrationSchema>;
