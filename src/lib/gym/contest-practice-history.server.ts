import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordSubmissionActivity } from "@/lib/streak/service";
import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import { gradeContestPractice } from "./contest-practice-grading.server";
import type { ProjectedPractice } from "./contest-projection";

const tokenPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const attemptSelect = { id: true, answers: true, paper: true, result: true, submittedAt: true } satisfies Prisma.TimedMockAttemptSelect;

function readPracticeRef(value: Prisma.JsonValue) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { practiceId, revision } = value;
  if (typeof practiceId === "string" && typeof revision === "string") return { practiceId, revision };
}

function readScore(value: Prisma.JsonValue) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { score, max } = value;
  if (typeof score === "number" && typeof max === "number") return { score, max };
}

export async function saveContestPractice(userId: string | undefined, entry: ProjectedPractice, revision: string, token: unknown, input: unknown) {
  const result = gradeContestPractice(entry, revision, input);
  if (!result.grade) return { error: result.error };
  if (!userId) return { grade: result.grade };
  if (typeof token !== "string" || !tokenPattern.test(token)) return { error: "Hãy tải lại trang rồi nộp bài." };

  const id = gymMockAttemptPrefix + token;
  const { score, max } = result.grade;
  // Use the existing paper FK with a reference in place of a second paper snapshot.
  // Primary-key conflict handling makes retries safe even across app instances.
  const count = await prisma.$executeRaw`
    INSERT INTO "TimedMockAttempt" ("id", "contestId", "userId", "startedAt", "deadline", "submittedAt", "paper", "answers", "result")
    SELECT ${id}, c.id, ${userId}, now() AT TIME ZONE 'UTC', (now() AT TIME ZONE 'UTC') + interval '1 second', now() AT TIME ZONE 'UTC',
      ${JSON.stringify({ practiceId: entry.id, revision })}::jsonb, ${JSON.stringify(result.answers)}::jsonb,
      ${JSON.stringify({ score, max })}::jsonb
    FROM "Contest" c JOIN "TimedMockPaper" p ON p."contestId" = c.id
    WHERE c.id = ${entry.contestId} AND c."contestType" = 'PAST_EXAM' AND c.status = 'ENDED' AND c.visibility = 'PUBLIC'
      AND c."startsAt" IS NULL AND c."endsAt" IS NULL
    ON CONFLICT ("id") DO NOTHING
  `;
  const saved = await prisma.timedMockAttempt.findFirst({
    where: { id, userId, contestId: entry.contestId, submittedAt: { not: null } }, select: attemptSelect,
  });
  const ref = saved && readPracticeRef(saved.paper);
  if (!saved || ref?.practiceId !== entry.id || ref.revision !== revision) return { error: "Chưa thể lưu lượt nộp. Hãy tải lại trang rồi thử lại." };
  await recordSubmissionActivity(userId, "gym", saved.submittedAt);
  if (count === 1) return { grade: result.grade, saved: true };
  const replay = gradeContestPractice(entry, revision, saved.answers);
  return { grade: replay.grade, error: replay.error, saved: Boolean(replay.grade) };
}

export async function getContestPracticeHistory(userId: string, entry: ProjectedPractice, token?: string, page = 1) {
  const where = {
    userId, contestId: entry.contestId, submittedAt: { not: null },
    id: { startsWith: gymMockAttemptPrefix },
    paper: { path: ["practiceId"], equals: entry.id },
  } satisfies Prisma.TimedMockAttemptWhereInput;
  const size = 10;
  const [attempts, reviewed] = await Promise.all([
    prisma.timedMockAttempt.findMany({
      where, orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * size, take: size + 1, select: { id: true, result: true, submittedAt: true },
    }),
    token && tokenPattern.test(token) ? prisma.timedMockAttempt.findFirst({
      where: { ...where, id: gymMockAttemptPrefix + token }, select: attemptSelect,
    }) : null,
  ]);
  const ref = reviewed && readPracticeRef(reviewed.paper);
  const review = ref && reviewed ? {
    grade: gradeContestPractice(entry, ref.revision, reviewed.answers).grade,
    summary: readScore(reviewed.result),
  } : undefined;
  return {
    page, hasNext: attempts.length > size, review,
    attempts: attempts.slice(0, size).map(({ id, result, submittedAt }) => ({
      token: id.slice(gymMockAttemptPrefix.length), score: readScore(result), date: submittedAt?.toISOString(),
    })),
  };
}

export type ContestPracticeHistory = Awaited<ReturnType<typeof getContestPracticeHistory>>;
