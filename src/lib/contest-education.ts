import { haiPhongMockSlug, hanoiMockSlug, hsgMockSlug, daNangMockSlug, hungYenMockSlug } from "@/lib/timed-mock/feature";

import type { Prisma } from "@prisma/client";
import { admissionExamSlugs } from "@/lib/timed-mock/admission-editions";

export const contestEducation = {
  thcs: { label: "THCS", slugs: [hanoiMockSlug, hsgMockSlug, daNangMockSlug, hungYenMockSlug, ...admissionExamSlugs] },
  thpt: { label: "THPT", slugs: [haiPhongMockSlug] },
} as const;

export const defaultContestLevel = "thpt";

export function parseContestLevel(value: unknown) {
  return value === "thcs" || value === "thpt" ? value : undefined;
}

export function contestLevelHref(level: keyof typeof contestEducation | undefined, tab: string) {
  const params = new URLSearchParams();
  if (level) params.set("level", level);
  if (tab !== "all") params.set("tab", tab);
  return params.size ? `/contests?${params}` : "/contests";
}

function contestSlugsForOtherLevels(level: keyof typeof contestEducation) {
  return Object.entries(contestEducation).flatMap(([id, option]) =>
    id === level ? [] : [...option.slugs],
  );
}

export function contestEducationWhere(level: keyof typeof contestEducation): Prisma.ContestWhereInput {
  return {
    OR: [
      { slug: { in: [...contestEducation[level].slugs] } },
      { slug: { notIn: contestSlugsForOtherLevels(level) }, timedMockPaper: { is: null } },
      { timedMockPaper: { is: { paper: { path: ["registration", "level"], equals: level.toUpperCase() } } } },
    ],
  };
}
