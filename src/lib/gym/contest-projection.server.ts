import "server-only";

import { cache } from "react";
import { Prisma } from "@prisma/client";
import { contestEducation, contestEducationWhere } from "@/lib/contest-education";
import { mockPaperSchema } from "@/lib/timed-mock/paper";
import { prisma } from "@/lib/prisma";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";
import { materializeContestPractice, projectContestPapers, projectContestPracticeIndex, type ContestPracticeCard, type ContestPracticeIndexRow } from "./contest-projection";
import type { PracticeCatalogSupplement } from "./catalog.server";

const publishedContestWhere = {
  contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC", startsAt: null, endsAt: null,
  timedMockPaper: { isNot: null },
  OR: [contestEducationWhere("thcs"), contestEducationWhere("thpt")],
} satisfies Prisma.ContestWhereInput;

const paperSelect = {
  id: true, slug: true, title: true, sourceName: true, createdAt: true,
  timedMockPaper: { select: { paper: true } },
} satisfies Prisma.ContestSelect;

const legacySlugs = [...contestEducation.thcs.slugs, ...contestEducation.thpt.slugs];
const publicArchive = Prisma.sql`
  FROM "Contest" c JOIN "TimedMockPaper" p ON p."contestId" = c.id
  WHERE c."contestType" = 'PAST_EXAM' AND c.status = 'ENDED' AND c.visibility = 'PUBLIC'
    AND c."startsAt" IS NULL AND c."endsAt" IS NULL
`;

// Read only row headers on warm requests. PostgreSQL changes xmin on each
// update, so publication, reclassification and edits invalidate this index.
let practiceIndex: { version: string; cards: Promise<ContestPracticeCard[]> } | undefined;
export const getContestPracticeIndex = cache(async () => {
  const [{ version }] = await prisma.$queryRaw<{ version: string }[]>`
    SELECT coalesce(string_agg(c.id || ':' || c.xmin::text || ':' || p.xmin::text, ',' ORDER BY c.id), '') AS version
    ${publicArchive}
  `;
  if (practiceIndex && practiceIndex.version === version) return practiceIndex.cards;
  const cards = readContestPracticeIndex();
  practiceIndex = { version, cards };
  try {
    return await cards;
  } catch (error) {
    if (practiceIndex?.cards === cards) practiceIndex = undefined;
    throw error;
  }
});

// The index reads classification signals only. The database does not send
// passages, answer keys, writing rubrics or audio to the objective catalog.
async function readContestPracticeIndex() {
  const rows = await prisma.$queryRaw<ContestPracticeIndexRow[]>`
    SELECT c.id, c.slug, c."createdAt", jsonb_strip_nulls(jsonb_build_object(
      'registration', CASE WHEN p.paper ? 'registration' THEN jsonb_build_object(
        'slug', p.paper #>> '{registration,slug}', 'level', p.paper #>> '{registration,level}',
        'kind', p.paper #>> '{registration,kind}'
      ) END,
      'sections', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', s.value->'id', 'title', s.value->'title', 'category', s.value->'category',
        'instructions', s.value->'instructions', 'gymFormat', s.value->'gymFormat',
        'passage', s.value ? 'passage', 'supplementalPassage', s.value ? 'supplementalPassage',
        'wordBank', s.value ? 'wordBank', 'numberedLines', s.value ? 'numberedLines',
        'sharedOptions', s.value ? 'sharedOptions',
        'subjectGroups', (SELECT jsonb_agg(jsonb_build_object('title', g.value->'title', 'instructions', g.value->'instructions'))
          FROM jsonb_array_elements(s.value->'subjectGroups') g),
        'questions', COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'id', q.value->'id', 'type', q.value->'type', 'unscored', q.value->'unscored',
          'choices', (SELECT jsonb_agg(jsonb_build_object('text', flags.label))
            FROM jsonb_array_elements(q.value->'choices') opt
            CROSS JOIN LATERAL (SELECT lower(btrim(opt.value->>'text')) AS label) flags
            WHERE flags.label IN ('true', 'false', 'yes', 'no'))
        ) ORDER BY q.position)
          FROM jsonb_array_elements(s.value->'questions') WITH ORDINALITY q(value, position)), '[]'::jsonb)
      ) ORDER BY s.position)
        FROM jsonb_array_elements(p.paper->'sections') WITH ORDINALITY s(value, position)
        WHERE s.value->>'category' IN ('READING', 'LEXICO_GRAMMAR', 'WRITING')), '[]'::jsonb)
    )) AS paper
    ${publicArchive}
      AND (p.paper #>> '{registration,level}' IN ('THCS', 'THPT') OR c.slug IN (${Prisma.join(legacySlugs)}))
  `;
  return projectContestPracticeIndex(rows);
}

export const getContestProjection = cache(async () => {
  const rows = await prisma.contest.findMany({
    where: publishedContestWhere,
    select: paperSelect,
  });
  return projectContestPapers(rows);
});

export async function resolveWritingPrompt(slug: string) {
  if (!slug.startsWith("contest-writing:")) return getWritingPromptBySlug(slug);
  return (await getContestProjection()).writing.find(prompt => prompt.slug === slug);
}

export async function getContestPractice(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) return undefined;
  const card = (await getContestPracticeIndex()).find(entry => entry.id === id || entry.previousIds?.includes(id));
  if (!card) return undefined;
  const contest = await prisma.contest.findFirst({ where: { ...publishedContestWhere, id: card.contestId }, select: paperSelect });
  const parsed = mockPaperSchema.safeParse(contest?.timedMockPaper?.paper);
  return contest && parsed.success ? materializeContestPractice(card, contest, parsed.data) : undefined;
}

export function contestPracticeSupplement(entry: ContestPracticeCard): PracticeCatalogSupplement {
  return {
    level: entry.level, format: entry.format, difficulty: entry.difficulty, contestId: entry.contestId,
    row: { id: entry.id, title: entry.title, href: "/gym/practice/contest/" + entry.id },
  };
}
