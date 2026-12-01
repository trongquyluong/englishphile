import { createHash } from "node:crypto";

/** Deterministic identity for the set of questions rendered to a learner. */
export function questionSetVersion(questionIds: readonly string[]): string {
  return createHash("sha256").update(JSON.stringify([...questionIds].sort())).digest("hex");
}
