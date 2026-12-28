import Link from "next/link";
import { Prisma, QuestionType } from "@prisma/client";
import { PageIntro } from "@/components/ui/PageIntro";
import { ContestCatalogBrowser, type ContestCatalogRow } from "@/components/contests/ContestCatalogBrowser";
import { hasTimedMock, openingContestSlug, timedMockEnabled } from "@/lib/timed-mock/feature";
import { admissionExamSlugs } from "@/lib/timed-mock/admission-editions";
import { getCurrentUser } from "@/lib/auth/session";
import { authUrl } from "@/lib/auth/return-destination";
import { contestPublishedLinksWhere } from "@/lib/contests";
import { contestListingState, contestTabs } from "@/lib/contest-listing";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { contestEducation, contestLevelHref, contestEducationWhere, defaultContestLevel, parseContestLevel } from "@/lib/contest-education";
import { hasFilters, publicMetadata } from "@/lib/site-indexing";
import { getContestCardAttempts, getMockCardAttempts } from "@/lib/contest-card-attempts";
import {
  contestCatalogFilterKeys, contestCatalogProgress, getContestCatalogTitle, parseContestCatalogFilters,
} from "@/lib/contest-catalog-filter";
import { getContestCatalogStructure } from "@/lib/contest-catalog-structure";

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
    { filtered: hasFilters(query, [...contestCatalogFilterKeys, "province"]) || (query.level !== undefined && !level), shareCard: "contests" });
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

type ListingContest = Prisma.ContestGetPayload<{ select: typeof listingSelect }>;

function ordinaryPublicIds(contests: ListingContest[]) {
  return contests.filter(contest => contest.visibility === "PUBLIC" && !hasTimedMock(contest) &&
    (contest._count.problems > 0 || contest._count.sections > 0)).map(contest => contest.id);
}

async function listContests(where: Prisma.ContestWhereInput, listeningEnabled: boolean) {
  const orderBy = [{ startsAt: "desc" }, { createdAt: "desc" }, { id: "asc" }] satisfies Prisma.ContestOrderByWithRelationInput[];
  if (listeningEnabled) return { contests: await prisma.contest.findMany({ where, select: listingSelect, orderBy }), safeStructure: null };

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
    const contests = rows.slice(0, 50);
    return { contests, safeStructure: await getContestCatalogStructure(tx, ordinaryPublicIds(contests), false) };
  }, { isolationLevel: "RepeatableRead" });
}

