import Link from "next/link";
import { hasTimedMock } from "@/lib/timed-mock/feature";
import { redirect } from "next/navigation";
import { ContestReviewWorkspace } from "@/components/contests/ContestReviewWorkspace";
import { buildContestReviewSections } from "@/lib/contest-review-presentation";
import { ContestPersonalBestBadge } from "@/components/mastery/ContestPersonalBestBadge";
import { contestAttemptStatusLabels } from "@/lib/labels";
import { requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import {
  findContestByIdOrSlug, loadContestAttempt,
} from "@/lib/contests";
import { getContestAvailabilityDecision } from "@/lib/security/contest-start-decision";
import {
  isFinalizedContestAttemptForResult,
  toLearnerContestResult,
} from "@/lib/dto/contest-attempt";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { getContestAttemptAccess } from "@/lib/security/access-grant";
import { getContestPersonalBestForAttempt } from "@/lib/mastery/service";
import { hasLegacyContestTotal } from "@/lib/contest-card-score";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ContestResultPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(id)}/result`, query));
  const attemptId = typeof query.attempt === "string" ? query.attempt : "";
  const contest = await findContestByIdOrSlug(id);
  if (!contest || !attemptId) redirect("/contests");
  if (hasTimedMock(contest)) redirect(`/contests/${contest.slug}/mock`);
  const authorized = await loadContestAttempt(contest.id, attemptId, user.id, await getContestAttemptAccess(user), "review");
  if (!authorized) redirect(`/contests/${contest.slug}`);
  const { contest: reviewedContest, attempt, transcripts: listeningTranscripts } = authorized;
  const result = toLearnerContestResult(attempt.answersJson);
  const submittedAt = attempt.submittedAt;
  if (!submittedAt || !isFinalizedContestAttemptForResult(attempt) || (!result && !hasLegacyContestTotal(attempt))) redirect(`/contests/${contest.slug}`);
  // Only the versioned grading snapshot can establish a non-Listening result
  // while learner Listening is disabled.
  if (!isListeningLearnerEnabled() && (result?.version !== 2 || result.containsListening !== false)) {
    return (
      <section className="surface rounded-2xl p-6">
        <h1 className="text-xl font-semibold">Kết quả hiện chưa khả dụng</h1>
        <p className="mt-2 text-sm text-ink-soft">Vui lòng quay lại sau để xem kết quả đã lưu.</p>
        <Link href="/contests" className="btn btn-sm btn-primary mt-4">Quay lại Contests</Link>
      </section>
    );
  }


  const canRetry = contest.contestType !== "LIVE_CONTEST" &&
    Boolean(contest.status) && getContestAvailabilityDecision(contest).canStart;
  const explanationsAvailable = contest.contestType === "PAST_EXAM" || contest.contestType === "PRACTICE_CONTEST" ||
    (contest.contestType === "LIVE_CONTEST" && (contest.status === "ENDED" || (contest.endsAt && contest.endsAt <= new Date())));
  const sections = result ? buildContestReviewSections(reviewedContest ?? contest, result, submittedAt, listeningTranscripts, Boolean(explanationsAvailable)) : [];
  const personalBest = result && attempt.status !== "NEEDS_REVIEW"
    ? await getContestPersonalBestForAttempt(user.id, contest.id, attempt.id) : null;

  return <ContestReviewWorkspace title={contest.title} slug={contest.slug} attemptId={attempt.id}
    score={attempt.score ?? result?.score ?? 0} total={attempt.total ?? result?.total ?? 0}
    timeSpent={attempt.timeSpentSeconds} submittedAt={submittedAt.toLocaleString("vi-VN")}
    status={contestAttemptStatusLabels[attempt.status]}
    sections={sections} breakdown={result?.sectionBreakdown ?? []} canRetry={canRetry}
    leaderboard={contest.visibility === "PUBLIC" && contest.status !== "ARCHIVED"}
    badge={personalBest?.isNewRecord || personalBest?.isTiedBest ? <ContestPersonalBestBadge record={personalBest} /> : null} />;
}
