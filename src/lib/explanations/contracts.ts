import { z } from "zod";

const questionId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
export const gymSubmissionId = z.uuidv4();

const reviewAccess = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("contest"), slug: questionId, attemptId: z.string().regex(/^[a-zA-Z0-9-]{1,80}$/) }),
  z.strictObject({ kind: z.literal("gym"), practiceId: z.string().regex(/^[a-f0-9]{32}$/), attemptId: gymSubmissionId }),
  z.strictObject({ kind: z.literal("guest"), guestReviewToken: z.string().min(1).max(512) }),
]);

export const explanationRequest = z.strictObject({ access: reviewAccess, questionId });
export type ExplanationAccess = z.infer<typeof reviewAccess>;
export type ExplanationRequest = z.infer<typeof explanationRequest>;

const shortText = (max: number) => z.string().min(1).max(max);
export const distractorReason = shortText(220);

export const explanationSchema = z.strictObject({
  summary: shortText(650),
  distractors: z.array(z.strictObject({ choiceId: questionId, reason: distractorReason })).max(20),
  takeaway: shortText(350),
  evidenceQuote: shortText(240).nullable(),
});

export type QuestionExplanation = z.infer<typeof explanationSchema>;