export default async function ContestsPage({ searchParams }: PageProps) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const activeTab = contestTabs.find(tab => tab.id === query.tab)?.id ?? "all";
  const level = parseContestLevel(query.level) ?? defaultContestLevel;
  const now = new Date();
  const listeningEnabled = isListeningLearnerEnabled();
  const catalog = await listContests({
    ...contestPublishedLinksWhere,
    visibility: { in: ["PUBLIC", "PRIVATE"] },
    status: { notIn: ["DRAFT", "ARCHIVED"] },
    slug: { not: openingContestSlug },
    ...contestEducationWhere(level),
  }, listeningEnabled).catch((error: unknown) => {
    // A preview database may exist before its catalog tables have been provisioned.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return null;
    throw error;
  });
  const { contests, safeStructure } = catalog ?? { contests: [], safeStructure: null };
  const archiveLevel = level === "thcs" ? "THCS" : "THPT";
  const mockSlugs = timedMockEnabled() ? contests.filter(hasTimedMock).map(contest => contest.slug) : [];
  const [playableMocks, ordinaryStructure] = await Promise.all([
    mockSlugs.length ? import("@/lib/timed-mock/service").then(service => service.getPlayableMockCatalog(mockSlugs, archiveLevel)) : null,
    safeStructure ?? getContestCatalogStructure(prisma, ordinaryPublicIds(contests), listeningEnabled),
  ]);
  const visible = contests.flatMap(contest => {
    const mock = playableMocks?.get(contest.slug);
    if (hasTimedMock(contest) && !mock) return [];
    const hasContent = contest._count.problems > 0 || contest._count.sections > 0;
    const state = contestListingState(contest, now, hasContent, Boolean(mock));
    const includeInEnded = Boolean(mock && contest.status === "ENDED" && (mock.registered || admissionExamSlugs.includes(contest.slug)));
    return [{ ...contest, state, includeInEnded, mock }];
  });
  const [mockAttempts, ordinaryAttempts] = user && visible.length ? await Promise.all([
    getMockCardAttempts(visible.filter(contest => contest.mock).map(contest => contest.id), user.id, listeningEnabled),
    listeningEnabled
      ? getContestCardAttempts(visible.filter(contest => !contest.mock).map(contest => contest.id), user.id)
      : null,
  ]) : [null, null];

  const rows = visible.map((contest): ContestCatalogRow => {
    const href = `/contests/${encodeURIComponent(contest.slug)}`;
    const privateContest = contest.visibility === "PRIVATE";
    const upcoming = contest.state === "upcoming";
    const base = {
      slug: contest.slug, title: contest.title, detailsHref: href, durationMinutes: contest.durationMinutes,
      privateContest, state: contest.state, includeInEnded: contest.includeInEnded,
      status: upcoming ? "Sắp diễn ra" : contest.state === "ended" ? "Đã kết thúc" : contest.state === "ongoing" ? "Đang diễn ra" : undefined,
      ...getContestCatalogTitle(contest.title, contest.slug, contest.mock?.kind),
    };

    if (contest.mock) {
      const mockHref = `${href}/mock`;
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
        : { label: "Vào làm", href: user ? mockHref : authUrl("/auth/sign-in", mockHref), intent: "start" as const };
      const open = attempt?.openId ? {
        label: attempt.expired ? "Xem lượt hết giờ" : "Làm tiếp",
        intent: attempt.expired ? undefined : "resume" as const,
        href: `${mockHref}?attempt=${encodeURIComponent(attempt.openId)}`,
      } : undefined;
      const primary = open ?? (score?.note && result ? result : start);
      return { ...base, structure: contest.mock.structure, progress: contestCatalogProgress(attempt, Boolean(mockAttempts)),
        score, primary, secondary: primary === result ? start : result };
    }

    const attempt = ordinaryAttempts?.get(contest.id);
    const score = attempt?.score;
    const canStart = contest.state === "open" || contest.state === "ongoing";
    const result = attempt?.submittedId ? {
      label: canStart && !score?.note ? "Xem lại" : "Xem kết quả",
      href: `${href}/result?attempt=${encodeURIComponent(attempt.submittedId)}`,
    } : undefined;
    const confirm = `${href}#contest-start`;
    const start = canStart && !attempt?.openId ? {
      label: result ? "Làm lại" : "Vào làm",
      href: user ? confirm : authUrl("/auth/sign-in", confirm),
      intent: result ? undefined : "start" as const,
    } : undefined;
    const open = canStart && attempt?.openId ? {
      label: attempt.expired ? "Mở lượt hết giờ" : "Làm tiếp",
      intent: attempt.expired ? undefined : "resume" as const,
      href: privateContest ? confirm : `${href}/start?attempt=${encodeURIComponent(attempt.openId)}`,
    } : undefined;
    const primary = open ?? (score?.note ? result : undefined) ?? start ?? result ?? {
      label: upcoming ? "Xem lịch" : "Xem đề", href,
    };
    return { ...base, structure: ordinaryStructure.get(contest.id), progress: contestCatalogProgress(attempt, Boolean(ordinaryAttempts)),
      score, primary, secondary: primary === result ? start : result };
  });
  const progressAvailable = Boolean(user && (listeningEnabled || rows.some(row => row.progress !== null)));
  const initialFilters = parseContestCatalogFilters(query, { progressAvailable, listeningEnabled });

  return (
    <div data-seasonal-page className="mx-auto grid w-full min-w-0 max-w-[65rem] gap-5">
      <PageIntro title="Contests" description="Làm đề Chuyên Anh và HSG theo thời gian của từng đề.">
        <nav aria-label="Chọn cấp học" className="flex flex-wrap gap-2">
          {Object.entries(contestEducation).map(([id, option]) => level === id ? (
            <span key={id} aria-current="page" className="btn btn-sm btn-primary">{option.label}</span>
          ) : (
            <Link key={id} href={contestLevelHref(parseContestLevel(id), activeTab)} className="btn btn-sm btn-secondary">{option.label}</Link>
          ))}
        </nav>
      </PageIntro>

      <section aria-labelledby="hosted-contests" className="grid gap-4">
        <h2 id="hosted-contests" className="section-title">Danh sách đề {contestEducation[level].label}</h2>
        {catalog ? (
          <>
            {!listeningEnabled ? <p className="text-sm text-ink-soft">Danh sách có thể chưa đầy đủ; một số kết quả đang tạm ẩn.</p> : null}
            <ContestCatalogBrowser key={level} level={level} entries={rows} initialFilters={initialFilters}
              progressAvailable={progressAvailable} {...(listeningEnabled ? { listeningEnabled: true } : {})} />
          </>
        ) : (
          <div className="empty-note">
            <h3 className="font-semibold text-foreground">Chưa tải được danh sách đề</h3>
            <p className="mt-1 text-sm leading-6">Bạn có thể luyện theo kỹ năng trong Gym hoặc quay lại sau.</p>
            <Link href="/gym" className="btn btn-secondary mt-3">Mở Gym</Link>
          </div>
        )}
      </section>
    </div>
  );
}
