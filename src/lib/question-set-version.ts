import { createHmac } from "node:crypto";

/** Opaque identity for the question revisions rendered to a learner. */
export function questionSetVersion(questions: readonly { id: string; updatedAt: Date }[], key: string): string {
  const revisions = questions.map(({ id, updatedAt }) => [id, updatedAt.toISOString()] as const);
  revisions.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  return createHmac("sha256", key).update("englishphile:question-revision:v1\0").update(JSON.stringify(revisions)).digest("hex");
}

/** The database rotates reviewRevision on every question change, including SQL edits. */
export function practiceQuestionSetVersion(
  questions: readonly { id: string; reviewRevision: string }[],
  key: string,
): string {
  const revisions = questions.map(({ id, reviewRevision }) => [id, reviewRevision] as const);
  revisions.sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  return createHmac("sha256", key).update("englishphile:practice-question-revision:v2\0").update(JSON.stringify(revisions)).digest("hex");
}
