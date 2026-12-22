import type { SkillType } from "@prisma/client";
import { gymBankForSkill } from "@/lib/gym/catalog";
import type { AnswerMap } from "@/lib/problem-types";

export function isTimedPractice(skillType: SkillType, estimatedMinutes: number | null | undefined) {
  return gymBankForSkill(skillType) !== "WRITING" &&
    typeof estimatedMinutes === "number" && Number.isFinite(estimatedMinutes) && estimatedMinutes > 0;
}

export type PracticeAttemptState =
  | { kind: "ready" }
  | { kind: "active"; id: string; deadline: string; serverTime: string; revision: number; answers: AnswerMap }
  | { kind: "submitted"; id: string; submissionId: string }
  | { kind: "changed"; id: string };

export type PracticeAttemptOperation =
  | { operation: "read" }
  | { operation: "start"; version: string; previousId?: string; answers?: AnswerMap }
  | { operation: "save" | "submit"; id: string; revision: number; answers: AnswerMap };
