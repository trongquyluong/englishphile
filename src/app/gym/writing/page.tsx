import Link from "next/link";
import { Prisma } from "@prisma/client";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { toLearnerWritingFeedback, toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import {
  catalogSelection, formatPracticeScore, lexicoSkills, type CatalogParams,
} from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { hsgWritingPrompts } from "@/lib/hsg-writing-catalog";
import { prisma } from "@/lib/prisma";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { writingReviewHref } from "@/lib/writing-review";

type LatestRow = { id: string; promptSlug: string; createdAt: Date; resultJson: Prisma.JsonValue };

import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  return gymCatalogMetadata("/gym/writing", "Luyện viết", "Luyện viết thư, viết luận và viết lại câu theo cấp học trong Gym Englishphile.", await searchParams);
}

export default async function GymWritingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const base = "/gym/writing";
  const title = "Luyện viết";
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const filters = catalogSelection(params ?? {});
  const shortcut = user ? (
    <Link href="/gym/writing/history" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
      Bài viết đã lưu
    </Link>
  ) : null;
  const supplements = [...hsgWritingPrompts].sort((a, b) => a.practiceNumber - b.practiceNumber).map(prompt => ({
    level: prompt.level, format: prompt.writingFormat, difficulty: prompt.practiceDifficulty,
    row: { id: prompt.slug, title: prompt.title, href: "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug) },
  }));
  const catalog = await getProblemCatalog([...lexicoSkills, "WRITING"], isListeningLearnerEnabled(), filters, user?.id, supplements);
  const rows = catalog.selected?.rows.filter(row => row.href.startsWith("/gym/writing/grader?")) ?? [];
  const slugs = rows.map(row => row.id);
  const latest = user && slugs.length ? await prisma.$queryRaw<LatestRow[]>`
    SELECT DISTINCT ON ("promptSlug") "id", "promptSlug", "createdAt", "resultJson"
    FROM "WritingSubmission"
    WHERE "userId" = ${user.id} AND "promptSlug" IN (${Prisma.join(slugs)})
    ORDER BY "promptSlug", "createdAt" DESC, "id" DESC
  ` : [];
  const latestBySlug = new Map(latest.map(submission => [submission.promptSlug, submission]));

  for (const row of rows) {
    const submission = latestBySlug.get(row.id);
    if (user) row.draft = { writingKey: deriveWritingDraftKey(user.id, row.id), submittedAt: submission?.createdAt.getTime() ?? null };
    if (!submission) continue;
    const result = toLearnerWritingGradeResult(submission.resultJson);
    if (result) row.score = formatPracticeScore(result.totalScore, result.maxScore);
    else if (submission.resultJson === null) row.score = "Chờ chấm";
    row.feedbackOnly = !result && Boolean(toLearnerWritingFeedback(submission.resultJson));
    if (result || row.feedbackOnly || submission.resultJson === null) row.reviewHref = writingReviewHref(row.id, submission.id);
  }

  return <GymCatalog title={title} base={base} catalog={catalog} shortcut={shortcut} />;
}
