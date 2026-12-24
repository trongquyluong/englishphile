import Link from "next/link";
import { notFound } from "next/navigation";
import { isWritingGraderEnabled, writingGraderV2Enabled } from "@/lib/ai/writing-grader";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import type { CurrentUser } from "@/lib/auth/session";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { getMockRevisionSource, getSavedMockRevision } from "@/lib/writing/mock-revision.server";
import { isWritingSubmissionId, mockWritingReviewHref } from "@/lib/writing/revision";
import { getWritingUpgrades } from "@/lib/writing/upgrades.server";
import { MockWritingRevisionForm } from "./MockWritingRevisionForm";
import { WritingRevisionComparison } from "./WritingRevision";
import { WritingPrompt } from "./WritingPrompt";
import { WritingUpgradesView } from "./WritingUpgrades";

export async function MockWritingRevisionPage({ user, slug, attemptId, questionId, from, submission }: {
  user: CurrentUser;
  slug: string;
  attemptId: string;
  questionId: string;
  from?: string;
  submission?: string;
}) {
  const input = { slug, attemptId, questionId };
  const source = await getMockRevisionSource(user.id, input);
  if (!source || (from && !isWritingSubmissionId(from)) || (submission && !isWritingSubmissionId(submission))) notFound();
  const saved = submission ? await getSavedMockRevision(user.id, source, submission) : null;
  if (submission && !saved) notFound();
  const parentId = saved ? saved.revisedFromId : from;
  const parent = parentId ? await getSavedMockRevision(user.id, source, parentId) : null;
  if (parentId && !parent) notFound();
  const before = parent?.score ?? source.original;
  const beforeFeedback = parent?.feedback ?? source.feedback;
  const feedback = saved?.feedback ?? beforeFeedback;
  const [upgrades, latest] = await Promise.all([
    getWritingUpgrades(user.id, feedback),
    !saved && !parent ? getSavedMockRevision(user.id, source) : null,
  ]);
  const enabled = isWritingGraderEnabled(isContentAdminIdentity(user)) && writingGraderV2Enabled();
  const review = mockWritingReviewHref(slug, attemptId, { task: questionId });

  return <div className="mx-auto grid w-full min-w-0 max-w-3xl gap-4">
    <Link href={review} prefetch={false} className="justify-self-start text-sm font-semibold text-accent-strong underline">Về nhận xét bài thi</Link>
    <header className="page-intro">
      <h1 className="page-title">{saved ? "Kết quả bản viết lại" : "Viết lại bài thi"}</h1>
      <p className="mt-2 text-sm text-ink-soft">Bản viết lại được chấm riêng theo tiêu chí của bài thi.</p>
    </header>
    <details className="rounded-xl border border-line bg-panel p-3 sm:p-4">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Đề bài đã làm</summary>
      <WritingPrompt text={source.task.selectedPrompt} />
    </details>
    {saved ? <>
      <WritingRevisionComparison before={before} after={saved.score} />
      <section className="grid gap-2 text-sm leading-relaxed">
        <h2 className="font-semibold">Nhận xét bản viết lại</h2>
        <p>{feedback.summary}</p>
        {feedback.revisionPlan.length ? <ul className="list-disc space-y-1 pl-5">
          {feedback.revisionPlan.map((step, index) => <li key={index}>{step}</li>)}
        </ul> : null}
        <WritingUpgradesView upgrades={upgrades} />
      </section>
      {enabled ? <Link className="btn btn-secondary justify-self-start" prefetch={false}
        href={mockWritingReviewHref(slug, attemptId, { revise: questionId, fromRevision: saved.id })}>Viết lại từ bản này</Link> : null}
    </> : <>
      {latest ? <Link className="justify-self-start text-sm font-semibold text-accent-strong underline" prefetch={false}
        href={mockWritingReviewHref(slug, attemptId, { revise: questionId, writingSubmission: latest.id })}>Xem bản viết lại gần nhất</Link> : null}
      <MockWritingRevisionForm key={parentId ?? questionId} source={input} revisedFromId={parentId}
        originalText={before.essayText} issues={beforeFeedback.revisionPlan.length ? beforeFeedback.revisionPlan : [beforeFeedback.summary]}
        upgrades={upgrades} draftKey={deriveWritingDraftKey(user.id, source.storageSlug + ":" + (parentId ?? "original"))}
        minimum={Math.min(source.task.description.length?.min ?? 80, 80)} enabled={enabled} />
    </>}
  </div>;
}
