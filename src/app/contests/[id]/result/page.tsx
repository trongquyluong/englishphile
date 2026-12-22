import Link from "next/link";
import { redirect } from "next/navigation";
import { ContestReviewWorkspace } from "@/components/contests/ContestReviewWorkspace";
import { buildContestReviewSections } from "@/lib/contest-review-presentation";
import { contestAttemptStatusLabels } from "@/lib/labels";
import { requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import {
  findContestByIdOrSlug,
} from "@/lib/contests";
import { getContestAvailabilityDecision } from "@/lib/security/contest-start-decision";
import {
  isFinalizedContestAttemptForResult,
  toLearnerContestResult,
} from "@/lib/dto/contest-attempt";
import { getContestListeningTranscriptReviews } from "@/lib/listening-transcript-review";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";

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
  const attempt = await prisma.contestAttempt.findFirst({
    where: {
      id: attemptId,
      contestId: contest.id,
      userId: user.id,
      status: { in: ["SUBMITTED", "LATE", "NEEDS_REVIEW"] },
      submittedAt: { not: null },
    },
  });
  if (!attempt) redirect(`/contests/${contest.slug}`);
  const result = toLearnerContestResult(attempt.answersJson);
  const submittedAt = attempt.submittedAt;
  if (!submittedAt || !isFinalizedContestAttemptForResult(attempt) || !result) redirect(`/contests/${contest.slug}`);
  // Only the versioned grading snapshot can establish a non-Listening result
  // while learner Listening is disabled.
  if (!isListeningLearnerEnabled() && (result.version !== 2 || result.containsListening !== false)) {
    return (
      <section className="surface rounded-2xl p-6">
        <h1 className="text-xl font-semibold">Kết quả hiện chưa khả dụng</h1>
        <p className="mt-2 text-sm text-ink-soft">Vui lòng quay lại sau để xem kết quả đã lưu.</p>
        <Link href="/contests" className="btn btn-sm btn-primary mt-4">Quay lại Contests</Link>
      </section>
    );
  }
  const listeningTranscripts = await getContestListeningTranscriptReviews({
    attemptId: attempt.id,
    contestId: contest.id,
    userId: user.id,
  });

  const canRetry = contest.contestType !== "LIVE_CONTEST" &&
    Boolean(contest.status) && getContestAvailabilityDecision(contest).canStart;
  const explanationsAvailable = contest.contestType === "PAST_EXAM" || contest.contestType === "PRACTICE_CONTEST" ||
    (contest.contestType === "LIVE_CONTEST" && (contest.status === "ENDED" || (contest.endsAt && contest.endsAt <= new Date())));
  const sections = buildContestReviewSections(contest, result, submittedAt, listeningTranscripts, Boolean(explanationsAvailable));

  return <ContestReviewWorkspace title={contest.title} slug={contest.slug}
    score={attempt.score ?? result.score} total={attempt.total ?? result.total}
    timeSpent={attempt.timeSpentSeconds} submittedAt={submittedAt.toLocaleString("vi-VN")}
    status={contestAttemptStatusLabels[attempt.status]}
    sections={sections} breakdown={result.sectionBreakdown} canRetry={canRetry} />;
}
