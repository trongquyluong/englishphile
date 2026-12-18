import "server-only";
import { Prisma } from "@prisma/client";
import type { ContestStructure } from "./contest-catalog-filter";

export async function getContestCatalogStructure(
  db: Pick<Prisma.TransactionClient, "$queryRaw">,
  ids: string[],
  listeningEnabled: boolean,
): Promise<Map<string, ContestStructure>> {
  if (!ids.length) return new Map();

  // Aggregate only public, published content. During the disabled rollout this
  // runs inside the same snapshot as discovery's conservative child filters.
  const rows = await db.$queryRaw<Array<ContestStructure & { id: string }>>`
    WITH eligible AS (
      SELECT "id" FROM "Contest"
      WHERE "id" IN (${Prisma.join(ids)}) AND "visibility" = 'PUBLIC' AND "status" NOT IN ('DRAFT', 'ARCHIVED')
    ), questions AS (
      SELECT link."contestId", q."type", (q."type" = 'SHORT_ANSWER' AND q."skillType" = 'SENTENCE_TRANSFORMATION') AS "possibleRewrite"
      FROM eligible
      JOIN "ContestProblem" link ON link."contestId" = eligible."id"
      JOIN "Problem" p ON p."id" = link."problemId" AND p."contentStatus" = 'PUBLISHED'
      JOIN "Question" q ON q."problemId" = p."id" AND q."contentStatus" = 'PUBLISHED'
      UNION ALL
      SELECT s."contestId", q."type", false
      FROM eligible
      JOIN "ContestSection" s ON s."contestId" = eligible."id"
      JOIN "ContestQuestion" q ON q."sectionId" = s."id"
    )
    SELECT "contestId" AS "id", count(*)::int AS "questionCount",
      bool_or("type" = 'WRITING_PROMPT') AS "hasWriting",
      bool_and("type" NOT IN ('WRITING_PROMPT', 'SENTENCE_TRANSFORMATION') AND NOT "possibleRewrite") AS "autoScored"
      ${listeningEnabled ? Prisma.sql`, bool_or("type" IN ('LISTENING_MCQ', 'LISTENING_SHORT_ANSWER')) AS "hasListening"` : Prisma.empty}
    FROM questions
    GROUP BY "contestId"
  `;
  return new Map(rows.map(({ id, questionCount, hasWriting, autoScored, hasListening }) => [id, {
    questionCount, hasWriting, autoScored,
    ...(listeningEnabled && hasListening ? { hasListening } : {}),
  }]));
}
