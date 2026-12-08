import Link from "next/link";
import { isTimedMockSlug, openingContestSlug, timedMockEnabled } from "@/lib/timed-mock/feature";
import { formatMockPoints, mockListeningCoverageLabel, mockQuestionCoverageLabel } from "@/lib/timed-mock/paper";
import type { Metadata } from "next";
import { Prisma, QuestionType } from "@prisma/client";
import { ArrowRight, Clock, GraduationCap, ListChecks, Lock, Trophy } from "lucide-react";
import { contestStatusLabels, contestTypeLabels } from "@/lib/labels";
import { getCurrentUser } from "@/lib/auth/session";
import { getContestAvailability } from "@/lib/contests";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { contestEducation, contestLevelHref, parseContestLevel } from "@/lib/contest-education";

export const metadata: Metadata = {
  title: "Contests",
  description: "Làm đề thi cũ và contest tiếng Anh theo thời gian trên Englishphile.",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const tabs = [
  { id: "all", label: "Tất cả" },
  { id: "past", label: "Đề cũ" },
  { id: "open", label: "Đang mở" },
  { id: "upcoming", label: "Sắp diễn ra" },
  { id: "ended", label: "Đã kết thúc" },
] as const;

type ContestTab = (typeof tabs)[number]["id"];

function getTab(value: unknown): ContestTab {
  return tabs.some((tab) => tab.id === value) ? (value as ContestTab) : "all";
}

const upcomingExamSets = [
  {
    title: "Đề chuyên Anh lớp 10",
    description: "Tuyển tập đề thi vào lớp 10 chuyên Anh, làm với thời gian như thi thật.",
    icon: GraduationCap,
  },
  {
    title: "Đề HSG tỉnh",
    description: "Đề học sinh giỏi cấp tỉnh theo từng năm, kèm đáp án và phần xem lại lỗi.",
    icon: Trophy,
  },
  {
    title: "Đề luyện theo kỹ năng",
    description: "Đề rút gọn tập trung một kỹ năng, ví dụ chỉ Reading hoặc chỉ Use of English.",
    icon: ListChecks,
  },
];

export default async function ContestsPage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  const query = await searchParams;
  const activeTab = getTab(query.tab);
  const level = parseContestLevel(query.level);
  const now = new Date();
  const listeningEnabled = isListeningLearnerEnabled();
  const listingWhere: Prisma.ContestWhereInput = {
    visibility: { in: ["PUBLIC", "PRIVATE"] },
    status: { notIn: ["DRAFT", "ARCHIVED"] },
    slug: level ? { in: [...contestEducation[level].slugs] } : {
      notIn: [...contestEducation.thcs.slugs, ...contestEducation.thpt.slugs],
    },
  };
  const listeningTypes = Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_"));
  const archivedHistory = user && listeningEnabled ? prisma.contestAttempt.findFirst({
    where: { userId: user.id, contest: { slug: openingContestSlug, status: "ARCHIVED" } },
    select: { id: true },
  }) : null;
  const contests = listeningEnabled ? await prisma.contest.findMany({
    // Private contests have a lock badge. Unlisted contests remain reachable by link.
    where: listingWhere,
    include: {
      _count: { select: { problems: true } },
      attempts: user ? { where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 1 } : false,
      problems: { select: { problem: { select: { skillType: true, questionType: true, questions: { select: { skillType: true, type: true, metadata: true } } } } } },
      sections: { select: { skillType: true, audioUrl: true, transcript: true, metadata: true, questions: { select: { type: true, metadata: true } } } },
    },
    orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
  }) : (await prisma.$transaction(async (tx) => {
    // Restrict all linked and standalone children at the database before
    // transferring any metadata or child rows. Non-null JSON is unsafe.
    const rows = await tx.contest.findMany({
      where: { AND: [
        listingWhere,
        { problems: { none: { problem: { is: { OR: [
          { skillType: "LISTENING" },
          { questionType: { in: listeningTypes } },
          { questions: { some: { OR: [
            { skillType: "LISTENING" },
            { type: { in: listeningTypes } },
            { metadata: { not: Prisma.AnyNull } },
          ] } } },
        ] } } } } },
        { sections: { none: { OR: [
          { skillType: "LISTENING" },
          { audioUrl: { not: null } },
          { transcript: { not: null } },
          { metadata: { not: Prisma.AnyNull } },
          { questions: { some: { OR: [
            { type: { in: listeningTypes } },
            { metadata: { not: Prisma.AnyNull } },
          ] } } },
        ] } } },
      ] },
      select: {
        id: true, slug: true, title: true, contestType: true, status: true, visibility: true,
        startsAt: true, endsAt: true, durationMinutes: true, description: true,
        _count: { select: { problems: true } },
      },
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      take: 51,
    });
    return rows.slice(0, 50).map((row) => ({ ...row, attempts: [] }));
  }, { isolationLevel: "RepeatableRead" }));
  const timedMocks = timedMockEnabled() ? contests.filter(contest => isTimedMockSlug(contest.slug)) : [];
  const mockLandings = new Map<string, NonNullable<Awaited<ReturnType<typeof import("@/lib/timed-mock/service").getMockLanding>>>>();
  if (timedMocks.length) {
    const { getMockLanding } = await import("@/lib/timed-mock/service");
    const landings = await Promise.all(timedMocks.map(async contest => [contest.slug, await getMockLanding(contest.slug)] as const));
    for (const [slug, landing] of landings) if (landing) mockLandings.set(slug, landing);
  }
  const filteredContests = contests.filter((contest) => {
    if (isTimedMockSlug(contest.slug)) {
      return mockLandings.has(contest.slug) && ["all", "past", "open"].includes(activeTab);
    }
    if (activeTab === "past") return contest.contestType === "PAST_EXAM";
    if (activeTab === "open") return getContestAvailability(contest, now).canStart && contest.status !== "ENDED";
    if (activeTab === "upcoming") return contest.startsAt && contest.startsAt > now;
    if (activeTab === "ended") return contest.status === "ENDED" || Boolean(contest.endsAt && contest.endsAt < now);
    return true;
  });

  const hasArchivedHistory = Boolean(await archivedHistory);

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-line bg-paper p-6 sm:p-10">
        <p className="text-sm font-semibold text-accent">Contests</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Đề thi cũ và contest theo thời gian</h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-ink-soft text-pretty">
          Luyện đề theo thời gian, làm bài theo từng section. Nộp xong bạn xem được điểm và những câu cần sửa.
        </p>
      </section>

      <section aria-labelledby="contest-level" className="grid gap-3">
        <h2 id="contest-level" className="text-lg font-semibold">Chọn cấp học</h2>
        <nav aria-labelledby="contest-level" className="grid max-w-sm grid-cols-2 gap-2">
          {Object.entries(contestEducation).map(([id, option]) => (
            <Link key={id} href={contestLevelHref(parseContestLevel(id), activeTab)}
              aria-current={level === id ? "page" : undefined}
              className={`btn ${level === id ? "btn-primary" : "btn-secondary"} min-h-11 justify-center`}>
              {option.label}
            </Link>
          ))}
        </nav>
      </section>

      {level || filteredContests.length ? <section aria-labelledby="hosted-contests" className="grid gap-4">
        <h2 id="hosted-contests" className="text-lg font-semibold">{level ? `Contest ${contestEducation[level].label}` : "Contest chưa phân loại"}</h2>

        {!listeningEnabled ? <p className="text-sm text-ink-soft">Danh sách có thể chưa đầy đủ; trạng thái lượt làm tạm không khả dụng.</p> : null}

        <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Lọc contest theo trạng thái">
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              href={contestLevelHref(level, tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-[background-color,color] duration-150 ${
                activeTab === tab.id ? "bg-accent text-on-accent" : "bg-panel-muted text-ink-soft hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredContests.map((contest) => {
            const mock = mockLandings.get(contest.slug);
            if (mock) return (
              <Link key={contest.id} href={`/contests/${contest.slug}/mock`} className="surface surface-hover rounded-2xl p-6">
                <p className="text-xs font-semibold text-accent">
                  {mock.practice ? `${mock.durationMinutes} phút · ${mockQuestionCoverageLabel(mock.practice)}`
                    : `${mock.excludedListening ? "Lược phần Nghe" : "Thi thử tự do"} · ${mock.durationMinutes} phút · tối đa ${formatMockPoints(mock.max, mock.scoreScale)} điểm`}
                </p>
                <h3 className="mt-2 font-semibold">{mock.title}</h3>
                {mock.practice ? <p className="mt-3 text-sm text-ink-soft">{mockListeningCoverageLabel(mock.practice)}</p> : null}
                {contest.description ? <p className="mt-3 text-sm text-ink-soft">{contest.description}</p> : null}
                <span className="btn btn-secondary mt-5">Mở phòng thi</span>
              </Link>
            );
            const attempt = Array.isArray(contest.attempts) ? contest.attempts[0] : null;
            const availability = getContestAvailability(contest, now);
            const contestProblems = "problems" in contest && Array.isArray(contest.problems) ? contest.problems : null;
            const contestSections = "sections" in contest && Array.isArray(contest.sections) ? contest.sections : null;
            const problemCount = contestProblems ? contestProblems.length : contest._count.problems;
            const sectionCount = contestSections ? contestSections.length : 0;
            const totalQuestions =
              contestProblems && contestSections
                ? contestProblems.reduce((sum, item) => sum + item.problem.questions.length, 0) +
                  contestSections.reduce((sum, section) => sum + section.questions.length, 0)
                : null;
            const hasInProgress = listeningEnabled && attempt?.status === "IN_PROGRESS";
            return (
              <Link key={contest.id} href={`/contests/${contest.slug}`} className="surface surface-hover flex flex-col rounded-2xl p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-accent">{contestTypeLabels[contest.contestType]}</p>
                    <h3 className="mt-2 font-semibold text-balance">{contest.title}</h3>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-lg bg-panel-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">{contestStatusLabels[contest.status]}</span>
                    {contest.visibility === "PRIVATE" && <span className="flex items-center gap-1 rounded-lg bg-panel-muted px-2.5 py-1 text-xs font-semibold text-ink-soft"><Lock className="size-3" aria-hidden="true" />Riêng tư</span>}
                  </div>
                </div>
                <p className="mt-3 line-clamp-3 text-sm leading-6 text-ink-soft">{contest.description ?? "Contest luyện tập từ nội dung đã xuất bản."}</p>
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft tabular-nums">
                  {problemCount > 0 ? <span>{problemCount} bài</span> : null}
                  {sectionCount > 0 ? <span>{sectionCount} phần</span> : null}
                  {totalQuestions !== null ? <span>{totalQuestions} câu</span> : null}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-4" aria-hidden="true" />
                    {contest.durationMinutes ? `${contest.durationMinutes} phút` : "Không giới hạn"}
                  </span>
                  {listeningEnabled ? (
                    <span className={hasInProgress ? "font-semibold text-accent-strong" : undefined}>
                      {hasInProgress ? "Đang làm dở" : attempt ? "Đã nộp" : "Chưa làm"}
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-xs font-medium text-ink-soft">{availability.reason}</p>
                <div className={`btn btn-sm mt-5 self-start ${hasInProgress ? "btn-primary" : "btn-secondary"}`}>
                  {hasInProgress ? "Tiếp tục làm bài" : listeningEnabled && attempt?.submittedAt ? "Xem kết quả" : "Mở contest"}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
          {!filteredContests.length ? (
            <div className="surface rounded-3xl p-6 md:col-span-2 xl:col-span-3">
              <h3 className="text-xl font-semibold">
                {level ? `Chưa có contest ${contestEducation[level].label} trong mục này` : "Chưa có contest trong mục này"}
              </h3>
              <p className="mt-2 text-sm leading-6 text-ink-soft">Bạn có thể quay lại sau hoặc luyện trong Gym trước.</p>
              <Link href="/gym" className="btn btn-primary mt-4">
                Vào Gym
              </Link>
            </div>
          ) : null}
        </div>
      </section> : !listeningEnabled ? <p className="text-sm text-ink-soft">Danh sách có thể chưa đầy đủ.</p> : null}
      {hasArchivedHistory ? <Link href={`/contests/${openingContestSlug}`} className="self-start text-sm font-medium text-accent underline">
        Xem lượt làm Contest Chuyên đã lưu
      </Link> : null}

      <section aria-labelledby="exam-bank" className="grid gap-4">
        <div>
          <h2 id="exam-bank" className="text-lg font-semibold">Đề thi HSG/Chuyên</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-soft text-pretty">
            Kho đề thi HSG/Chuyên sẽ được bổ sung sau. Mỗi đề sẽ có thời gian làm bài, đáp án và phần xem lại lỗi.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {upcomingExamSets.map((examSet) => {
            const Icon = examSet.icon;
            return (
              <article key={examSet.title} className="surface rounded-3xl p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft/70 text-accent-strong">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-panel-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">Sắp có</span>
                </div>
                <h3 className="mt-3 font-semibold">{examSet.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-soft text-pretty">{examSet.description}</p>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
