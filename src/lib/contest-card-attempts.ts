import "server-only";

import { Prisma, type Contest } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { contestDeadline } from "./contests";
import { summarizeContestScore, type ContestCardScore } from "./contest-card-score";
import { gymMockAttemptPrefix } from "./timed-mock/attempt-scope";
import { summarizeMockScore } from "./timed-mock/published-score";
import type { MockResult } from "./timed-mock/scoring";

type MockCardRow = {
  contestId: string;
  openId: string | null;
  expired: boolean | null;
  submittedId: string | null;
  edition: string | null;
  archiveScale: string | null;
  excludedListening: boolean | null;
  result: Pick<MockResult, "max" | "total" | "pending" | "sections"> | null;
};

type MockCardAttempt = { openId: string | null; expired: boolean; submittedId: string | null; score: ContestCardScore | null };

export async function getMockCardAttempts(contestIds: string[], userId: string, listeningEnabled: boolean): Promise<Map<string, MockCardAttempt>> {
  if (!contestIds.length) return new Map();
  const rows = await prisma.$queryRaw<MockCardRow[]>`
    SELECT contest."id" AS "contestId", open."id" AS "openId",
      open."deadline" <= date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AS "expired",
      submitted."id" AS "submittedId", submitted."edition", submitted."archiveScale", submitted."excludedListening", submitted."result"
    FROM "Contest" contest
    LEFT JOIN LATERAL (
      SELECT "id", "deadline" FROM "TimedMockAttempt"
      WHERE "contestId" = contest."id" AND "userId" = ${userId} AND "submittedAt" IS NULL
      ORDER BY "startedAt" DESC, "id" DESC LIMIT 1
    ) open ON true
    LEFT JOIN LATERAL (
      SELECT "id", "paper"->>'edition' AS "edition", "paper"#>>'{registration,scoreScale}' AS "archiveScale", "paper"->'excludedListening' = 'true'::jsonb AS "excludedListening",
        CASE WHEN jsonb_typeof("result") = 'object' THEN jsonb_build_object(
          'total', "result"->'total', 'max', "result"->'max', 'pending', "result"->'pending', 'sections', "result"->'sections'
        ) END AS "result"
      FROM "TimedMockAttempt"
      WHERE "contestId" = contest."id" AND "userId" = ${userId} AND "submittedAt" IS NOT NULL
        AND "id" NOT LIKE ${gymMockAttemptPrefix + "%"}
      ORDER BY "submittedAt" DESC, "startedAt" DESC, "id" DESC LIMIT 1
    ) submitted ON true
    WHERE contest."id" IN (${Prisma.join(contestIds)})
  `;
  return new Map(rows.map(row => [row.contestId, {
    openId: row.openId,
    expired: Boolean(row.expired),
    submittedId: row.submittedId,
    score: summarizeMockScore(row, listeningEnabled),
  }] as const));
}

type ContestCardRow = Pick<Contest, "slug" | "contestType" | "durationMinutes" | "endsAt"> & {
  contestId: string;
  openId: string | null;
  startedAt: Date | null;
  deadline: Date | null;
  hasSnapshot: boolean | null;
  id: string | null;
  status: string | null;
  submittedAt: Date | null;
  score: number | null;
  total: number | null;
  answersJson: Prisma.JsonValue | null;
};

type ContestCardAttempt = { openId: string | null; expired: boolean; submittedId: string | null; score: ContestCardScore | null };

export async function getContestCardAttempts(contestIds: string[], userId: string): Promise<Map<string, ContestCardAttempt>> {
  if (!contestIds.length) return new Map();
  const rows = await prisma.$queryRaw<ContestCardRow[]>`
    SELECT contest."id" AS "contestId", contest."slug", contest."contestType", contest."durationMinutes", contest."endsAt",
      active."id" AS "openId", active."startedAt", active."deadline", active."hasSnapshot",
      submitted."id", submitted."status", submitted."submittedAt", submitted."score", submitted."total", submitted."answersJson"
    FROM "Contest" contest
    LEFT JOIN LATERAL (
      SELECT "id", "startedAt", "deadline", "deadline" IS NOT NULL AND jsonb_typeof("draftFields") = 'object' AS "hasSnapshot"
      FROM "ContestAttempt"
      WHERE "contestId" = contest."id" AND "userId" = ${userId} AND "status" = 'IN_PROGRESS'
      ORDER BY "startedAt" DESC, "id" DESC LIMIT 1
    ) active ON true
    LEFT JOIN LATERAL (
      SELECT "id", "status", "submittedAt", "score", "total", "answersJson" FROM "ContestAttempt"
      WHERE "contestId" = contest."id" AND "userId" = ${userId} AND "status" IN ('SUBMITTED', 'LATE', 'NEEDS_REVIEW')
        AND "submittedAt" IS NOT NULL
      ORDER BY "submittedAt" DESC, "createdAt" DESC, "id" DESC LIMIT 1
    ) submitted ON true
    WHERE contest."id" IN (${Prisma.join(contestIds)})
      AND contest."visibility" = 'PUBLIC' AND contest."status" NOT IN ('DRAFT', 'ARCHIVED')
  `;
  const now = new Date();
  return new Map(rows.map(row => {
    const score = summarizeContestScore(row);
    const deadline = row.deadline ?? (row.startedAt ? contestDeadline(row, row.startedAt) : null);
    const expired = Boolean(deadline && now >= deadline);
    return [row.contestId, { openId: expired && !row.hasSnapshot ? null : row.openId, expired, submittedId: score ? row.id : null, score }] as const;
  }));
}
