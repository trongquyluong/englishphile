import type { AnswerMap } from "@/lib/problem-types";

export function isTimedPractice(skillType: string, estimatedMinutes: number | null | undefined) {
  return (skillType === "READING" || skillType === "LISTENING") &&
    typeof estimatedMinutes === "number" && Number.isFinite(estimatedMinutes) && estimatedMinutes > 0;
}

export type PracticeAttemptState =
  | { kind: "ready" }
  | { kind: "active"; id: string; deadline: string; serverTime: string; revision: number; answers: AnswerMap }
  | { kind: "submitted"; id: string; submissionId: string }
  | { kind: "changed"; id: string };

export type PracticeAttemptOperation =
  | { operation: "read" }
  | { operation: "start"; version: string; previousId?: string }
  | { operation: "save" | "submit"; id: string; revision: number; answers: AnswerMap };
