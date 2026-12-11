import Link from "next/link";
import { Prisma } from "@prisma/client";
import { getCatalogPage, GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { toLearnerWritingFeedback, toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import { formatPracticeScore, type CatalogParams, type CatalogRow } from "@/lib/gym/catalog";
import { hsgWritingPrompts } from "@/lib/hsg-writing-catalog";
import { prisma } from "@/lib/prisma";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { getWritingPromptBySlug } from "@/lib/writing-prompts";

type HistoryRow = { id: string; promptSlug: string; createdAt: Date };
type LatestRow = HistoryRow & { resultJson: Prisma.JsonValue };

function writingReviewHref(prompt: string, writingSubmission: string) {
  return "/gym/writing/grader?" + new URLSearchParams({ prompt, writingSubmission }) + "#writing-grade-result";
}

export default async function GymWritingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const rows: CatalogRow[] = hsgWritingPrompts.map(prompt => ({
    id: prompt.slug,
    title: prompt.title,
    href: "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug),
    level: prompt.level,
    number: prompt.practiceNumber,
    difficulty: prompt.practiceDifficulty,
    formats: [prompt.writingFormat],
    search: prompt.title + " " + prompt.sourceTitle + " " + prompt.statement,
  }));
  const catalog = getCatalogPage(rows, params ?? {});
  const slugs = catalog.rows.map(row => row.id);
  const [latest, history] = user ? await Promise.all([
    slugs.length ? prisma.$queryRaw<LatestRow[]>`
      SELECT DISTINCT ON ("promptSlug") "id", "promptSlug", "createdAt", "resultJson"
      FROM "WritingSubmission"
      WHERE "userId" = ${user.id} AND "promptSlug" IN (${Prisma.join(slugs)})
      ORDER BY "promptSlug", "createdAt" DESC, "id" DESC
    ` : [],
    prisma.writingSubmission.findMany({
      where: { userId: user.id },
      select: { id: true, promptSlug: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    }),
  ]) : [[], []];
  const latestBySlug = new Map(latest.map(submission => [submission.promptSlug, submission]));

  for (const row of catalog.rows) {
    const submission = latestBySlug.get(row.id);
    if (user) row.draft = { writingKey: deriveWritingDraftKey(user.id, row.id), submittedAt: submission?.createdAt.getTime() ?? null };
    if (!submission) continue;
    const result = toLearnerWritingGradeResult(submission.resultJson);
    if (result) row.score = formatPracticeScore(result.totalScore, result.maxScore);
    else if (submission.resultJson === null) row.score = "Chờ chấm";
    row.feedbackOnly = !result && Boolean(toLearnerWritingFeedback(submission.resultJson));
    if (result || row.feedbackOnly || submission.resultJson === null) row.reviewHref = writingReviewHref(row.id, submission.id);
  }

  return <div className="mx-auto grid w-full max-w-6xl gap-6">
    <GymCatalog title="Luyện viết" base="/gym/writing" catalog={catalog} />
    {history.length ? (
      <details className="rounded-xl border border-line bg-panel px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-accent">Bài viết đã lưu</summary>
        <ul className="mt-2 divide-y divide-line">
          {history.flatMap(submission => {
            const prompt = getWritingPromptBySlug(submission.promptSlug);
            return prompt ? [<li key={submission.id}>
              <Link className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:underline" href={writingReviewHref(prompt.slug, submission.id)}>
                <span>{prompt.title}</span>
                <time dateTime={submission.createdAt.toISOString()} className="text-ink-soft">{submission.createdAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</time>
              </Link>
            </li>] : [];
          })}
        </ul>
      </details>
    ) : null}
  </div>;
}
