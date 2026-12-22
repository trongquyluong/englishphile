import { Prisma } from "@prisma/client";
import { GymCatalog } from "@/components/gym/GymCatalog";
import { GymWritingCatalog } from "@/components/writing/GymWritingCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import { catalogSelection, formatPracticeScore, lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";
import { readWritingFilters, type WritingCatalogRow } from "@/lib/gym/writing-catalog";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { hsgWritingPrompts } from "@/lib/hsg-writing-catalog";
import { prisma } from "@/lib/prisma";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { writingReviewHref } from "@/lib/writing-review";

type ProgressRow = {
  id: string; promptSlug: string; createdAt: Date; resultJson: Prisma.JsonValue;
  bestScore: number | null;
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  return gymCatalogMetadata("/gym/writing", "Luyện viết",
    "Luyện viết đoạn văn, thư, bài luận, tóm tắt và báo cáo số liệu theo cấp học trong Gym Englishphile.", await searchParams);
}

export default async function GymWritingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  const [params = {}, user] = await Promise.all([searchParams, getCurrentUser()]);
  const filters = readWritingFilters(params);
  const rewriteSelection = { ...catalogSelection(params), level: filters.level, format: ["transformation"] };
  if (params.format === "transformation") {
    const catalog = await getProblemCatalog([...lexicoSkills, "WRITING"], isListeningLearnerEnabled(), rewriteSelection, user?.id, []);
    return <GymCatalog title="Viết lại câu" base="/gym/writing" catalog={catalog}
      shortcut={<a className="min-h-11 content-center text-sm font-semibold text-accent-strong underline"
        href={`/gym/writing?level=${filters.level}`}>Về kho đề luyện viết</a>} />;
  }

  const [rewrite, progress] = await Promise.all([
    getProblemCatalog([...lexicoSkills, "WRITING"], isListeningLearnerEnabled(), catalogSelection({}), undefined, []),
    user ? prisma.$queryRaw<ProgressRow[]>`
      WITH attempts AS (
        SELECT "id", "promptSlug", "createdAt", "resultJson",
          CASE WHEN "resultJson" @> '{"maxScore":30}'::jsonb AND jsonb_typeof("resultJson" -> 'totalScore') = 'number'
            THEN ("resultJson" ->> 'totalScore')::numeric END AS score
        FROM "WritingSubmission"
        WHERE "userId" = ${user.id} AND "promptSlug" IN (${Prisma.join(hsgWritingPrompts.map(prompt => prompt.slug))})
      )
      SELECT DISTINCT ON ("promptSlug") "id", "promptSlug", "createdAt", "resultJson",
        (MAX(score) FILTER (WHERE score BETWEEN 0 AND 30) OVER (PARTITION BY "promptSlug"))::float AS "bestScore"
      FROM attempts
      ORDER BY "promptSlug", "createdAt" DESC, "id" DESC
    ` : [],
  ]);

  const bySlug = new Map(progress.map(item => [item.promptSlug, item]));
  const rows: WritingCatalogRow[] = hsgWritingPrompts.map(prompt => {
    const submission = bySlug.get(prompt.slug);
    const grade = toLearnerWritingGradeResult(submission?.resultJson);
    return {
      slug: prompt.slug, level: prompt.level, format: prompt.writingFormat, difficulty: prompt.practiceDifficulty,
      title: prompt.sourceTitle, number: prompt.practiceNumber, target: prompt.targetWordCount, essayType: prompt.essayType,
      topic: prompt.slug.replace(/^hsg-writing-th(?:cs|pt)-|-v1$/g, "").replace(/-/g, " ") + " " + prompt.statement,
      examOrigin: prompt.examOrigin,
      ...(user ? { progress: {
        draftKey: deriveWritingDraftKey(user.id, prompt.slug),
        submittedAt: submission?.createdAt.getTime() ?? null,
        status: grade ? "graded" : submission ? "saved" : "new",
        latestScore: grade && formatPracticeScore(grade.totalScore, grade.maxScore) || undefined,
        bestScore: formatPracticeScore(submission?.bestScore ?? null, 30),
        reviewHref: submission ? writingReviewHref(prompt.slug, submission.id) : undefined,
      } } : {}),
    };
  });
  return <GymWritingCatalog rows={rows} initial={filters} signedIn={Boolean(user)}
    rewriteCount={rewrite.counts.THCS + rewrite.counts.THPT} />;
}
