import Link from "next/link";
import { Prisma } from "@prisma/client";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { toLearnerWritingFeedback, toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import {
  catalogPageSize, catalogPagination, catalogSelection, formatPracticeScore, matchCatalogFilters,
  type CatalogCounts, type CatalogParams, type CatalogRow,
} from "@/lib/gym/catalog";
import { hsgWritingPrompts } from "@/lib/hsg-writing-catalog";
import { prisma } from "@/lib/prisma";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { writingReviewHref } from "@/lib/writing-review";

type LatestRow = { id: string; promptSlug: string; createdAt: Date; resultJson: Prisma.JsonValue };

export default async function GymWritingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const base = "/gym/writing";
  const title = "Luyện viết";
  const counts: CatalogCounts = { THCS: 0, THPT: 0 };
  for (const prompt of hsgWritingPrompts) counts[prompt.level]++;
  const [params, user] = await Promise.all([searchParams, getCurrentUser()]);
  const filters = catalogSelection(params ?? {});
  const shortcut = user ? (
    <Link href="/gym/writing/history" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
      Bài viết đã lưu
    </Link>
  ) : null;
  const level = filters.level;
  if (!level) return <GymCatalog title={title} base={base} catalog={{ counts, pendingFilters: filters }} shortcut={shortcut} />;

  const prompts = hsgWritingPrompts.filter(prompt => prompt.level === level);
  const formats = new Set(prompts.map(prompt => prompt.writingFormat));
  const matches = prompts.filter(prompt => matchCatalogFilters({
    difficulty: prompt.practiceDifficulty,
    formats: [prompt.writingFormat],
  }, filters));
  const { page, pages } = catalogPagination(matches.length, filters.page);
  const rows: CatalogRow[] = matches
    .sort((a, b) => a.practiceNumber - b.practiceNumber)
    .slice((page - 1) * catalogPageSize, page * catalogPageSize)
    .map(prompt => ({
      id: prompt.slug,
      title: prompt.title,
      href: "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug),
    }));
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

  return <GymCatalog title={title} base={base} catalog={{
    counts, selected: { filters: { ...filters, level }, formats, genres: new Set(), count: matches.length, page, pages, rows },
  }} shortcut={shortcut} />;
}
