import "server-only";

import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { contestEducationWhere } from "@/lib/contest-education";
import { prisma } from "@/lib/prisma";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";
import { projectContestPapers, type ProjectedPractice } from "./contest-projection";
import type { PracticeCatalogSupplement } from "./catalog.server";

const publishedContestWhere = {
  contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC", startsAt: null, endsAt: null,
  timedMockPaper: { isNot: null },
  OR: [contestEducationWhere("thcs"), contestEducationWhere("thpt")],
} satisfies Prisma.ContestWhereInput;

export const getContestProjection = cache(async () => {
  const rows = await prisma.contest.findMany({
    where: publishedContestWhere,
    select: {
      id: true, slug: true, title: true, sourceName: true, createdAt: true,
      timedMockPaper: { select: { paper: true } },
    },
  });
  return projectContestPapers(rows);
});

export async function resolveWritingPrompt(slug: string) {
  if (!slug.startsWith("contest-writing:")) return getWritingPromptBySlug(slug);
  return (await getContestProjection()).writing.find(prompt => prompt.slug === slug);
}

export async function getContestPractice(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) return undefined;
  return (await getContestProjection()).practice.find(entry => entry.id === id);
}

export function contestPracticeSupplement(entry: ProjectedPractice): PracticeCatalogSupplement {
  return {
    level: entry.level, format: entry.format, difficulty: entry.difficulty,
    row: { id: entry.id, title: entry.title, href: "/gym/practice/contest/" + entry.id },
  };
}
