import { createHash } from "node:crypto";

type Candidate = { id: string; skillType: string; estimatedMinutes: number | null };

export function rankDailyProblems<T extends Candidate>(
  candidates: readonly T[],
  challengeDate: string,
  recentProblemIds: readonly string[],
  yesterdaySkillType?: string | null,
): T[] {
  // Recent IDs are newest first. If every eligible problem appeared recently,
  // the least recently featured problem is preferred within the same tier.
  const recent = new Map<string, number>();
  recentProblemIds.forEach((id, index) => {
    if (!recent.has(id)) recent.set(id, index);
  });
  const ranked = candidates.map((candidate) => {
    const { id, skillType, estimatedMinutes } = candidate;
    const position = recent.get(id) ?? -1;
    const isShort = estimatedMinutes !== null && estimatedMinutes > 0 && estimatedMinutes <= 15;
    return {
      candidate, position,
      tier: 4 * Number(position >= 0) + 2 * Number(!isShort) + Number(skillType === yesterdaySkillType),
      hash: createHash("sha256").update(JSON.stringify([challengeDate, id])).digest("hex"),
    };
  });
  ranked.sort((a, b) => a.tier - b.tier || b.position - a.position ||
    (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : a.candidate.id.localeCompare(b.candidate.id)));
  return ranked.map(({ candidate }) => candidate);
}

export function pickDailyProblem<T extends Candidate>(
  candidates: readonly T[],
  challengeDate: string,
  recentProblemIds: readonly string[],
  yesterdaySkillType?: string | null,
): T | null {
  return rankDailyProblems(candidates, challengeDate, recentProblemIds, yesterdaySkillType)[0] ?? null;
}
