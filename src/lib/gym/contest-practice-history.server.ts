import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordSubmissionActivity } from "@/lib/streak/service";
import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import { gymSubmissionId, type ExplanationAccess } from "@/lib/explanations/contracts";
import { issueGuestReviewToken } from "@/lib/explanations/guest-review.server";
import { captureMistakes, isMistakeQuestion, mistakeAnswer, scheduleMistakeCapture } from "@/lib/mistakes/capture.server";
import { gradeContestPractice } from "./contest-practice-grading.server";
import { contestPracticeQuestionId, type ProjectedPractice } from "./contest-projection";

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

export function reviewSavedPractice(entry: ProjectedPractice, saved: { paper: Prisma.JsonValue; answers: Prisma.JsonValue; result: Prisma.JsonValue }) {
  const ref = readPracticeRef(saved.paper);
  const score = readScore(saved.result);
  if (ref?.practiceId !== entry.id || !score) return;
  const grade = gradeContestPractice(entry, ref.revision, saved.answers).grade;
  if (grade && grade.score === score.score && grade.max === score.max) return grade;
}

export async function getSavedContestPractice(userId: string, entry: ProjectedPractice, attemptId: string) {
  const saved = await prisma.timedMockAttempt.findFirst({
    where: { id: gymMockAttemptPrefix + attemptId, userId, contestId: entry.contestId, submittedAt: { not: null } },
    select: attemptSelect,
  });
  return saved ? reviewSavedPractice(entry, saved) : undefined;
}

export async function saveContestPractice(userId: string | undefined, entry: ProjectedPractice, revision: string, token: unknown, input: unknown) {
  const result = gradeContestPractice(entry, revision, input);
  if (!result.grade) return { error: result.error };
  if (!userId) return { grade: result.grade, explanationAccess: {
    kind: "guest", guestReviewToken: issueGuestReviewToken(entry.id, revision),
  } satisfies ExplanationAccess };
  if (!gymSubmissionId.safeParse(token).success || typeof token !== "string") return { error: "Hãy tải lại trang rồi nộp bài." };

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
  const submittedAt = saved.submittedAt;
  const newGrade = result.grade;
  if (count === 1 && submittedAt) {
    await scheduleMistakeCapture(() => {
      const section = entry.paper.sections[0];
      return captureMistakes(userId, submittedAt, section.questions.flatMap((question, index) => {
        const item = newGrade.items[contestPracticeQuestionId(index)];
        return isMistakeQuestion(question) && item?.accepted && item.status !== "correct" ? [{
          paperSlug: entry.paperSlug, sectionId: section.id, questionId: question.id, category: section.category,
          questionType: question.type, level: entry.level, sourceKind: "GYM", lastUserAnswer: mistakeAnswer(item.answer),
        }] : [];
      }));
    });
  }
  await recordSubmissionActivity(userId, "gym", saved.submittedAt);
  const grade = count === 1 ? result.grade : reviewSavedPractice(entry, saved);
  if (!grade) return { error: "Chưa thể mở lại lượt nộp này." };
  return { grade, saved: true, explanationAccess: { kind: "gym", practiceId: entry.id, attemptId: token } satisfies ExplanationAccess };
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
    token && gymSubmissionId.safeParse(token).success ? prisma.timedMockAttempt.findFirst({
      where: { ...where, id: gymMockAttemptPrefix + token }, select: attemptSelect,
    }) : null,
  ]);
  const ref = reviewed && readPracticeRef(reviewed.paper);
  const review = ref && reviewed ? {
    grade: reviewSavedPractice(entry, reviewed),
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
