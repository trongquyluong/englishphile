import { openingContestSlug } from "@/lib/timed-mock/feature";
import Link from "next/link";
import type { ContentStatus } from "@prisma/client";
import {
  ArrowRight,
  BarChart3,
  BookOpenText,
  Dumbbell,
  FileArchive,
  Target,
  Trophy,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { DashboardStats } from "@/components/dashboard/DashboardStats";
import { DailyChallengeCard } from "@/components/daily-challenge/DailyChallengeCard";
import { StreakCard } from "@/components/streak/StreakCard";
import { PersonalBestsRow } from "@/components/mastery/PersonalBestsRow";
import { SkillMasteryGrid } from "@/components/mastery/SkillMasteryGrid";
import { VocabularyDueReminder } from "@/components/vocabulary/VocabularyDueReminder";
import { WeaknessDashboardLink } from "@/components/mistakes/WeaknessDashboardLink";
import { ResultCards } from "@/components/diagnostic-v2/ResultCards";
import { HistoryUnavailable } from "@/components/analytics/HistoryUnavailable";
import { Sidebar } from "@/components/layout/Sidebar";
import { ContentStatusBadge, DifficultyBadge, SkillBadge } from "@/components/ui/Badges";
import { isContentAdminUser, requireUser } from "@/lib/auth/session";
import { getRecommendedProblemsForStudent } from "@/lib/analytics/recommendations";
import { getRecentStudentSubmissions, getStudentSkillStats } from "@/lib/analytics/student";
import {
  getActiveLearningRecommendations,
  getLatestDiagnosticAttempt,
  getLatestFinishedDiagnosticAttempt,
} from "@/lib/diagnostic";
import { submissionHistorySummary, submissionStatusLabels } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { getUserStreakSummary } from "@/lib/streak/service";
import { getUserMasterySummary } from "@/lib/mastery/service";
import { getUserVocabularySummary } from "@/lib/vocabulary/progress-service";
import { getDailyChallengeSummary } from "@/lib/daily-challenge/service";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { getWeaknessSummary } from "@/lib/diagnostics/weakness.server";

type LifecycleCard = [string, number, ContentStatus];

const modeCards = [
  { title: "Gym", href: "/gym", icon: Dumbbell },
  { title: "Contests", href: "/contests", icon: Trophy },
  { title: "Wiki", href: "/wiki", icon: BookOpenText },
  { title: "Hồ sơ", href: "/profile", icon: UserRound },
];

function accuracyText(correct: number, total: number) {
  return total ? `${Math.round((correct / total) * 100)}%` : "—";
}

export default async function DashboardPage() {
  const user = await requireUser();
  const canManageContent = isContentAdminUser(user);
  const showV2 = !canManageContent && pilotLearnerAllowed(user.id);
  const retention = Promise.all([
    getUserStreakSummary(user.id),
    getUserVocabularySummary(user.id).catch(() => null),
    getDailyChallengeSummary(user.id).catch(() => null),
  ]);

  // Historic submissions and recommendation inputs have no immutable content
  // provenance. Do not expose them while Listening delivery is disabled.
  if (!canManageContent && !isListeningLearnerEnabled()) {
    const [streak, vocabulary, challenge] = await retention;
    return <>
      <HistoryUnavailable showNavigation />
      <div className="mt-6 grid min-w-0 gap-4">
        <WeaknessDashboardLink />
        <DailyChallengeCard initial={challenge} key={challenge?.serverNow} />
        <VocabularyDueReminder userId={user.id} initialCount={vocabulary?.dueCount ?? 0} />
        <StreakCard summary={streak} weeks={16} />
        {streak || vocabulary ? <PersonalBestsRow bests={{
          bestContestRatio: null,
          longestStreak: streak?.longestStreak ?? 0,
          totalActiveDays: streak?.totalActiveDays ?? 0,
          weeklyGoalsHit: streak?.weeklyGoal.weeklyGoalsHit ?? 0,
          masteredVocabulary: vocabulary?.masteredCount ?? 0,
        }} /> : null}
      </div>
      {showV2 ? <ResultCards userId={user.id} compact /> : null}
    </>;
  }

  const [
    statuses,
    recentSubmissions,
    answerStats,
    skillStats,
    fallbackRecommendations,
    diagnostic,
    finishedDiagnostic,
    profileRecommendations,
    [streak, vocabulary, challenge],
    mastery,
    weakness,
  ] = await Promise.all([
    prisma.userProblemStatus.findMany({ where: { userId: user.id }, select: { attempts: true, status: true } }),
    canManageContent ? Promise.resolve([]) : getRecentStudentSubmissions(user.id, 5),
    prisma.submissionAnswer.findMany({
      where: { submission: { userId: user.id }, isCorrect: { not: null } },
      select: { isCorrect: true },
    }),
    canManageContent ? Promise.resolve([]) : getStudentSkillStats(user.id),
    canManageContent ? Promise.resolve([]) : getRecommendedProblemsForStudent(user.id, 6),
    canManageContent ? Promise.resolve(null) : getLatestDiagnosticAttempt(user.id),
    canManageContent ? Promise.resolve(null) : getLatestFinishedDiagnosticAttempt(user.id),
    canManageContent ? Promise.resolve([]) : getActiveLearningRecommendations(user.id, 6),
    retention,
    canManageContent ? null : getUserMasterySummary(user.id),
    canManageContent ? null : getWeaknessSummary(user.id).catch(() => null),
  ]);

  const diagnosticCompleted = Boolean(finishedDiagnostic);
  const diagnosticInProgress = diagnostic?.status === "IN_PROGRESS";

  const attempted = statuses.reduce((sum, item) => sum + item.attempts, 0);
  const solved = statuses.filter((item) => item.status === "SOLVED").length;
  const wrongCount = statuses.filter((item) => item.status === "WRONG").length;
  const correct = answerStats.filter((item) => item.isCorrect).length;
  const accuracy = accuracyText(correct, answerStats.length);
  const weakestSkill = skillStats
    .filter((skill) => skill.attempted > 0)
    .sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1))[0];

  const profileProblemIds = new Set(profileRecommendations.map((item) => item.problemId).filter(Boolean));
  const todayRecommendations = [
    ...profileRecommendations
      .filter((item) => item.problem)
      .map((item) => ({ ...item.problem!, reason: item.reason })),
    ...fallbackRecommendations.filter((problem) => !profileProblemIds.has(problem.id)),
  ].slice(0, 4);

  if (canManageContent) {
    const [
      lifecycleCounts,
      contentPacks,
      recentImports,
      betaStats,
      activeContests,
      duplicateSkips,
    ] = await Promise.all([
      Promise.all([
        prisma.problem.count({ where: { contentStatus: "NEEDS_REVIEW" } }),
        prisma.problem.count({ where: { contentStatus: "DRAFT" } }),
        prisma.problem.count({ where: { contentStatus: "PUBLISHED" } }),
        prisma.problem.count({ where: { contentStatus: "ARCHIVED" } }),
      ]),
      prisma.contentPack.count(),
      prisma.importBatch.findMany({
        include: { sourceCollection: true, contentPack: true },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      Promise.all([
        prisma.user.count(),
        prisma.diagnosticAttempt.count({ where: { status: { in: ["COMPLETED", "NEEDS_REVIEW"] } } }),
        prisma.importBatch.count(),
      ]),
      prisma.contest.count({ where: { status: { in: ["SCHEDULED", "LIVE"] }, visibility: "PUBLIC", slug: { not: openingContestSlug } } }),
      prisma.importBatch.findMany({ select: { summary: true }, take: 100 }),
    ]);

    const duplicateSkipTotal = duplicateSkips.reduce((sum, batch) => {
      const summary = batch.summary && typeof batch.summary === "object" ? (batch.summary as Record<string, unknown>) : {};
      return (
        sum +
        Number(summary.duplicatesSkipped ?? 0) +
        Number(summary.exactDuplicatesSkipped ?? 0) +
        Number(summary.highSimilarityDuplicatesSkipped ?? 0)
      );
    }, 0);

    return (
      <div className="grid gap-6">
        <section className="page-intro">
          <p className="text-sm font-semibold text-accent">Quản trị</p>
          <h1 className="page-title">Chào {user.displayName}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-ink-soft">
            Khu vực quản trị tập trung vào import gói dữ liệu, QA, review nội dung và contests.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/admin/import" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-foreground px-3 text-sm font-semibold text-background">
              <FileArchive className="size-4" aria-hidden="true" />
              Import gói dữ liệu
            </Link>
            <Link href="/admin/content-qa" className="inline-flex min-h-10 items-center rounded-lg bg-panel-muted px-3 text-sm font-semibold">
              Kiểm tra chất lượng
            </Link>
            <Link href="/admin/contests-builder" className="inline-flex min-h-10 items-center rounded-lg bg-panel-muted px-3 text-sm font-semibold">
              Contests
            </Link>
          </div>
        </section>

        <DailyChallengeCard initial={challenge} key={challenge?.serverNow} />
        <VocabularyDueReminder userId={user.id} initialCount={vocabulary?.dueCount ?? 0} />
        <StreakCard summary={streak} weeks={16} />

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {([
            ["Cần duyệt", lifecycleCounts[0], "NEEDS_REVIEW" as const],
            ["Bản nháp", lifecycleCounts[1], "DRAFT" as const],
            ["Đã xuất bản", lifecycleCounts[2], "PUBLISHED" as const],
            ["Đã lưu trữ", lifecycleCounts[3], "ARCHIVED" as const],
          ] satisfies LifecycleCard[]).map(([label, value, status]) => (
            <div key={label} className="surface rounded-2xl p-4">
              <ContentStatusBadge status={status} />
              <p className="mt-3 text-sm text-ink-soft">{label}</p>
              <p className="tabular-nums mt-2 text-2xl font-semibold">{value}</p>
            </div>
          ))}
          <div className="surface rounded-2xl p-4">
            <p className="text-sm text-ink-soft">Gói dữ liệu</p>
            <p className="tabular-nums mt-2 text-2xl font-semibold">{contentPacks}</p>
            <p className="mt-1 text-xs text-ink-soft">Kho nội dung dùng chung cho toàn bộ quản trị viên.</p>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {[
            ["Tổng user", betaStats[0]],
            ["Đã làm diagnostic", betaStats[1]],
            ["Problem đã publish", lifecycleCounts[2]],
            ["Cần review", lifecycleCounts[0]],
            ["Contest đang mở", activeContests],
            ["Duplicate đã chặn", duplicateSkipTotal],
          ].map(([label, value]) => (
            <div key={label} className="surface rounded-2xl p-4">
              <p className="text-sm text-ink-soft">{label}</p>
              <p className="tabular-nums mt-2 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </section>

        <section className="min-w-0 border-t border-line pt-4">
          <h2 className="text-lg font-semibold">Import gần đây</h2>
          <div className="mt-4 grid gap-2">
            {recentImports.map((batch) => (
              <Link key={batch.id} href={batch.contentPack ? `/admin/content-packs/${batch.contentPack.id}` : "/admin/import"} className="rounded-xl bg-panel px-3 py-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
                <span className="font-semibold">{batch.contentPack?.name ?? batch.sourceCollection?.name ?? batch.importType}</span>
                <span className="text-ink-soft"> · {batch.createdAt.toLocaleString("vi-VN")}</span>
              </Link>
            ))}
            {!recentImports.length ? <p className="rounded-xl bg-panel-muted p-4 text-sm text-ink-soft">Chưa có import batch.</p> : null}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <Sidebar showDiagnosticLink={showV2 || !diagnosticCompleted} />
      <div className="grid gap-6">
        <section className="page-intro">
          <h1 className="page-title">Chào {user.displayName}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-foreground/90">
            {diagnosticCompleted
              ? "Vào Gym để luyện kỹ năng theo gợi ý, ôn lại câu sai và thử Contests khi muốn kiểm tra sức bền."
              : "Bắt đầu bằng bài kiểm tra đầu vào, nhận gợi ý theo điểm yếu, vào Gym để luyện kỹ năng và thử Contests khi muốn kiểm tra sức bền."}
          </p>
        </section>

        <WeaknessDashboardLink weakest={weakness?.weakestBucket} />
        <DailyChallengeCard initial={challenge} key={challenge?.serverNow} />
        <VocabularyDueReminder userId={user.id} initialCount={vocabulary?.dueCount ?? 0} />
        <StreakCard summary={streak} weeks={16} />
        {mastery ? <>
          <PersonalBestsRow bests={{
            ...mastery.personalBests,
            longestStreak: streak?.longestStreak ?? mastery.personalBests.longestStreak,
            totalActiveDays: streak?.totalActiveDays ?? mastery.personalBests.totalActiveDays,
            weeklyGoalsHit: streak?.weeklyGoal.weeklyGoalsHit ?? mastery.personalBests.weeklyGoalsHit,
          }} />
          <SkillMasteryGrid skills={mastery.skills} compact />
        </> : null}

        {showV2 ? (
          <section className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold">Bài đánh giá năng lực</h2>
              <Link href="/diagnostic" className="btn btn-secondary">Mở bài đánh giá</Link>
            </div>
            <ResultCards userId={user.id} compact />
            <Link href="/diagnostic?version=1" className="text-sm font-semibold text-accent underline">Mở bài đầu vào · Phiên bản cũ</Link>
          </section>
        ) : diagnosticCompleted && finishedDiagnostic ? (
          <section className="min-w-0 border-t border-line pt-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <Link className="text-sm font-semibold text-accent underline" href={`/diagnostic/result?attempt=${finishedDiagnostic.id}`}>Kết quả đầu vào · Phiên bản cũ</Link>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Tiếp tục luyện trong Gym</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">
                  Kết quả bài kiểm tra đầu vào đang được dùng để gợi ý bài luyện phù hợp với bạn.
                </p>
              </div>
              <Link href="/gym" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-foreground px-3 text-sm font-semibold text-background">
                <Dumbbell className="size-4" aria-hidden="true" />
                Vào Gym luyện tập
              </Link>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-panel-muted p-4">
                <p className="text-sm font-medium text-ink-soft">Mức luyện tập</p>
                <p className="mt-2 text-xl font-semibold">{finishedDiagnostic.estimatedLevel ?? "—"}</p>
              </div>
              <div className="rounded-xl bg-panel-muted p-4">
                <p className="text-sm font-medium text-ink-soft">Điểm</p>
                <p className="tabular-nums mt-2 text-xl font-semibold">
                  {finishedDiagnostic.score ?? "—"}/{finishedDiagnostic.total ?? "—"}
                </p>
              </div>
              <div className="rounded-xl bg-panel-muted p-4">
                <p className="text-sm font-medium text-ink-soft">Ngày làm</p>
                <p className="mt-2 text-sm font-semibold">
                  {finishedDiagnostic.completedAt?.toLocaleDateString("vi-VN") ?? "—"}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section className="min-w-0 border-t border-line pt-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm font-semibold text-accent">Kiểm tra trình độ</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                  {diagnosticInProgress ? "Làm tiếp bài kiểm tra đầu vào" : "Làm bài kiểm tra đầu vào"}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">
                  {diagnosticInProgress
                    ? "Bạn đang làm dở bài kiểm tra. Hoàn thành để nhận gợi ý bài luyện phù hợp."
                    : "Englishphile sẽ ước lượng trình độ và gợi ý bài luyện phù hợp."}
                </p>
              </div>
              <Link
                href={diagnosticInProgress ? "/diagnostic/start" : "/diagnostic"}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-foreground px-3 text-sm font-semibold text-background"
              >
                <Target className="size-4" aria-hidden="true" />
                {diagnosticInProgress ? "Làm tiếp bài kiểm tra" : "Làm bài kiểm tra đầu vào"}
              </Link>
            </div>
          </section>
        )}

        <section className="min-w-0 border-t border-line pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Bài nên luyện hôm nay</h2>
              <p className="mt-1 text-sm text-ink-soft">Gợi ý dựa trên diagnostic, kỹ năng yếu, topic yếu và lỗi sai gần đây.</p>
            </div>
            <Link href="/recommendations" className="text-sm font-semibold text-accent-strong">Xem tất cả</Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {todayRecommendations.map((problem) => (
              <Link key={problem.id} href={`/problems/${problem.slug}`} className="grid gap-3 rounded-xl bg-panel p-4 shadow-[inset_0_0_0_1px_var(--line)] transition-[box-shadow,transform] duration-150 ease-out hover:shadow-[var(--shadow-border-hover)]">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold text-balance">{problem.title}</h3>
                  <ArrowRight className="size-4 text-ink-soft" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <SkillBadge skill={problem.skillType} />
                  <DifficultyBadge difficulty={problem.difficulty} />
                </div>
                <p className="text-sm text-ink-soft">{problem.reason}</p>
              </Link>
            ))}
            {!todayRecommendations.length ? (
              <p className="rounded-xl bg-panel-muted p-4 text-sm text-ink-soft">
                {diagnosticCompleted
                  ? "Chưa có gợi ý mới. Hãy luyện một bài trong Gym để hệ thống hiểu bạn hơn."
                  : "Chưa có gợi ý. Hãy làm bài kiểm tra đầu vào để bắt đầu."}
              </p>
            ) : null}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Đi tiếp ở đâu?</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {modeCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link key={card.href} href={card.href} className="surface surface-hover rounded-2xl p-3.5 sm:p-5">
                  <Icon className="size-5 text-accent" aria-hidden="true" />
                  <h3 className="mt-4 font-semibold">{card.title}</h3>
                </Link>
              );
            })}
          </div>
        </section>

        <DashboardStats
          stats={[
            { label: "Problems attempted", value: attempted },
            { label: "Problems solved", value: solved },
            { label: "Độ chính xác", value: accuracy },
            { label: "Câu đang sai", value: wrongCount },
            { label: "Kỹ năng yếu nhất", value: weakestSkill?.label ?? "—", hint: weakestSkill ? weakestSkill.statusLabel : "Chưa đủ dữ liệu" },
          ]}
        />

        <section className="min-w-0 border-t border-line pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Tiến độ gần đây</h2>
              <p className="mt-1 text-sm text-ink-soft">Các submission mới nhất và trạng thái chấm.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/analytics" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-panel-muted px-3 text-sm font-semibold">
                <BarChart3 className="size-4" aria-hidden="true" />
                Thống kê
              </Link>
              <Link href="/wrong-questions" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-panel-muted px-3 text-sm font-semibold">
                <TriangleAlert className="size-4" aria-hidden="true" />
                Lỗi sai
              </Link>
            </div>
          </div>
          <div className="mt-4 grid gap-2">
            {recentSubmissions.map((submission) => (
              <Link
                key={submission.id}
                href={`/submissions/${encodeURIComponent(submission.id)}`}
                className="rounded-xl bg-panel px-3 py-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]"
              >
                <span className="font-semibold">{submission.problem?.title ?? "Bài luyện đã nộp"}</span>
                <span className="text-ink-soft">
                  {" "}· {submissionHistorySummary(submissionStatusLabels[submission.status], submission.mode, submission.score, submission.total)}
                </span>
              </Link>
            ))}
            {!recentSubmissions.length ? (
              <p className="rounded-xl bg-panel-muted p-4 text-sm text-ink-soft">
                {diagnosticCompleted
                  ? "Chưa có submission. Hãy bắt đầu bằng một bài trong Gym."
                  : "Chưa có submission. Hãy bắt đầu bằng bài kiểm tra đầu vào hoặc một bài ngắn."}
              </p>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
