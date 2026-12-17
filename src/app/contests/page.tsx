import Link from "next/link";
import { Prisma, QuestionType } from "@prisma/client";
import { PageIntro } from "@/components/ui/PageIntro";
import { ContestCard } from "@/components/contests/ContestCard";
import { hasTimedMock, openingContestSlug, timedMockEnabled } from "@/lib/timed-mock/feature";
import { admissionExamSlugs } from "@/lib/timed-mock/admission-editions";
import { getCurrentUser } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/return-destination";
import { contestListingState, contestTabs } from "@/lib/contest-listing";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { contestEducation, contestLevelHref, contestEducationWhere, parseContestLevel } from "@/lib/contest-education";
import { hasFilters, publicMetadata } from "@/lib/site-indexing";
import { getContestCardAttempts, getMockCardAttempts } from "@/lib/contest-card-attempts";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ searchParams }: PageProps) {
  const query = await searchParams;
  const level = parseContestLevel(query.level);
  const title = level ? "Contests " + contestEducation[level].label : "Contests";
  return publicMetadata(contestLevelHref(level, "all"), title,
    "Làm đề thi cũ và contest tiếng Anh theo thời gian trên Englishphile.",
    { filtered: hasFilters(query, ["tab", "province"]) || (query.level !== undefined && !level), shareCard: "contests" });
}

const listingSelect = {
  id: true, slug: true, title: true, contestType: true, status: true, visibility: true,
  startsAt: true, endsAt: true, durationMinutes: true,
  timedMockPaper: { select: { contestId: true } },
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
  const activeTab = contestTabs.find(tab => tab.id === query.tab)?.id ?? "all";
  const level = parseContestLevel(query.level);
  const now = new Date();
  const listeningEnabled = isListeningLearnerEnabled();
  const contests = level ? await listContests({
    visibility: { in: ["PUBLIC", "PRIVATE"] },
    status: { notIn: ["DRAFT", "ARCHIVED"] },
    slug: { not: openingContestSlug },
    ...contestEducationWhere(level),
  }, listeningEnabled) : [];
  const archiveLevel = level === "thcs" ? "THCS" : "THPT";
  const mockSlugs = timedMockEnabled() ? contests.filter(hasTimedMock).map(contest => contest.slug) : [];
  const playableMocks = mockSlugs.length
    ? await (await import("@/lib/timed-mock/service")).getPlayableMockCatalog(mockSlugs, archiveLevel)
    : new Map<string, boolean>();
  const visible = contests.flatMap(contest => {
    const playableMock = playableMocks.has(contest.slug);
    if (hasTimedMock(contest) && !playableMock) return [];
    const hasContent = contest._count.problems > 0 || contest._count.sections > 0;
    const state = contestListingState(contest, now, hasContent, playableMock);
    const pastAdmissionExam = activeTab === "ended" && playableMock && contest.status === "ENDED" &&
      (playableMocks.get(contest.slug) || admissionExamSlugs.includes(contest.slug));
    return activeTab === "all" || activeTab === state || pastAdmissionExam ? [{ ...contest, state }] : [];
  });
  const [mockAttempts, ordinaryAttempts] = user && visible.length ? await Promise.all([
    getMockCardAttempts(visible.filter(contest => playableMocks.has(contest.slug)).map(contest => contest.id), user.id, listeningEnabled),
    listeningEnabled
      ? getContestCardAttempts(visible.filter(contest => !playableMocks.has(contest.slug)).map(contest => contest.id), user.id)
      : null,
  ]) : [null, null];

  return (
    <div data-seasonal-page className="grid gap-5">
      <PageIntro title="Contests" description="Làm đề Chuyên Anh và HSG theo thời gian của từng đề.">
      <nav aria-label="Chọn cấp học" className="flex flex-wrap gap-2">
        {!level ? <p className="w-full text-sm font-medium text-ink-soft">Vui lòng lựa chọn cấp học</p> : null}
        {Object.entries(contestEducation).map(([id, option]) => (
          <Link key={id} href={contestLevelHref(parseContestLevel(id), activeTab)}
            aria-current={level === id ? "page" : undefined}
            className={`btn btn-sm ${level === id ? "btn-primary" : "btn-secondary"}`}>
            {option.label}
          </Link>
        ))}
      </nav>
      </PageIntro>

      <section aria-labelledby="hosted-contests" className="grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="hosted-contests" className="section-title">{level ? "Danh sách đề " + contestEducation[level].label : "Danh sách đề"}</h2>
          {level ? <span className="text-sm tabular-nums text-ink-soft">{visible.length} đề</span> : null}
        </div>
        {level && !listeningEnabled ? <p className="text-sm text-ink-soft">Danh sách có thể chưa đầy đủ; một số kết quả đang tạm ẩn.</p> : null}
        <nav className="flex flex-wrap gap-2" aria-label="Lọc contest theo trạng thái">
          {contestTabs.map(tab => level ? (
            <Link key={tab.id} href={contestLevelHref(level, tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`btn btn-sm ${activeTab === tab.id ? "btn-primary" : "btn-ghost bg-panel-muted text-ink-soft"}`}>
              {tab.label}
            </Link>
          ) : <button key={tab.id} type="button" disabled className="btn btn-sm btn-ghost bg-panel-muted text-ink-soft">{tab.label}</button>)}
        </nav>
        <div className="ruled-list bg-panel">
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
              return <ContestCard key={contest.id} title={contest.title} detailsHref={href} durationMinutes={contest.durationMinutes} score={score} primary={primary}
                secondary={primary === result ? start : result} />;
            }

            const attempt = ordinaryAttempts?.get(contest.id);
            const score = attempt?.score;
            const privateContest = contest.visibility === "PRIVATE";
            const upcoming = contest.state === "upcoming";
            const canStart = contest.state === "open" || contest.state === "ongoing";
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
              label: attempt.expired ? "Mở lượt hết giờ" : "Tiếp tục",
              href: privateContest ? confirm : `${href}/start?attempt=${encodeURIComponent(attempt.openId)}`,
            } : undefined;
            const primary = open ?? (score?.note ? result : undefined) ?? start ?? result ?? {
              label: upcoming ? "Xem lịch" : "Xem đề", href,
            };
            return <ContestCard key={contest.id} title={contest.title} detailsHref={href} durationMinutes={contest.durationMinutes} privateContest={privateContest}
              status={upcoming ? "Sắp diễn ra" : contest.state === "ended" ? "Đã kết thúc" : contest.state === "ongoing" ? "Đang diễn ra" : undefined}
              score={score} primary={primary} secondary={primary === result ? start : result} />;
          })}
          {level && !visible.length ? (
            <div className="empty-note">
              <h3 className="font-semibold">Chưa có đề trong mục này</h3>
              <Link href={activeTab === "all" ? "/gym" : contestLevelHref(level, "all")} className="btn btn-sm btn-secondary mt-3">
                {activeTab === "all" ? "Vào Gym" : "Xem tất cả"}
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
