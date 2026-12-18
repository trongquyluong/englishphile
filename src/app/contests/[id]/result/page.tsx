import Link from "next/link";
import { hasTimedMock, openingContestSlug } from "@/lib/timed-mock/feature";
import { redirect } from "next/navigation";
import { ContestPersonalBestBadge } from "@/components/mastery/ContestPersonalBestBadge";
import { ListeningTranscriptCard } from "@/components/questions/ListeningTranscriptCard";
import { QuestionRootWord } from "@/components/questions/QuestionRootWord";
import { contestAttemptStatusLabels } from "@/lib/labels";
import { requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import {
  findContestByIdOrSlug,
} from "@/lib/contests";
import { learnerFeedbackForCorrectness } from "@/lib/dto/submission";
import {
  isFinalizedContestAttemptForResult,
  toLearnerContestResult,
} from "@/lib/dto/contest-attempt";
import { getContestListeningTranscriptReviews } from "@/lib/listening-transcript-review";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";
import { getContestPersonalBestForAttempt } from "@/lib/mastery/service";
import { hasLegacyContestTotal } from "@/lib/contest-card-score";
import { formatMockPoints } from "@/lib/timed-mock/paper";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function answerText(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

export default async function ContestResultPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(id)}/result`, query));
  // Historical attempt payloads predate immutable content classification.
  // Current contest contents cannot prove what an earlier attempt contained.
  if (!isListeningLearnerEnabled()) {
    return (
      <section className="page-intro bg-paper px-4 sm:px-6">
        <h1 className="text-xl font-semibold">Kết quả hiện chưa khả dụng</h1>
        <p className="mt-2 text-sm text-ink-soft">Vui lòng quay lại sau để xem kết quả đã lưu.</p>
        <Link href="/contests" className="btn btn-sm btn-primary mt-4">Quay lại Contests</Link>
      </section>
    );
  }
  const attemptId = typeof query.attempt === "string" ? query.attempt : "";
  const contest = await findContestByIdOrSlug(id);
  if (!contest || !attemptId) redirect("/contests");
  if (hasTimedMock(contest)) redirect(`/contests/${contest.slug}/mock`);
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
  if (!isFinalizedContestAttemptForResult(attempt) || (!result && !hasLegacyContestTotal(attempt))) redirect(`/contests/${contest.slug}`);
  const [listeningTranscripts, personalBest] = await Promise.all([
    result ? getContestListeningTranscriptReviews({ attemptId: attempt.id, contestId: contest.id, userId: user.id }) : [],
    result && attempt.status !== "NEEDS_REVIEW" ? getContestPersonalBestForAttempt(user.id, contest.id, attempt.id) : null,
  ]);

  return (
    <div className="grid gap-6">
      <section className="page-intro bg-paper px-4 sm:px-6">
        <p className="text-sm font-semibold text-accent">Kết quả contest</p>
        <h1 className="page-title">{contest.title}</h1>
        <div className="grid grid-cols-2 gap-4 border-t border-line pt-3 lg:grid-cols-4">
          <div className="min-w-0 border-b border-line px-1 py-3">
            <p className="text-sm text-ink-soft">Điểm</p>
            <p className="tabular-nums mt-1 font-serif text-4xl font-semibold text-accent-strong">{attempt.score === null || attempt.total === null ? "—" : `${formatMockPoints(attempt.score, 1)} / ${formatMockPoints(attempt.total, 1)}`}</p>
            {personalBest?.isNewRecord || personalBest?.isTiedBest ? (
              <div className="mt-2"><ContestPersonalBestBadge record={personalBest} /></div>
            ) : null}
          </div>
          <div className="min-w-0 border-b border-line px-1 py-3">
            <p className="text-sm text-ink-soft">Trạng thái</p>
            <p className="mt-1 font-semibold">{contestAttemptStatusLabels[attempt.status]}</p>
          </div>
          <div className="min-w-0 border-b border-line px-1 py-3">
            <p className="text-sm text-ink-soft">Thời gian</p>
            <p className="tabular-nums mt-1 font-semibold">{attempt.timeSpentSeconds ? `${Math.round(attempt.timeSpentSeconds / 60)} phút` : "—"}</p>
          </div>
          <div className="min-w-0 border-b border-line px-1 py-3">
            <p className="text-sm text-ink-soft">Nộp lúc</p>
            <p className="mt-1 font-semibold">{attempt.submittedAt?.toLocaleString("vi-VN") ?? "Chưa nộp"}</p>
          </div>
        </div>
      </section>

      {listeningTranscripts.length ? (
        <section aria-label="Transcript bài nghe" className="grid gap-3">
          {listeningTranscripts.map((transcript, index) => (
            <ListeningTranscriptCard
              key={`${transcript.partLabel ?? "listening"}-${index}`}
              {...transcript}
            />
          ))}
        </section>
      ) : null}

      <section className="min-w-0 border-t border-line pt-5">
        <h2 className="section-title">Điểm theo phần</h2>
        <div className="mt-4 grid gap-2">
          {result?.sectionBreakdown.map((section) => (
            <div key={section.section} className="grid gap-2 border-b border-line bg-panel p-3 text-sm sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <span className="font-semibold">{section.section}</span>
              <span className="tabular-nums text-ink-soft">{section.score}/{section.total}</span>
              <span className="text-ink-soft">{section.needsReview ? `${section.needsReview} câu chưa tính điểm` : "Đã chấm tự động"}</span>
            </div>
          ))}
          {!result?.sectionBreakdown.length ? <p className="min-w-0 border-b border-line px-1 py-3 text-sm text-ink-soft">Chưa có điểm theo phần.</p> : null}
        </div>
      </section>

      <section className="min-w-0 border-t border-line pt-5">
        <h2 className="section-title">Xem lại câu trả lời</h2>
        <div className="mt-4 grid gap-2">
          {result?.problems.map((problem) => {
            const correct = problem.results.filter((item) => item.isCorrect === true).length;
            const wrong = problem.results.filter((item) => item.isCorrect === false).length;
            const needsReview = problem.results.filter((item) => item.isCorrect === null).length;
            return (
              <div key={problem.problemId} className="min-w-0 border-y border-line bg-panel p-4 text-sm">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-semibold">{problem.title}</p>
                  <p className="text-ink-soft">{problem.section} · đúng {correct} · sai {wrong} · chưa tính điểm {needsReview}</p>
                </div>
                <div className="mt-3 grid gap-2">
                  {problem.results.map((item, index) => (
                    <div key={item.questionId} className="border-t border-line px-1 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">Câu {index + 1}</p>
                        <span className="rounded-md bg-panel px-2 py-1 text-xs font-semibold shadow-[var(--shadow-border)]">
                          {item.isCorrect === true ? "Đúng" : item.isCorrect === false ? "Sai" : "Chưa tính điểm"}
                        </span>
                      </div>
                      {item.prompt ? <p className="mt-2 leading-6 text-ink-soft">{item.prompt}</p> : null}
                      {item.type && item.prompt ? (
                        <QuestionRootWord question={{ type: item.type, prompt: item.prompt, rootWord: item.rootWord ?? null }} className="mt-2 bg-panel" />
                      ) : null}
                      <p className="mt-2 text-ink-soft">Bài làm: <span className="font-semibold text-foreground">{answerText(item.studentAnswer)}</span></p>
                      <p className="mt-1 text-ink-soft">{learnerFeedbackForCorrectness(item.isCorrect)}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {!result?.problems.length ? <p className="min-w-0 border-b border-line px-1 py-3 text-sm text-ink-soft">Chưa có dữ liệu bài luyện.</p> : null}

          {/* Section-based questions (standalone) */}
          {result?.sectionResults.map((section) => {
            const correct = section.results.filter((item) => item.isCorrect === true).length;
            const wrong = section.results.filter((item) => item.isCorrect === false).length;
            const needsReview = section.results.filter((item) => item.isCorrect === null).length;
            return (
              <div key={section.sectionId} className="min-w-0 border-y border-line bg-panel p-4 text-sm">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-semibold">{section.sectionTitle}</p>
                  <p className="text-ink-soft">đúng {correct} · sai {wrong} · chưa tính điểm {needsReview}</p>
                </div>
                <div className="mt-3 grid gap-2">
                  {section.results.map((item, index) => (
                    <div key={item.questionId} className="border-t border-line px-1 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">Câu {index + 1}</p>
                        <span className="rounded-md bg-panel px-2 py-1 text-xs font-semibold shadow-[var(--shadow-border)]">
                          {item.isCorrect === true ? "Đúng" : item.isCorrect === false ? "Sai" : "Chưa tính điểm"}
                        </span>
                      </div>
                      {item.prompt ? <p className="mt-2 leading-6 text-ink-soft">{item.prompt}</p> : null}
                      {item.type && item.prompt ? (
                        <QuestionRootWord question={{ type: item.type, prompt: item.prompt, rootWord: item.rootWord ?? null }} className="mt-2 bg-panel" />
                      ) : null}
                      <p className="mt-2 text-ink-soft">Bài làm: <span className="font-semibold text-foreground">{answerText(item.studentAnswer)}</span></p>
                      <p className="mt-1 text-ink-soft">{learnerFeedbackForCorrectness(item.isCorrect)}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {result?.sectionResults.length && !result.problems.length ? (
            <p className="min-w-0 border-b border-line px-1 py-3 text-sm text-ink-soft">Chưa có dữ liệu.</p>
          ) : null}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/contests" className="inline-flex min-h-10 items-center rounded-lg bg-panel-muted px-3 text-sm font-semibold">
          Quay lại Contests
        </Link>
        <Link href="/gym" className="btn btn-sm btn-primary">
          Vào Gym
        </Link>
        {contest.slug === openingContestSlug && contest.status === "ARCHIVED" ? (
          <Link href={`/contests/${contest.slug}`} className="btn btn-sm btn-secondary">
            Xem các lượt đã lưu
          </Link>
        ) : (
          <Link href={`/contests/${contest.slug}/leaderboard`} className="btn btn-sm btn-secondary">
            Leaderboard
          </Link>
        )}
      </div>
    </div>
  );
}
