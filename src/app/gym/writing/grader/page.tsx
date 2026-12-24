import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { GradeResultView, WritingGraderForm } from "@/components/writing/WritingGraderForm";
import { WritingPrompt } from "@/components/writing/WritingPrompt";
import { isWritingGraderEnabled, writingPracticeV2Enabled } from "@/lib/ai/writing-grader";
import { getCurrentUser } from "@/lib/auth/session";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import { isReviewOnlyWritingPrompt, toPublicWritingPrompt } from "@/lib/writing-prompts";
import { resolveWritingPrompt } from "@/lib/gym/contest-projection.server";
import { getWritingQuotaStatus } from "@/lib/security/writing-quota";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { getLatestWritingReview } from "@/lib/writing-review";
import { WritingAnnotations } from "@/components/writing/WritingAnnotations";
import { WritingUpgradesView } from "@/components/writing/WritingUpgrades";
import { getWritingUpgrades } from "@/lib/writing/upgrades.server";

export const metadata: Metadata = {
  title: "Làm đề Writing",
  robots: { index: false, follow: false },
  description: "Viết bài theo đề đã chọn, sau đó nhận nhận xét theo tiêu chí chuyên Anh.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function WritingGraderPage({ searchParams }: PageProps) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  const admin = isContentAdminIdentity(user);
  const taskBasedGrading = admin || writingPracticeV2Enabled();
  const submissionId = typeof params.writingSubmission === "string" ? params.writingSubmission : undefined;
  const revisionId = typeof params.revise === "string" ? params.revise : undefined;
  const reviewId = submissionId ?? revisionId;
  const promptSlug = typeof params.prompt === "string" ? params.prompt : "";

  const promptData = promptSlug ? await resolveWritingPrompt(promptSlug) : null;

  if (isReviewOnlyWritingPrompt(promptSlug) || (!promptData && promptSlug.startsWith("contest-writing:"))) {
    if (!user || !submissionId) notFound();
    const saved = await getLatestWritingReview(user.id, promptSlug, submissionId);
    if (!saved) notFound();
    return (
      <div id="writing-grade-result" className="mx-auto grid w-full max-w-3xl scroll-mt-24 gap-6">
        <Link href="/gym/writing" className="justify-self-start text-accent underline">Quay lại Gym Writing</Link>
        <header>
          <p className="text-sm text-ink-soft">Bài viết đã lưu</p>
          <h1 className="font-serif text-3xl font-semibold">{promptData?.sourceTitle ?? promptData?.title ?? "Lượt viết đã lưu"}</h1>
          {promptData?.examOrigin ? <p className="mt-2 text-sm text-ink-soft">{promptData.examOrigin}</p> : null}
        </header>
        <section className="surface grid gap-4 rounded-2xl p-5">
          {promptData ? <>
            <h2 className="font-semibold">Đề bài</h2>
            <WritingPrompt text={promptData.statement} />
          </> : <p className="text-sm text-ink-soft">Đề luyện hiện chưa khả dụng.</p>}
          <h2 className="font-semibold">Bài viết của bạn</h2>
          <p lang="en" className="whitespace-pre-wrap break-words">{saved.essayText}</p>
        </section>
        {saved.result ? <>
          <GradeResultView result={saved.result} />
          <WritingUpgradesView upgrades={await getWritingUpgrades(user.id, saved.result).catch(() => undefined)} />
          {saved.result.annotations?.length ? <WritingAnnotations text={saved.essayText} annotations={saved.result.annotations} /> : null}
        </> : <p className="whitespace-pre-wrap">{saved.feedback ?? "Chưa có nhận xét cho lượt này."}</p>}
      </div>
    );
  }

  const rubric = promptData && "rubric" in promptData && typeof promptData.rubric === "string" ? promptData.rubric : undefined;
  const enabled = isWritingGraderEnabled(admin) && (!rubric || taskBasedGrading);
  const [usage, initialReview] =
    user && promptData
      ? await Promise.all([
          !submissionId && !admin && (enabled || !rubric) ? getWritingQuotaStatus(user.id) : null,
          reviewId ? getLatestWritingReview(user.id, promptData.slug, reviewId) : getLatestWritingReview(user.id, promptData.slug),
        ])
      : [null, null];
  if (reviewId && !initialReview) notFound();
  const [upgrades, previousReview] = await Promise.all([
    user && initialReview?.result ? getWritingUpgrades(user.id, initialReview.result).catch(() => undefined) : undefined,
    user && promptData && !revisionId && initialReview?.revisedFromId
      ? getLatestWritingReview(user.id, promptData.slug, initialReview.revisedFromId) : null,
  ]);

  return (
    <div className="mx-auto grid w-full max-w-7xl min-w-0 gap-6">
      {!promptData || submissionId ? <div className="grid gap-4">
      <Link
        href="/gym/writing"
        className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-sm font-semibold text-ink-soft transition-colors duration-150 hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại Gym Writing
      </Link>

      <header className="page-intro">
        <p className="text-sm font-semibold text-accent">Gym / Writing</p>
        <h1 className="page-title">{promptData?.sourceTitle ?? promptData?.title ?? "Làm đề Writing"}</h1>
        {promptData?.level ? <p className="text-sm text-ink-soft">{promptData.level} · {promptData.formatLabel}</p> : null}
      </header>
      </div> : null}

      {!promptData ? (
        <section className="border-y border-line bg-paper p-4 sm:p-6">
          <div className="flex items-start gap-4">
            <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">Không tìm thấy đề bài</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Vui lòng chọn một đề viết từ <Link href="/gym/writing" className="text-accent-strong hover:underline">Gym Writing</Link>.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          <WritingGraderForm
            key={reviewId ? `${promptData.slug}:${submissionId ? "review" : "revise"}:${reviewId}` : promptData.slug}
            enabled={enabled}
            canSaveWithoutGrading={Boolean(rubric)}
            taskBasedGrading={Boolean(rubric) || taskBasedGrading}
            isAuthenticated={Boolean(user)}
            prompt={toPublicWritingPrompt(promptData)}
            quota={usage}
            initialReview={params.retry === "1" && !reviewId ? null : initialReview}
            initialUpgrades={upgrades}
            previousReview={previousReview}
            practiceWorkspace={!submissionId}
            startRevision={Boolean(revisionId && !submissionId)}
            submissionId={submissionId}
            readOnly={Boolean(submissionId)}
            draftKey={
              user && !submissionId ? deriveWritingDraftKey(user.id, revisionId ? `${promptData.slug}:revise:${revisionId}` : promptData.slug) : null
            }
          />
        </>
      )}
    </div>
  );
}
