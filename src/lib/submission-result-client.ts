import type { SubmissionResultPayload } from "@/lib/problem-types";

/** Reject malformed responses rather than rendering an apparent successful submission. */
export function parseSubmissionResult(value: unknown, questionIds: string[]): SubmissionResultPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid submission result");
  const result = value as Record<string, unknown>;
  if (
    typeof result.status !== "string" || !["ACCEPTED", "WRONG_ANSWER", "PARTIAL", "NEEDS_REVIEW"].includes(result.status) ||
    typeof result.score !== "number" || !Number.isFinite(result.score) ||
    typeof result.total !== "number" || !Number.isFinite(result.total) ||
    result.score < 0 || result.total < 0 || result.score > result.total ||
    (result.submissionId !== undefined && typeof result.submissionId !== "string") ||
    !Array.isArray(result.answers) || result.answers.length !== questionIds.length
  ) throw new Error("Invalid submission result");

  const expected = new Set(questionIds);
  if (expected.size !== questionIds.length || result.total > questionIds.length) throw new Error("Invalid submission result");
  for (const answer of result.answers) {
    if (!answer || typeof answer !== "object" || Array.isArray(answer) ||
      typeof answer.questionId !== "string" || !expected.delete(answer.questionId) ||
      (answer.isCorrect !== null && typeof answer.isCorrect !== "boolean") || typeof answer.feedback !== "string") {
      throw new Error("Invalid submission result");
    }
  }
  if (expected.size) throw new Error("Invalid submission result");
  const transcripts = result.listeningTranscripts ?? [];
  if (!Array.isArray(transcripts) || transcripts.some((item) => !item || typeof item !== "object" || Array.isArray(item) ||
    (item.partLabel !== null && typeof item.partLabel !== "string") ||
    typeof item.languageTag !== "string" || typeof item.transcript !== "string")) throw new Error("Invalid submission result");
  return { ...result, listeningTranscripts: transcripts } as SubmissionResultPayload;
}
