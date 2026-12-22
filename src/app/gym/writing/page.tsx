import { Prisma } from "@prisma/client";
import { GymWritingCatalog } from "@/components/writing/GymWritingCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import { catalogSelection, formatPracticeScore, lexicoSkills, type CatalogParams } from "@/lib/gym/catalog";
import { getProblemCatalog } from "@/lib/gym/catalog.server";
import { contestPracticeSupplement, getContestProjection } from "@/lib/gym/contest-projection.server";
import { gymCatalogMetadata } from "@/lib/gym/catalog-metadata";
import { readWritingFilters, type WritingCatalogRow } from "@/lib/gym/writing-catalog";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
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
  const [params = {}, user, projection] = await Promise.all([searchParams, getCurrentUser(), getContestProjection()]);
  const filters = readWritingFilters(params);
  const isRewrite = filters.format === "transformation";
  const rewriteSelection = { ...catalogSelection(params), level: filters.level, format: ["transformation"] };
  const supplements = projection.practice.filter(entry => entry.format === "transformation").map(contestPracticeSupplement);

  const [rewrite, progress] = await Promise.all([
    getProblemCatalog([...lexicoSkills, "WRITING"], isListeningLearnerEnabled(), isRewrite ? rewriteSelection : catalogSelection({}),
      isRewrite ? user?.id : undefined, supplements, true),
    user && projection.writing.length ? prisma.$queryRaw<ProgressRow[]>`
      WITH attempts AS (
        SELECT "id", "promptSlug", "createdAt", "resultJson",
          CASE WHEN "resultJson" @> '{"maxScore":30}'::jsonb AND jsonb_typeof("resultJson" -> 'totalScore') = 'number'
            THEN ("resultJson" ->> 'totalScore')::numeric END AS score
        FROM "WritingSubmission"
        WHERE "userId" = ${user.id} AND "promptSlug" IN (${Prisma.join(projection.writing.map(prompt => prompt.slug))})
      )
      SELECT DISTINCT ON ("promptSlug") "id", "promptSlug", "createdAt", "resultJson",
        (MAX(score) FILTER (WHERE score BETWEEN 0 AND 30) OVER (PARTITION BY "promptSlug"))::float AS "bestScore"
      FROM attempts
      ORDER BY "promptSlug", "createdAt" DESC, "id" DESC
    ` : [],
  ]);

  const bySlug = new Map(progress.map(item => [item.promptSlug, item]));
  const rows: WritingCatalogRow[] = projection.writing.map(prompt => {
    const submission = bySlug.get(prompt.slug);
    const grade = toLearnerWritingGradeResult(submission?.resultJson);
    return {
      slug: prompt.slug, level: prompt.level, format: prompt.writingFormat, difficulty: prompt.practiceDifficulty,
      title: prompt.sourceTitle, target: prompt.targetWordCount ?? "", essayType: prompt.essayType,
      topic: prompt.topic,
      examOrigin: prompt.examOrigin,
      ...(user ? { progress: {
        draftKey: deriveWritingDraftKey(user.id, prompt.slug),
        submittedAt: submission?.createdAt.getTime() ?? null,
        status: grade ? "graded" : submission ? "saved" : "new",
        bestScore: formatPracticeScore(submission?.bestScore ?? null, 30),
        reviewHref: submission ? writingReviewHref(prompt.slug, submission.id) : undefined,
      } } : {}),
    };
  });
  return <GymWritingCatalog key={isRewrite ? `rewrite-${filters.level}` : "writing"} rows={rows} initial={filters} signedIn={Boolean(user)}
    rewriteCounts={rewrite.counts} rewriteCatalog={isRewrite ? rewrite : undefined} />;
}
