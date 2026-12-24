import "server-only";

import { z } from "zod";
import { getContestPractice } from "@/lib/gym/contest-projection.server";
import { toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { getSavedContestPractice } from "@/lib/gym/contest-practice-history.server";
import { prisma } from "@/lib/prisma";
import { mistakeId } from "@/lib/mistakes/contracts";
import { loadMistakeSources } from "@/lib/mistakes/source.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { sections } from "@/lib/timed-mock/paper";
import { getSubmittedMockSnapshot } from "@/lib/timed-mock/service";
import { explanationContent } from "./content.server";
import type { ExplanationRequest } from "./contracts";
import { readGuestReviewToken } from "./guest-review.server";

const gradingSnapshot = z.object({
  paperVersion: z.string(),
  max: z.number().positive(),
  total: z.number().nonnegative().nullable(),
  sections: z.array(z.object({ category: z.enum(sections), points: z.number().nonnegative(), max: z.number().positive() })).min(1),
});

export async function resolveExplanation({ access, questionId }: ExplanationRequest, userId?: string) {
  if (access.kind === "mistake") {
    if (!userId || !mistakeId.safeParse(questionId).success) return null;
    const entry = await prisma.mistakeEntry.findFirst({ where: { id: questionId, userId } });
    if (!entry) return null;
    const [source] = await loadMistakeSources([entry]);
    return source?.content ?? null;
  }
  if (access.kind === "contest") {
    if (!userId) return null;
    const snapshot = await getSubmittedMockSnapshot(access.slug, access.attemptId, userId);
    if (!snapshot) return null;
    const { attempt, paper, contest } = snapshot;
    const grade = gradingSnapshot.safeParse(attempt.result);
    if (!grade.success || grade.data.paperVersion !== paper.version || grade.data.sections.reduce((sum, section) => sum + section.max, 0) !== grade.data.max) return null;
    const section = paper.sections.find(section => section.questions.some(question => question.id === questionId));
    if (!section || !grade.data.sections.some(item => item.category === section.category)) return null;
    if (section.category === "LISTENING" && !isListeningLearnerEnabled()) return null;
    return explanationContent(access.slug, section, section.questions.findIndex(question => question.id === questionId),
      [contest.title, contest.sourceName ?? "", access.slug, paper.source.url]);
  }

  if (!/^q-(?:[1-9]|[1-3][0-9]|40)$/.test(questionId)) return null;
  const index = Number(questionId.slice(2)) - 1;
  if (access.kind === "guest") {
    const claims = readGuestReviewToken(access.guestReviewToken);
    if (!claims) return null;
    const entry = await getContestPractice(claims.practiceId);
    if (!entry || toLearnerContestPractice(entry).revision !== claims.revision) return null;
    return explanationContent(entry.paperSlug, entry.paper.sections[0], index, entry.attribution);
  }

  if (!userId) return null;
  const entry = await getContestPractice(access.practiceId);
  if (!entry) return null;
  const grade = await getSavedContestPractice(userId, entry, access.attemptId);
  if (!grade?.items[questionId]?.accepted) return null;
  return explanationContent(entry.paperSlug, entry.paper.sections[0], index, entry.attribution);
}
