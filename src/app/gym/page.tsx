import Link from "next/link";
import { PracticeEntryLink } from "@/components/gym/PracticeEntryLink";
import { DailyChallengeCard } from "@/components/daily-challenge/DailyChallengeCard";
import { publicMetadata } from "@/lib/site-indexing";
import { ArrowRight, BarChart3, BookOpen, Dumbbell, Headphones, PenTool, Target } from "lucide-react";
import { ResultCards } from "@/components/diagnostic-v2/ResultCards";
import { DifficultyBadge } from "@/components/ui/Badges";
import { AccuracyBar, LearnerCard } from "@/components/ui/LearnerCard";
import { getCurrentUser } from "@/lib/auth/session";
import { getDailyChallengeSummary } from "@/lib/daily-challenge/service";
import { getRecommendedProblemsForStudent } from "@/lib/analytics/recommendations";
import { getStudentSkillStats } from "@/lib/analytics/student";
import {
  getActiveLearningRecommendations,
  getLatestDiagnosticAttempt,
  hasCompletedDiagnostic,
} from "@/lib/diagnostic";
import { difficultyLabels } from "@/lib/labels";
import { formatProblemDisplayTitle, getProblemDisplayTypeLabel } from "@/lib/problems/presentation";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";

export const metadata = publicMetadata("/gym", "Gym", "Gym là trung tâm luyện Reading, Writing, Listening và Use of English theo trình độ cá nhân.");

const gymCards = [
  {
    title: "Reading",
    href: "/gym/reading",
    icon: BookOpen,
    detail: "Luyện tìm ý chính, suy luận và đối chiếu chi tiết.",
  },
  {
    title: "Writing",
    href: "/gym/writing",
    icon: PenTool,
    detail: "Luyện theo đề hoặc nhận nhận xét cho bài viết.",
  },
  {
    title: "Listening",
    href: "/gym/listening",
    icon: Headphones,
    detail: "Xem lời thoại sau khi nộp bài.",
  },
  {
    title: "Use of English",
    href: "/gym/use-of-english",
    icon: Dumbbell,
    detail: "Chọn dạng bài ngữ pháp và từ vựng.",
  },
];

