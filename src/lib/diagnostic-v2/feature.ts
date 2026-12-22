export function diagnosticV2Cohort(env: NodeJS.ProcessEnv = process.env) {
  return (env.DIAGNOSTIC_V2_LEARNER_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean);
}

export function diagnosticV2Enabled(env: NodeJS.ProcessEnv = process.env) {
  if (env.DIAGNOSTIC_V2_PILOT_ENABLED !== "1") return false;
  if (env.VERCEL_ENV === "production") {
    return env.DIAGNOSTIC_V2_ROLLOUT === "cohort" && diagnosticV2Cohort(env).length > 0;
  }
  return env.NODE_ENV === "development" || env.VERCEL_ENV === "preview";
}

export function pilotLearnerAllowed(userId: string, env: NodeJS.ProcessEnv = process.env) {
  if (!diagnosticV2Enabled(env)) return false;
  if (!env.VERCEL_ENV && env.NODE_ENV === "development" && !env.DIAGNOSTIC_V2_LEARNER_IDS) return true;
  return diagnosticV2Cohort(env).includes(userId);
}

export type ReviewerSlot = "FIRST" | "SECOND" | "ADJUDICATOR";
export function reviewerSlot(userId: string, env: Partial<NodeJS.ProcessEnv> = process.env): ReviewerSlot | null {
  const ids = [env.DIAGNOSTIC_V2_FIRST_REVIEWER_ID, env.DIAGNOSTIC_V2_SECOND_REVIEWER_ID, env.DIAGNOSTIC_V2_ADJUDICATOR_ID];
  if (ids.some(id => !id) || new Set(ids).size !== 3) return null;
  const slots = ["FIRST", "SECOND", "ADJUDICATOR"] as const;
  return slots[ids.indexOf(userId)] ?? null;
}
