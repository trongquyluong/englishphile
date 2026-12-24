import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma, type TimedMockAttempt } from "@prisma/client";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { schoolLevel } from "@/lib/gym/contest-projection";
import { mockPaperSchema, type MockAnswer, type MockAnswers, type MockCategory, type MockQuestion } from "@/lib/timed-mock/paper";
import { allocateMockPoints } from "@/lib/timed-mock/scoring";

export type MistakeQuestion = Extract<MockQuestion, { type: "choice" | "text" }>;
export type MistakeSource = {
  paperSlug: string;
  sectionId: string;
  questionId: string;
  category: MockCategory;
  questionType: MistakeQuestion["type"];
  level: string;
  sourceKind: "CONTEST" | "GYM";
  lastUserAnswer: string | null;
};

export function isMistakeQuestion(question: MockQuestion | undefined): question is MistakeQuestion {
  return Boolean(question && (question.type === "choice" || question.type === "text") && !question.unscored);
}

export function mistakeAnswer(answer: MockAnswer | undefined) {
  return typeof answer === "string" && answer.trim() ? answer : null;
}

export async function captureMistakes(userId: string, submittedAt: Date, mistakes: MistakeSource[]) {
  if (!mistakes.length) return;
  const now = new Date().toISOString();
  const attemptTime = submittedAt.toISOString();
  // Match drills' stable lock order, and retain scheduling from a newer attempt
  // if a post-response job from an older submission arrives late.
  const rows = [...mistakes].sort((a, b) => a.questionId.localeCompare(b.questionId)).map(row =>
    Prisma.sql`(${randomUUID()}, ${userId}, ${row.paperSlug}, ${row.sectionId}, ${row.questionId}, ${row.category},
      ${row.questionType}, ${row.level}, ${row.sourceKind}, ${row.lastUserAnswer},
      ${attemptTime}::timestamp, ${attemptTime}::timestamp, ${now}::timestamp, ${now}::timestamp)`);
  await prisma.$executeRaw`
    INSERT INTO "MistakeEntry" ("id", "userId", "paperSlug", "sectionId", "questionId", "category",
      "questionType", "level", "sourceKind", "lastUserAnswer", "lastAttemptAt", "nextReviewAt", "createdAt", "updatedAt")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("userId", "paperSlug", "questionId") DO UPDATE SET
      "wrongCount" = "MistakeEntry"."wrongCount" + 1,
      "correctStreak" = CASE WHEN "MistakeEntry"."lastAttemptAt" <= EXCLUDED."lastAttemptAt" THEN 0 ELSE "MistakeEntry"."correctStreak" END,
      "status" = CASE WHEN "MistakeEntry"."lastAttemptAt" <= EXCLUDED."lastAttemptAt" THEN 'ACTIVE' ELSE "MistakeEntry"."status" END,
      "nextReviewAt" = CASE WHEN "MistakeEntry"."lastAttemptAt" <= EXCLUDED."lastAttemptAt" THEN EXCLUDED."nextReviewAt" ELSE "MistakeEntry"."nextReviewAt" END,
      "lastUserAnswer" = CASE WHEN "MistakeEntry"."lastAttemptAt" <= EXCLUDED."lastAttemptAt" THEN EXCLUDED."lastUserAnswer" ELSE "MistakeEntry"."lastUserAnswer" END,
      "lastAttemptAt" = GREATEST("MistakeEntry"."lastAttemptAt", EXCLUDED."lastAttemptAt"),
      "sectionId" = EXCLUDED."sectionId",
      "category" = EXCLUDED."category",
      "questionType" = EXCLUDED."questionType",
      "level" = EXCLUDED."level",
      "sourceKind" = EXCLUDED."sourceKind",
      "updatedAt" = GREATEST(EXCLUDED."updatedAt", "MistakeEntry"."updatedAt" + interval '1 millisecond')
  `;
}

/** Only dispatch from the winning, committed submission. */
export async function scheduleMistakeCapture(operation: () => Promise<unknown>) {
  const run = async () => {
    try {
      await operation();
    } catch {
      console.error("[mistakes] Could not collect submission mistakes.");
    }
  };
  try {
    after(run);
  } catch {
    // Service callers such as integration tests have no Next.js request context.
    await run();
  }
}

export async function captureContestMistakes(attempt: TimedMockAttempt, paperSlug: string) {
  if (!attempt.submittedAt || !attempt.result) return;
  const snapshot = mockPaperSchema.safeParse(attempt.paper);
  if (!snapshot.success) return;
  const answers = attempt.answers as MockAnswers;
  const paper = snapshot.data;
  const score = allocateMockPoints(paper, answers, []);
  const level = schoolLevel({ slug: paperSlug }, paper) ?? "OTHER";
  const listening = isListeningLearnerEnabled();
  const mistakes = paper.sections.flatMap(section => section.category !== "LISTENING" || listening
    ? section.questions.flatMap(question => isMistakeQuestion(question) && score.get(question.id)?.points !== question.points
      ? [{
        paperSlug, sectionId: section.id, questionId: question.id, category: section.category, level,
        questionType: question.type, sourceKind: "CONTEST" as const, lastUserAnswer: mistakeAnswer(answers[question.id]),
      }] : []) : []);
  await captureMistakes(attempt.userId, attempt.submittedAt, mistakes);
}