export default async function GymPage() {
  const user = await getCurrentUser();
  const challenge = await getDailyChallengeSummary(user?.id).catch(() => null);
  const listeningEnabled = isListeningLearnerEnabled();
  const activeRetired = user ? await prisma.timedPracticeAttempt.findMany({
    where: {
      userId: user.id, closedAt: null, deadline: { gt: new Date() },
      problem: { contentStatus: "PUBLISHED", gymRetirementReason: { not: null }, ...(!listeningEnabled ? { skillType: { not: "LISTENING" } } : {}) },
    },
    take: 6, orderBy: { deadline: "asc" },
    select: { id: true, problem: { select: { slug: true, title: true } } },
  }) : [];
  const resumeRetired = activeRetired.length ? (
    <section aria-label="Bài đang làm" className="grid gap-2 rounded-xl border border-line bg-panel p-4">
      <h2 className="font-semibold">Bài đang làm</h2>
      {activeRetired.map(attempt => <PracticeEntryLink key={attempt.id} href={"/problems/" + encodeURIComponent(attempt.problem.slug)}
        className="min-h-11 text-sm font-semibold text-accent-strong hover:underline">Tiếp tục {attempt.problem.title}</PracticeEntryLink>)}
    </section>
  ) : null;
  const pilotResults = user && pilotLearnerAllowed(user.id) ? (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Bài đánh giá năng lực</h2>
        <Link href="/diagnostic" className="btn btn-secondary">Mở bài đánh giá</Link>
      </div>
      <ResultCards userId={user.id} compact />
    </section>
  ) : null;
  if (!listeningEnabled) {
    return (
      <div data-seasonal-page className="grid gap-6">
        <section className="page-intro">
          <h1 className="page-title">Gym</h1>
          <p className="mt-3 text-sm text-ink-soft">Gợi ý và tiến độ cá nhân tạm thời không khả dụng. Bạn vẫn có thể chọn kỹ năng để luyện tập.</p>
          <Link href={user ? "/practice/adaptive" : "/auth/sign-in"} className="btn btn-secondary mt-4">Tạo buổi luyện theo mục tiêu</Link>
        </section>
        <DailyChallengeCard initial={challenge} key={challenge?.serverNow} compact />
        {resumeRetired}
        {pilotResults}
        <section id="kho-gym" aria-label="Kho luyện tập Gym" className="ruled-list grid scroll-mt-4 gap-0">
          {gymCards.filter((card) => card.href !== "/gym/listening").map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.href} href={card.href} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-2 py-4 hover:bg-panel-muted sm:px-4">
                <Icon className="size-5 text-accent" aria-hidden="true" />
                <div><h2 className="font-serif text-xl leading-tight font-semibold">{card.title}</h2>
                {card.detail ? <p className="mt-1 text-sm leading-6 text-ink-soft">{card.detail}</p> : null}</div>
              <ArrowRight className="size-4 text-accent" aria-hidden="true" />
              </Link>
            );
          })}
        </section>
      </div>
    );
  }
  const [diagnostic, diagnosticCompleted, profileRecommendations, fallbackRecommendations, skillStats, recentSubmissions, wrongCount] = user
    ? await Promise.all([
        getLatestDiagnosticAttempt(user.id),
        hasCompletedDiagnostic(user.id),
        getActiveLearningRecommendations(user.id, 4),
        getRecommendedProblemsForStudent(user.id, 4),
        getStudentSkillStats(user.id),
        prisma.submission.findMany({
          where: { userId: user.id },
          include: { problem: true },
          orderBy: { createdAt: "desc" },
          take: 3,
        }),
        prisma.userProblemStatus.count({ where: { userId: user.id, status: "WRONG" } }),
      ])
    : [null, false, [], [], [], [], 0] as const;

  const diagnosticInProgress = diagnostic?.status === "IN_PROGRESS";

  const publishedProfileRecommendations = profileRecommendations.filter(
    (item) => item.problem && item.problem.contentStatus === "PUBLISHED",
  );
  const profileProblemIds = new Set(publishedProfileRecommendations.map((item) => item.problem!.id));
  const recommendations = [
    ...publishedProfileRecommendations.map((item) => ({ ...item.problem!, reason: item.reason })),
    ...fallbackRecommendations.filter((problem) => !profileProblemIds.has(problem.id)),
  ].slice(0, 4);
  const featuredRecommendation = recommendations[0] ?? null;
  const secondaryRecommendations = featuredRecommendation ? recommendations.slice(1) : [];
  const weakestSkill = skillStats.filter((skill) => skill.attempted > 0).sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1))[0];

  return (
    <div data-seasonal-page className="grid gap-6">
      <section
        className={`border-y border-line bg-paper p-5 sm:p-8 ${
          featuredRecommendation ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,0.85fr)] lg:items-center lg:gap-8" : ""
        }`}
      >
        <div>
          <h1 className="page-title max-w-4xl">
            {featuredRecommendation
              ? "Hôm nay nên luyện gì?"
              : "Luyện kỹ năng theo trình độ hiện tại"}
          </h1>
          <div className="mt-5 flex flex-wrap gap-3">
            {!featuredRecommendation ? (
              user ? (
                diagnosticCompleted ? (
                  <Link href="/gym/use-of-english" className="btn btn-primary rounded-lg">
                    Luyện Use of English
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <Link href={diagnosticInProgress ? "/diagnostic/start" : "/diagnostic"} className="btn btn-primary rounded-lg">
                    <Target className="size-4" aria-hidden="true" />
                    {diagnosticInProgress ? "Làm tiếp bài kiểm tra đầu vào" : "Làm bài kiểm tra đầu vào"}
                  </Link>
                )
              ) : (
                <Link href="/auth/sign-up" className="btn btn-primary rounded-lg">
                  Bắt đầu miễn phí
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              )
            ) : null}
            <Link href="#kho-gym" className="btn btn-secondary rounded-lg">
              Mở kho bài tập
            </Link>
            <Link href={user ? "/practice/adaptive" : "/auth/sign-in"} className="btn btn-ghost rounded-lg">
              Buổi luyện theo mục tiêu
            </Link>
            {user ? (
              <Link href="/wrong-questions" className="btn btn-ghost rounded-lg">
                Ôn lại câu sai
              </Link>
            ) : null}
          </div>
        </div>

        {featuredRecommendation ? (
          <aside
            aria-label="Bài gợi ý"
            className="index-filter p-5 sm:p-6"
          >
            <p className="text-sm font-medium text-ink-soft">Bài gợi ý</p>
            <h2 className="mt-2 break-words font-serif text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-2xl">
              {formatProblemDisplayTitle({
                title: featuredRecommendation.title,
                skillType: featuredRecommendation.skillType,
                questionType: "questionType" in featuredRecommendation ? featuredRecommendation.questionType : undefined,
                difficulty: featuredRecommendation.difficulty,
              })}
            </h2>
            <p className="mt-2 text-sm font-medium text-ink-soft">
              {getProblemDisplayTypeLabel(
                featuredRecommendation.skillType,
                "questionType" in featuredRecommendation ? featuredRecommendation.questionType : undefined,
              )}{" "}
              · {difficultyLabels[featuredRecommendation.difficulty]}
            </p>
            {featuredRecommendation.reason?.trim() ? (
              <p className="mt-3 text-sm leading-6 text-ink-soft">{featuredRecommendation.reason}</p>
            ) : null}
            <PracticeEntryLink href={`/problems/${featuredRecommendation.slug}`} className="btn btn-primary mt-5 w-full rounded-lg sm:w-auto">
              Bắt đầu bài này
              <ArrowRight className="size-4" aria-hidden="true" />
            </PracticeEntryLink>
          </aside>
        ) : null}
      </section>
      <DailyChallengeCard initial={challenge} key={challenge?.serverNow} compact />
      {resumeRetired}
      {pilotResults}

      {!pilotResults && !diagnosticCompleted ? (
        <section className="border-y border-line px-2 py-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
                            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {diagnosticInProgress ? "Hoàn thành bài kiểm tra đầu vào" : "Bắt đầu bằng bài kiểm tra đầu vào"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-ink-soft">
                {user
                  ? diagnosticInProgress
                    ? "Bạn đang làm dở bài kiểm tra. Hoàn thành để nhận gợi ý bài luyện phù hợp hơn."
                    : "Englishphile sẽ ước lượng trình độ và ưu tiên bài luyện phù hợp hơn."
                  : "Tạo tài khoản để lưu kết quả kiểm tra đầu vào, nhận gợi ý cá nhân và theo dõi tiến bộ."}
              </p>
            </div>
            <Link
              href={user ? (diagnosticInProgress ? "/diagnostic/start" : "/diagnostic") : "/auth/sign-up"}
              className="btn btn-primary"
            >
              <Target className="size-4" aria-hidden="true" />
              {user ? (diagnosticInProgress ? "Làm tiếp bài kiểm tra" : "Làm bài kiểm tra đầu vào") : "Tạo tài khoản"}
            </Link>
          </div>
        </section>
      ) : null}

      <section id="kho-gym" aria-label="Kho luyện tập Gym" className="ruled-list grid scroll-mt-4 gap-0">
        {gymCards.filter((card) => card.href !== "/gym/listening" || isListeningLearnerEnabled()).map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.href} href={card.href} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-2 py-4 hover:bg-panel-muted sm:px-4">
              <Icon className="size-5 text-accent" aria-hidden="true" />
              <div><h2 className="font-serif text-xl leading-tight font-semibold">{card.title}</h2>
              {card.detail ? <p className="mt-1 text-sm leading-6 text-ink-soft">{card.detail}</p> : null}</div>
              <ArrowRight className="size-4 text-accent" aria-hidden="true" />
            </Link>
          );
        })}
      </section>

      {user ? (
        <LearnerCard>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Trạng thái kỹ năng</h2>
              <p className="mt-1 text-sm text-ink-soft">Dựa trên bài kiểm tra đầu vào và các bài đã chấm được.</p>
            </div>
            <Link href="/analytics" className="text-sm font-semibold text-accent-strong">Xem thống kê</Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {skillStats.slice(0, 8).map((skill) => (
              <Link key={skill.skillType} href={`/analytics/skills/${skill.skillType}`} className="rounded-2xl bg-panel-muted p-4">
                <AccuracyBar accuracy={skill.accuracy} label={skill.label} />
                <p className="mt-2 text-xs text-ink-soft">{skill.statusLabel}</p>
              </Link>
            ))}
            {!skillStats.some((skill) => skill.attempted > 0) ? (
              <p className="rounded-2xl bg-panel-muted p-4 text-sm text-ink-soft md:col-span-2 xl:col-span-4">
                {diagnosticCompleted
                  ? "Chưa đủ dữ liệu. Hãy luyện thêm vài bài để cập nhật trạng thái kỹ năng."
                  : "Chưa đủ dữ liệu. Làm bài kiểm tra đầu vào để mở khóa trạng thái kỹ năng."}
              </p>
            ) : null}
          </div>
        </LearnerCard>
      ) : null}

      <section className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <LearnerCard>
          <div className="flex items-center gap-2">

            <h2 className="text-lg font-semibold">
              {featuredRecommendation ? "Gợi ý khác hôm nay" : "Gợi ý hôm nay"}
            </h2>
          </div>
          {user && (
            <p className="mt-1 text-sm text-ink-soft">Dựa trên bài kiểm tra đầu vào, lỗi sai và phần còn yếu.</p>
          )}
          <div className="mt-4 grid gap-3">
            {secondaryRecommendations.map((problem) => (
              <PracticeEntryLink
                key={problem.id}
                href={`/problems/${problem.slug}`}
                className="rounded-2xl bg-panel-muted p-4 transition-shadow hover:shadow-[var(--shadow-border-hover)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold text-balance">
                    {formatProblemDisplayTitle({
                      title: problem.title,
                      skillType: problem.skillType,
                      questionType: "questionType" in problem ? problem.questionType : undefined,
                      difficulty: problem.difficulty,
                    })}
                  </h3>
                  <ArrowRight className="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span role="status" className="inline-flex items-center rounded-md bg-accent-soft px-2 py-1 text-xs font-semibold text-accent-strong">
                    {getProblemDisplayTypeLabel(
                      problem.skillType,
                      "questionType" in problem ? problem.questionType : undefined,
                    )}
                  </span>
                  <DifficultyBadge difficulty={problem.difficulty} />
                </div>
                <p className="mt-3 text-sm leading-6 text-ink-soft">{problem.reason}</p>
              </PracticeEntryLink>
            ))}
            {featuredRecommendation && !secondaryRecommendations.length ? (
              <div className="rounded-2xl bg-panel-muted p-4 text-sm text-ink-soft">
                <p>Bài gợi ý ưu tiên đã hiển thị ở đầu trang. Bạn có thể mở kho bài tập để chọn thêm bài luyện.</p>
                <Link href="#kho-gym" className="btn btn-sm btn-secondary mt-3">
                  Mở kho bài tập
                </Link>
              </div>
            ) : null}
            {!featuredRecommendation ? (
              <div className="rounded-2xl bg-panel-muted p-4 text-sm text-ink-soft">
                <p>
                  {user
                    ? diagnosticCompleted
                      ? "Chưa có gợi ý mới. Hãy luyện một bài bất kỳ trong Gym."
                      : "Chưa có gợi ý. Hãy làm bài kiểm tra đầu vào hoặc một bài luyện ngắn."
                    : "Đăng nhập để Englishphile đề xuất bài luyện theo trình độ và lỗi sai của bạn."}
                </p>
                {!user ? (
                  <Link href="/auth/sign-in" className="btn btn-sm btn-primary mt-3">
                    Đăng nhập
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        </LearnerCard>

        <aside className="index-filter">
          <div className="flex items-center gap-2">
            <BarChart3 className="size-5 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Tiến độ nhanh</h2>
          </div>
          <dl className="ruled-list mt-4 grid">
            <div className="px-1 py-3">
              <dt className="text-sm text-ink-soft">Kỹ năng cần chú ý</dt>
              <dd className="mt-1 font-semibold">{weakestSkill?.label ?? "Chưa đủ dữ liệu"}</dd>
            </div>
            <div className="px-1 py-3">
              <dt className="text-sm text-ink-soft">Câu đang sai</dt>
              <dd className="tabular-nums mt-1 text-2xl font-semibold">{wrongCount}</dd>
              <dd>
                <Link
                  href="/wrong-questions"
                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent transition-colors duration-150 hover:text-accent-strong"
                >
                  Ôn lại câu sai
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </dd>
            </div>
            <div className="px-1 py-3">
              <dt className="text-sm text-ink-soft">Lượt nộp gần đây</dt>
              <dd className="mt-2 grid gap-2">
                {recentSubmissions.map((submission) => (
                  <Link key={submission.id} href={`/problems/${submission.problem.slug}?submission=${encodeURIComponent(submission.id)}`} className="text-sm font-semibold text-accent-strong">
                    {submission.problem.title}
                  </Link>
                ))}
                {!recentSubmissions.length ? <span className="text-sm text-ink-soft">Chưa có lượt nộp.</span> : null}
              </dd>
            </div>
          </dl>
        </aside>
      </section>
    </div>
  );
}
