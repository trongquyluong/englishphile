import "server-only";

import { randomInt } from "node:crypto";
import { Prisma, type QuestionType, type SkillType } from "@prisma/client";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { isTimedPractice } from "@/lib/problems/timed-practice";
import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import {
  catalogPageSize, catalogPagination, classifyProblem, foldCatalogSearch, formatPracticeScore, gymBankForSkill, lexicoDisplayTitle, listeningSchoolLevels, matchCatalogFilters, matchCatalogSearch, normalizeCatalogFilters,
  type CatalogCounts, type CatalogPage, type CatalogRow, type CatalogSelection, type PracticeDifficulty, type PracticeFormat, type SchoolLevel,
} from "./catalog";

// The source and reuse evidence for these assets is stored with their packs.
const authenticListeningProblems = new Set([
  "keeping-a-conversation-going-v2",
  "an-outdoor-laboratory-at-a-museum-v2",
  "drones-on-the-night-shift-v1",
  "observing-earth-from-orbit-v1",
]);

const topicWhitespace = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";

// Preserve the legacy level fallback for rows imported before Gym identities.
function leveledProblems(skills: SkillType[], listeningEnabled: boolean, level?: SchoolLevel, writing = false) {
  const includesListening = skills.includes("LISTENING");
  const isRewrite = Prisma.sql`(q.type = 'SENTENCE_TRANSFORMATION' OR (
    p."skillType" = 'SENTENCE_TRANSFORMATION' AND q.type = 'SHORT_ANSWER' AND (
      q.metadata ->> 'transformationKind' = 'REWRITE' OR NULLIF(BTRIM(q."targetSentence"), '') IS NOT NULL
      OR q.prompt ~ '(^|[[:space:]])(Khung câu[:：]|→)'
    )
  ))`;
  const rewriteSet = Prisma.sql`NOT EXISTS (
    SELECT 1 FROM "Question" q WHERE q."problemId" = p.id AND q."contentStatus" = 'PUBLISHED'
      AND NOT COALESCE(${isRewrite}, false)
  )`;
  return Prisma.sql`
    WITH leveled AS (
      SELECT p."id", COALESCE(p."gymLevel"::text, ${includesListening ? Prisma.sql`
        CASE listening.level
          ${Prisma.join(Object.entries(listeningSchoolLevels).map(([key, value]) => Prisma.sql`WHEN ${key} THEN ${value}`), " ")}
        END,
      ` : Prisma.empty} tags.level) AS level
      FROM "Problem" p
      LEFT JOIN LATERAL (
        SELECT CASE WHEN COUNT(DISTINCT topic.level) = 1 THEN MIN(topic.level) END AS level
        FROM "ProblemTopic" pt JOIN "Topic" t ON t.id = pt."topicId"
        CROSS JOIN LATERAL (SELECT UPPER(BTRIM(t.name, ${topicWhitespace})) AS level) topic
        WHERE pt."problemId" = p.id AND topic.level IN ('THCS', 'THPT')
      ) tags ON p."gymLevel" IS NULL
      ${includesListening ? Prisma.sql`
        LEFT JOIN LATERAL (
          SELECT CASE WHEN COUNT(DISTINCT practice.level) = 1 THEN MIN(practice.level) END AS level
          FROM "Question" q
          CROSS JOIN LATERAL (SELECT q.metadata #>> '{listening,practiceLevel}' AS level) practice
          WHERE q."problemId" = p.id AND q."contentStatus" = 'PUBLISHED'
            AND practice.level IN (${Prisma.join(Object.keys(listeningSchoolLevels))})
        ) listening ON p."gymLevel" IS NULL
      ` : Prisma.empty}
      WHERE p."skillType" IN (${Prisma.join(skills.map(skill => Prisma.sql`${skill}::"SkillType"`))})
        AND p."contentStatus" = 'PUBLISHED'
        AND p."gymRetirementReason" IS NULL
        AND p."skillType" <> 'PRONUNCIATION'
        AND p."questionType" <> 'PRONUNCIATION_ODD_ONE_OUT'
        ${writing ? Prisma.sql`AND ${rewriteSet}` : skills.includes("USE_OF_ENGLISH") ? Prisma.sql`AND NOT (${rewriteSet})` : Prisma.empty}
        AND EXISTS (SELECT 1 FROM "Question" q WHERE q."problemId" = p.id AND q."contentStatus" = 'PUBLISHED')
        ${level ? Prisma.sql`AND (p."gymLevel" = ${level}::"GymSchoolLevel" OR p."gymLevel" IS NULL)` : Prisma.empty}
        ${listeningEnabled ? Prisma.empty : Prisma.sql`
          -- Use the metadata-free boundary accepted by learner practice writes.
          AND p."skillType" <> 'LISTENING'
          AND LEFT(p."questionType"::text, 10) <> 'LISTENING_'
          AND NOT EXISTS (
            SELECT 1 FROM "Question" q WHERE q."problemId" = p.id AND (
              q."skillType" = 'LISTENING' OR LEFT(q.type::text, 10) = 'LISTENING_'
              OR (q.metadata IS NOT NULL AND q.metadata <> 'null'::jsonb)
            )
          )
          AND (SELECT COUNT(*) FROM "Question" q WHERE q."problemId" = p.id) <= 200
        `}
    ), eligible AS (
      SELECT leveled.* FROM leveled
      WHERE NOT EXISTS (
        SELECT 1 FROM "Question" q WHERE q."problemId" = leveled.id AND q."contentStatus" = 'PUBLISHED'
          AND (q.type = 'PRONUNCIATION_ODD_ONE_OUT' OR (leveled.level = 'THPT' AND q.type = 'TRIOS_GAPPED_SENTENCES'))
      )
    )
  `;
}

async function countCatalog(tx: Pick<Prisma.TransactionClient, "$queryRaw">, skills: SkillType[], listeningEnabled: boolean, writing: boolean) {
  const counts = await tx.$queryRaw<{ level: SchoolLevel; count: number }[]>`
    ${leveledProblems(skills, listeningEnabled, undefined, writing)}
    SELECT level, COUNT(*)::int AS count FROM eligible WHERE level IS NOT NULL GROUP BY level
  `;
  const result: CatalogCounts = { THCS: 0, THPT: 0 };
  for (const { level, count } of counts) result[level] = count;
  return result;
}

type Classification = {
  id: string;
  slug: string;
  skillType: SkillType;
  questionType: QuestionType;
  title: string;
  gymNumber: number | null;
  topics: string[];
  questions: { type: QuestionType; metadata?: unknown; options?: unknown }[];
};

async function classifyLevel(tx: Prisma.TransactionClient, skills: SkillType[], listeningEnabled: boolean, level: SchoolLevel, writing: boolean) {
  const inspectOptions = skills.includes("READING") || skills.includes("LISTENING");
  // Distinct type, format, genre and true/false signals classify a row without
  // returning question IDs, answer choices, prompts or whole metadata objects.
  const entries = await tx.$queryRaw<Classification[]>`
    ${leveledProblems(skills, listeningEnabled, level, writing)}
    SELECT p.id, p.slug, p."skillType", p."questionType", p.title, p."gymNumber",
      ARRAY(SELECT t.name FROM "ProblemTopic" pt JOIN "Topic" t ON t.id = pt."topicId" WHERE pt."problemId" = p.id) AS topics,
      (
        SELECT jsonb_agg(DISTINCT jsonb_build_object(
          'type', q.type,
          'metadata', ${inspectOptions ? Prisma.sql`jsonb_build_object(
            'readingFormat', q.metadata -> 'readingFormat',
            'listening', jsonb_build_object(
              'practiceFormat', q.metadata #> '{listening,practiceFormat}',
              'exerciseGroup', q.metadata #> '{listening,exerciseGroup}',
              'genre', q.metadata #> '{listening,genre}'
            )
          )` : Prisma.sql`NULL`},
          'options', ${inspectOptions ? Prisma.sql`CASE
            WHEN q.type IN ('READING_MCQ', 'LISTENING_MCQ', 'MCQ') AND jsonb_typeof(q.options) = 'array'
            THEN CASE WHEN jsonb_array_length(q.options) IN (2, 3) THEN (
              SELECT jsonb_agg(jsonb_build_object('text', CASE WHEN label IN ('true', 'false', 'not given') THEN label END) ORDER BY label)
              FROM jsonb_array_elements(q.options) opt
              CROSS JOIN LATERAL (
                SELECT LOWER(BTRIM(REGEXP_REPLACE(COALESCE(opt ->> 'text', opt ->> 'label'), '[[:space:]]+', ' ', 'g'), ${topicWhitespace})) AS label
              ) labels
            ) END
          END` : Prisma.sql`NULL`}
        ))
        FROM "Question" q WHERE q."problemId" = p.id AND q."contentStatus" = 'PUBLISHED'
      ) AS questions
    FROM eligible JOIN "Problem" p ON p.id = eligible.id WHERE eligible.level = ${level}
  `;
  return entries.map(({ id, slug, skillType, questionType, title, gymNumber, topics, questions }) => {
    const classification = classifyProblem(skillType, questions, topics, slug, questionType);
    if (writing) classification.formats = ["transformation"];
    if (skillType === "LISTENING" && authenticListeningProblems.has(slug)) classification.genres = ["authentic"];
    return { id, slug, title: lexicoDisplayTitle({ title, skillType, gymNumber }, classification.formats), ...classification };
  });
}

export type PracticeCatalogSupplement = {
  level: SchoolLevel; format: PracticeFormat; difficulty: PracticeDifficulty; row: CatalogRow; contestId?: string;
};

type ProjectedProgress = { practiceId: string; id: string; score: number | null; max: number | null };

async function projectedProgress(tx: Prisma.TransactionClient, items: PracticeCatalogSupplement[], userId?: string) {
  const contestIds = [...new Set(items.flatMap(item => item.contestId ?? []))];
  if (!userId || !contestIds.length) return new Map<string, ProjectedProgress>();
  const attempts = await tx.$queryRaw<ProjectedProgress[]>`
    SELECT DISTINCT ON ("paper"->>'practiceId') "paper"->>'practiceId' AS "practiceId", "id",
      ("result"->>'score')::float AS "score", ("result"->>'max')::float AS "max"
    FROM "TimedMockAttempt"
    WHERE "userId" = ${userId} AND "contestId" IN (${Prisma.join(contestIds)})
      AND "id" LIKE ${gymMockAttemptPrefix + "%"} AND "submittedAt" IS NOT NULL
      AND "paper"->>'practiceId' IN (${Prisma.join(items.map(item => item.row.id))})
    ORDER BY "paper"->>'practiceId', "submittedAt" DESC, "id" DESC
  `;
  return new Map(attempts.map(attempt => [attempt.practiceId, attempt]));
}

async function completedProblems(tx: Prisma.TransactionClient, ids: string[], userId?: string) {
  if (!userId || !ids.length) return new Set<string>();
  const rows = await tx.$queryRaw<{ problemId: string }[]>`
    SELECT DISTINCT s."problemId" FROM "Submission" s
    WHERE s."userId" = ${userId} AND s."problemId" IN (${Prisma.join(ids)})
      AND s."mode" IN ('SINGLE_PROBLEM', 'RANDOM_PRACTICE')
      AND NOT EXISTS (SELECT 1 FROM "AssignmentProblemSubmission" legacy WHERE legacy."submissionId" = s."id")
  `;
  return new Set(rows.map(row => row.problemId));
}

export async function getProblemCatalog(
  skills: SkillType[], listeningEnabled: boolean, filters: CatalogSelection, userId?: string,
  supplemental: PracticeCatalogSupplement[] = [], writing = false, random = false,
): Promise<CatalogPage> {
  async function countsWithSupplement(tx: Pick<Prisma.TransactionClient, "$queryRaw">) {
    const counts = await countCatalog(tx, skills, listeningEnabled, writing);
    for (const item of supplemental) counts[item.level]++;
    return counts;
  }
  if (!filters.level) return { counts: await countsWithSupplement(prisma), pendingFilters: filters };

  const level = filters.level;
  return prisma.$transaction(async tx => {
    const counts = await countsWithSupplement(tx);
    const classifications = counts[level] ? await classifyLevel(tx, skills, listeningEnabled, level, writing) : [];
    const supplementsAtLevel = supplemental.filter(item => item.level === level);
    const formats = new Set([...classifications.flatMap(row => row.formats), ...supplementsAtLevel.map(item => item.format)]);
    const genres = new Set(classifications.flatMap(row => row.genres ?? []));
    const normalized = normalizeCatalogFilters(filters, formats, genres);
    const search = foldCatalogSearch(normalized.query ?? "");
    let problemsMatching = classifications.filter(row => matchCatalogFilters(row, normalized) &&
      (!search || matchCatalogSearch(search, row.title, row.formats)));
    let supplements = supplementsAtLevel.filter(item => matchCatalogFilters({ difficulty: item.difficulty, formats: [item.format] }, normalized) &&
      (!search || matchCatalogSearch(search, item.row.title, [item.format])));
    const [done, allProgress] = normalized.status ? await Promise.all([
      completedProblems(tx, problemsMatching.map(row => row.id), userId),
      projectedProgress(tx, supplements, userId),
    ]) : [];
    if (normalized.status) {
      const completed = normalized.status === "done";
      problemsMatching = problemsMatching.filter(row => Boolean(done?.has(row.id)) === completed);
      supplements = supplements.filter(item => Boolean(allProgress?.has(item.row.id)) === completed);
    }
    const ids = problemsMatching.map(row => row.id);
    const count = ids.length + supplements.length;
    const { page, pages } = catalogPagination(count, normalized.page);
    const selected = { filters: { ...normalized, level }, formats, genres, count, page, pages };
    if (random && count) {
      const index = randomInt(count);
      const randomHref = index < supplements.length ? supplements[index].row.href
        : "/problems/" + encodeURIComponent(problemsMatching[index - supplements.length].slug);
      return { counts, selected: { ...selected, rows: [], randomHref } };
    }
    const start = (page - 1) * catalogPageSize;
    const visibleSupplements = supplements.slice(start, start + catalogPageSize);
    const progress = allProgress ?? await projectedProgress(tx, visibleSupplements, userId);
    const supplementalRows = visibleSupplements.map(({ row }) => {
      const attempt = progress.get(row.id);
      if (!attempt) return row;
      const query = new URLSearchParams({ submission: attempt.id.slice(gymMockAttemptPrefix.length) });
      return { ...row, score: formatPracticeScore(attempt.score, attempt.max),
        reviewHref: row.href + (row.href.includes("?") ? "&" : "?") + query };
    });
    const take = catalogPageSize - supplementalRows.length;
    const problems = ids.length && take ? await tx.problem.findMany({
      where: { id: { in: ids } },
      orderBy: [{ gymNumber: { sort: "asc", nulls: "last" } }, { orderIndex: "asc" }, { title: "asc" }, { id: "asc" }],
      skip: Math.max(0, start - supplements.length),
      take,
      select: {
        id: true, title: true, slug: true, skillType: true, gymNumber: true, estimatedMinutes: true,
        questions: { where: { contentStatus: "PUBLISHED" }, select: { id: true, reviewRevision: true } },
      },
    }) : [];
    const formatsById = new Map(classifications.map(row => [row.id, row.formats]));
    const rows = await addPracticeResults(tx, problems.map(problem => ({
      ...problem, title: lexicoDisplayTitle(problem, formatsById.get(problem.id) ?? []),
    })), userId);
    return { counts, selected: { ...selected, rows: [...supplementalRows, ...rows] } };
  }, { isolationLevel: "RepeatableRead" });
}

type PracticeSubmission = { id: string; problemId: string; score: number | null; total: number | null };

async function addPracticeResults(
  tx: Prisma.TransactionClient,
  problems: { id: string; title: string; slug: string; skillType: SkillType; estimatedMinutes: number | null; questions: { id: string; reviewRevision: string }[] }[],
  userId?: string,
): Promise<CatalogRow[]> {
  if (!problems.length) return [];
  const ids = problems.map(problem => problem.id);
  const results = userId ? await tx.$queryRaw<PracticeSubmission[]>`
    SELECT DISTINCT ON (s."problemId") s."id", s."problemId",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' THEN s."score" END AS "score",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' THEN s."total" END AS "total"
    FROM "Submission" s
    WHERE s."userId" = ${userId} AND s."problemId" IN (${Prisma.join(ids)})
      AND s."mode" IN ('SINGLE_PROBLEM', 'RANDOM_PRACTICE')
      AND NOT EXISTS (SELECT 1 FROM "AssignmentProblemSubmission" legacy WHERE legacy."submissionId" = s."id")
    ORDER BY s."problemId",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' AND s."score" IS NOT NULL AND s."total" > 0 THEN 0 ELSE 1 END,
      s."createdAt" DESC, s."id" DESC
  ` : [];
  const resultById = new Map(results.map(result => [result.problemId, result]));
  const timedIds = new Set(userId ? problems.filter(problem => isTimedPractice(problem.skillType, problem.estimatedMinutes)).map(problem => problem.id) : []);
  const activeAttempts = userId && timedIds.size ? await tx.$queryRaw<{ problemId: string }[]>`
    SELECT "problemId" FROM "TimedPracticeAttempt"
    WHERE "userId" = ${userId} AND "problemId" IN (${Prisma.join([...timedIds])})
      AND "closedAt" IS NULL AND "deadline" > timezone('UTC', clock_timestamp())
  ` : [];
  const activeIds = new Set(activeAttempts.map(attempt => attempt.problemId));
  const secret = getAuthSecret();

  return problems.map(({ id, title, slug, skillType, questions }) => {
    const result = resultById.get(id);
    const href = "/problems/" + encodeURIComponent(slug);
    const practiceKey = "englishphile:practice-draft:" + id + ":" + practiceQuestionSetVersion(questions, secret);

    return {
      id, title, href,
      score: result && formatPracticeScore(result.score, result.total),
      reviewHref: result && href + "?submission=" + encodeURIComponent(result.id),
      ...(timedIds.has(id) ? { timed: { active: activeIds.has(id) } } : {}),
      ...(!timedIds.has(id) || gymBankForSkill(skillType) === "LEXICO"
        ? { draft: { practiceKey, pendingKey: userId ? practiceKey + ":pending:" + userId : null } } : {}),
    };
  });
}
