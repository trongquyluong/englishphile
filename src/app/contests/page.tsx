import Link from "next/link";
import type { Metadata } from "next";
import { Prisma, QuestionType } from "@prisma/client";
import { ContestCard } from "@/components/contests/ContestCard";
import { isTimedMockSlug, openingContestSlug, timedMockEnabled } from "@/lib/timed-mock/feature";
import { getCurrentUser } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/return-destination";
import { getContestAvailabilityDecision } from "@/lib/security/contest-start-decision";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { contestEducation, contestLevelHref, parseContestLevel } from "@/lib/contest-education";
import { getContestCardAttempts, getMockCardAttempts } from "@/lib/contest-card-attempts";

export const metadata: Metadata = {
  title: "Contests",
  description: "Làm đề thi cũ và contest tiếng Anh theo thời gian trên Englishphile.",
};

export const dynamic = "force-dynamic";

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

const listingSelect = {
  id: true, slug: true, title: true, contestType: true, status: true, visibility: true,
  startsAt: true, endsAt: true, durationMinutes: true,
  _count: { select: {
    problems: { where: { problem: { questions: { some: {} } } } },
    sections: { where: { questions: { some: {} } } },
  } },
} satisfies Prisma.ContestSelect;

function listContests(where: Prisma.ContestWhereInput, listeningEnabled: boolean) {
  const orderBy = [{ startsAt: "desc" }, { createdAt: "desc" }, { id: "asc" }] satisfies Prisma.ContestOrderByWithRelationInput[];
  if (listeningEnabled) return prisma.contest.findMany({ where, select: listingSelect, orderBy });

  const listeningTypes = Object.values(QuestionType).filter(type => type.startsWith("LISTENING_"));
  return prisma.$transaction(async tx => {
    // Restrict all linked and standalone children before transferring any metadata.
    const rows = await tx.contest.findMany({
      where: { AND: [
        where,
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
      select: listingSelect,
      orderBy,
      take: 51,
    });
    return rows.slice(0, 50);
  }, { isolationLevel: "RepeatableRead" });
}

export default async function ContestsPage({ searchParams }: PageProps) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const activeTab = tabs.find(tab => tab.id === query.tab)?.id ?? "all";
  const level = parseContestLevel(query.level);
  const now = new Date();
  const listeningEnabled = isListeningLearnerEnabled();
  const [contests, archivedHistory] = await Promise.all([
    listContests({
      visibility: { in: ["PUBLIC", "PRIVATE"] },
      status: { notIn: ["DRAFT", "ARCHIVED"] },
      slug: level ? { in: [...contestEducation[level].slugs] } : {
        notIn: [...contestEducation.thcs.slugs, ...contestEducation.thpt.slugs],
      },
    }, listeningEnabled),
    user && listeningEnabled ? prisma.contestAttempt.findFirst({
      where: { userId: user.id, contest: { slug: openingContestSlug, status: "ARCHIVED" } },
      select: { id: true },
    }) : null,
  ]);

  const filtered = contests.filter(contest => {
    if (isTimedMockSlug(contest.slug)) return timedMockEnabled() && ["all", "past", "open"].includes(activeTab);
    if (activeTab === "past") return contest.contestType === "PAST_EXAM";
    if (activeTab === "open") return getContestAvailabilityDecision(contest, now).canStart && contest.status !== "ENDED";
    if (activeTab === "upcoming") return contest.startsAt && contest.startsAt > now;
    if (activeTab === "ended") return contest.status === "ENDED" || Boolean(contest.endsAt && contest.endsAt < now);
    return true;
  });
  const mockSlugs = filtered.filter(contest => isTimedMockSlug(contest.slug)).map(contest => contest.slug);
  const playableMocks = mockSlugs.length
    ? await (await import("@/lib/timed-mock/service")).getPlayableMockSlugs(mockSlugs)
    : new Set<string>();
  const visible = filtered.filter(contest => !isTimedMockSlug(contest.slug) || playableMocks.has(contest.slug));
  const [mockAttempts, ordinaryAttempts] = user ? await Promise.all([
    getMockCardAttempts(visible.filter(contest => playableMocks.has(contest.slug)).map(contest => contest.id), user.id, listeningEnabled),
    listeningEnabled
      ? getContestCardAttempts(visible.filter(contest => !playableMocks.has(contest.slug)).map(contest => contest.id), user.id)
      : null,
  ]) : [null, null];

  return (
    <div className="grid gap-5">
      <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">Contests</h1>
      <nav aria-label="Chọn cấp học" className="flex flex-wrap gap-2">
        {Object.entries(contestEducation).map(([id, option]) => (
          <Link key={id} href={contestLevelHref(parseContestLevel(id), activeTab)}
            aria-current={level === id ? "page" : undefined}
            className={`btn btn-sm ${level === id ? "btn-primary" : "btn-secondary"}`}>
            {option.label}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="hosted-contests" className="grid gap-4">
        <h2 id="hosted-contests" className="sr-only">{level ? `Contest ${contestEducation[level].label}` : "Contest chưa phân loại"}</h2>
        {!listeningEnabled ? <p className="text-sm text-ink-soft">Danh sách có thể chưa đầy đủ; một số kết quả đang tạm ẩn.</p> : null}
        <nav className="flex flex-wrap gap-2" aria-label="Lọc contest theo trạng thái">
          {tabs.map(tab => (
            <Link key={tab.id} href={contestLevelHref(level, tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`btn btn-sm ${activeTab === tab.id ? "btn-primary" : "btn-ghost bg-panel-muted text-ink-soft"}`}>
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(contest => {
            const href = `/contests/${encodeURIComponent(contest.slug)}`;
            const mockHref = `${href}/mock`;
            if (playableMocks.has(contest.slug)) {
              const attempt = mockAttempts?.get(contest.id);
              const score = attempt?.score;
              const result = attempt?.submittedId ? {
                label: score && !score.note ? "Xem lại" : "Xem kết quả",
                href: score && !score.note
                  ? `${mockHref}/review/${encodeURIComponent(attempt.submittedId)}`
                  : `${mockHref}?attempt=${encodeURIComponent(attempt.submittedId)}`,
              } : undefined;
              const start = result
                ? { label: "Làm lại", href: `${mockHref}?mode=retry` }
                : { label: "Vào làm", href: user ? mockHref : authUrl("/auth/sign-in", mockHref) };
              const open = attempt?.openId ? {
                label: attempt.expired ? "Xem lượt hết giờ" : "Tiếp tục",
                href: `${mockHref}?attempt=${encodeURIComponent(attempt.openId)}`,
              } : undefined;
              const primary = open ?? (score?.note && result ? result : start);
              return <ContestCard key={contest.id} title={contest.title} score={score} primary={primary}
                secondary={primary === result ? start : result} />;
            }

            const attempt = ordinaryAttempts?.get(contest.id);
            const score = attempt?.score;
            const privateContest = contest.visibility === "PRIVATE";
            const upcoming = Boolean(contest.startsAt && contest.startsAt > now);
            const available = getContestAvailabilityDecision(contest, now).canStart;
            const hasContent = contest._count.problems > 0 || contest._count.sections > 0;
            const canStart = available && hasContent;
            const timedOut = attempt?.startedAt && contest.durationMinutes &&
              now.getTime() >= attempt.startedAt.getTime() + contest.durationMinutes * 60_000;
            const result = attempt?.submittedId ? {
              label: canStart && !score?.note ? "Xem lại" : "Xem kết quả",
              href: `${href}/result?attempt=${encodeURIComponent(attempt.submittedId)}`,
            } : undefined;
            const confirm = `${href}#contest-start`;
            const start = canStart && !attempt?.openId ? {
              label: result ? "Làm lại" : "Vào làm",
              href: user ? confirm : authUrl("/auth/sign-in", confirm),
            } : undefined;
            const open = canStart && attempt?.openId ? {
              label: timedOut ? "Mở lượt hết giờ" : "Tiếp tục",
              href: privateContest ? confirm : `${href}/start?attempt=${encodeURIComponent(attempt.openId)}`,
            } : undefined;
            const primary = open ?? (score?.note ? result : undefined) ?? start ?? result ?? {
              label: upcoming ? "Xem lịch" : "Xem đề", href,
            };
            return <ContestCard key={contest.id} title={contest.title} privateContest={privateContest}
              status={upcoming ? "Sắp diễn ra" : !available ? "Đã kết thúc" : undefined}
              score={score} primary={primary} secondary={primary === result ? start : result} />;
          })}
          {!visible.length ? (
            <div className="surface rounded-2xl p-5 md:col-span-2 xl:col-span-3">
              <h3 className="font-semibold">Chưa có contest trong mục này</h3>
              <Link href={activeTab === "all" ? "/gym" : contestLevelHref(level, "all")} className="btn btn-sm btn-secondary mt-3">
                {activeTab === "all" ? "Vào Gym" : "Xem tất cả"}
              </Link>
            </div>
          ) : null}
        </div>
      </section>
      {archivedHistory ? <Link href={`/contests/${openingContestSlug}`} className="justify-self-start text-sm font-medium text-accent underline">
        Xem lượt làm Contest Chuyên đã lưu
      </Link> : null}
    </div>
  );
}
