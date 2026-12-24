import Link from "next/link";
import { hasTimedMock } from "@/lib/timed-mock/feature";
import { startContestAction, submitContestAction } from "@/app/contests/actions";
import { ContestWorkspace } from "@/components/contests/ContestWorkspace";
import { TimedContestForm } from "@/components/contests/TimedContestForm";
import { BuilderSection, ProblemSection } from "@/components/contests/ContestSections";
import { redirect } from "next/navigation";
import type { ContestAttempt } from "@prisma/client";
import { isContentAdminUser, requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import { getContestAttemptAccess } from "@/lib/security/access-grant";
import {
  ContestAttemptUnavailable, contestContentChangedMessage, contestDraftFields, contestQuestionVersion,
  expiredContestWithoutSnapshotMessage, findContestByIdOrSlug, getContestAvailability, getContestPlayableCounts,
  hasTimedContestSnapshot, loadContestAttempt, submitContestAttempt,
  type ContestWithProblems,
} from "@/lib/contests";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ContestStartPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(id)}/start`, query));
  const attemptId = typeof query.attempt === "string" ? query.attempt : "";
  const error = typeof query.error === "string" ? query.error : "";
  const isPreview = query.preview === "1" && isContentAdminUser(user);
  const lookup = await findContestByIdOrSlug(id, { adminPreview: isPreview });
  if (!lookup) redirect("/contests");
  if (hasTimedMock(lookup)) redirect(`/contests/${lookup.slug}/mock`);
  let contest: ContestWithProblems = lookup;

  let renderedAtMs = new Date().getTime();
  // Admin preview renders the candidate view without an attempt; nothing is saved.
  let attempt: ContestAttempt | null = null;
  let deadline: Date | null = null;
  let hasSnapshot = false;
  let version: string | null = null;
  if (!isPreview) {
    if (!attemptId) redirect(`/contests/${contest.slug}`);
    const access = await getContestAttemptAccess(user);
    const authorized = await loadContestAttempt(contest.id, attemptId, user.id, access, "resume");
    if (!authorized) redirect(`/contests/${contest.slug}`);
    ({ contest, attempt } = authorized);
    renderedAtMs = authorized.now.getTime();
    deadline = authorized.deadline;
    hasSnapshot = hasTimedContestSnapshot(attempt);
    version = contestQuestionVersion(contest);
    if (attempt.status === "IN_PROGRESS") {
      const expired = Boolean(deadline && deadline.getTime() <= renderedAtMs);
      if (!hasSnapshot && expired) return (
        <section className="surface grid gap-3 rounded-2xl p-6">
          <h1 className="text-2xl font-semibold">Lượt làm đã hết giờ</h1>
          <p className="text-sm text-ink-soft">{expiredContestWithoutSnapshotMessage}</p>
          <Link href={`/contests/${contest.slug}`} className="btn btn-primary justify-self-start">Quay lại trang đề</Link>
        </section>
      );
      if ((hasSnapshot && expired) || ((hasSnapshot || attempt.questionVersion) && attempt.questionVersion !== version)) {
        try {
          attempt = await submitContestAttempt(contest, attempt.id, user.id, {}, {}, { operation: "read" }, access);
        } catch (error) {
          if (error instanceof ContestAttemptUnavailable) redirect(`/contests/${contest.slug}`);
          throw error;
        }
      }
    }
    if (attempt.status === "CONTENT_CHANGED") {
      const canStart = getContestAvailability(contest).canStart && getContestPlayableCounts(contest).totalQuestions > 0;
      return (
        <section className="surface grid gap-3 rounded-2xl p-6">
          <h1 className="text-2xl font-semibold">Đề đã thay đổi</h1>
          <p className="text-sm text-ink-soft">{contestContentChangedMessage}</p>
          <div className="flex flex-wrap gap-3">
            {canStart ? (
              <form action={startContestAction}>
                <input type="hidden" name="contestId" value={contest.id} />
                <button type="submit" className="btn btn-primary">Bắt đầu lượt mới</button>
              </form>
            ) : null}
            <Link href={`/contests/${contest.slug}`} className="btn btn-ghost">Quay lại trang đề</Link>
          </div>
        </section>
      );
    }
    if (attempt.status !== "IN_PROGRESS") redirect(`/contests/${contest.slug}/result?attempt=${attempt.id}`);
    if (hasSnapshot && attempt.questionVersion !== version) redirect(`/contests/${contest.slug}/start?attempt=${attempt.id}`);
  }

  const counts = [
    ...contest.problems.map(({ problem }) => problem.questions.length),
    ...contest.sections.map((section) => section.questions.length),
  ];
  const offsets = [0];
  for (const count of counts) offsets.push(offsets[offsets.length - 1] + count);
  const sections = [
    ...contest.problems.map((contestProblem, index) => ({
      id: `problem-${contestProblem.id}`,
      title: contestProblem.problem.title,
      content: <ProblemSection contestProblem={contestProblem} problemIndex={index} questionOffset={offsets[index]} attemptId={attempt?.id} />,
    })),
    ...contest.sections.map((section, index) => ({
      id: `section-${section.id}`,
      title: section.title,
      content: <BuilderSection section={section} globalQuestionOffset={offsets[contest.problems.length + index]} attemptId={attempt?.id} />,
    })),
  ];

  if (attempt && hasSnapshot && deadline && version) {
    return <TimedContestForm title={contest.title} total={offsets.at(-1) ?? 0} sections={sections}
      contestId={contest.id} slug={contest.slug} attempt={attempt.id} version={version}
      deadline={deadline.getTime()} serverTime={renderedAtMs} fields={contestDraftFields(attempt.draftFields)}
      revision={attempt.draftRevision ?? 0} action={submitContestAction}>
      {error ? <p role="alert" className="bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
    </TimedContestForm>;
  }

  return <ContestWorkspace title={contest.title} contestId={contest.id}
    returnHref={attempt ? `/contests/${contest.slug}` : `/admin/contests-builder/${contest.id}/edit`}
    attempt={attempt ? { id: attempt.id, startedAt: attempt.startedAt.toISOString() } : undefined}
    durationMinutes={attempt && deadline ? (deadline.getTime() - attempt.startedAt.getTime()) / 60_000 : null}
    version={version} initialNowMs={renderedAtMs} error={error}
    total={offsets[offsets.length - 1]} sections={sections} submitAction={submitContestAction} />;
}
