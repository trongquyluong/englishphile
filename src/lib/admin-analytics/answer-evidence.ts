export const ERROR_ANSWER_FIELDS = ["part", "correction"];
export const WRITING_ANSWER_FIELDS = ["thesis", "mainIdea1", "mainIdea2", "vocabulary", "essay"];

export function hasDiagnosticAnswer(type: string, answer: unknown): boolean {
  if (typeof answer === "string") return answer.trim().length > 0;
  if (!answer || typeof answer !== "object" || Array.isArray(answer)) return false;
  const fields = type === "WRITING_PROMPT" ? WRITING_ANSWER_FIELDS : type === "ERROR_IDENTIFICATION" ? ERROR_ANSWER_FIELDS : [];
  return fields.some(field => {
    const value = (answer as Record<string, unknown>)[field];
    return typeof value === "string" && value.trim().length > 0;
  });
}
