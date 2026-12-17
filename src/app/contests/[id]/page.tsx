import Link from "next/link";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { hasTimedMock } from "@/lib/timed-mock/feature";
import { Clock, ListChecks, Lock, Trophy } from "lucide-react";
import { startContestAction, submitAccessCodeAction } from "@/app/contests/actions";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import { contestContentChangedMessage, contestDeadline, expiredContestWithoutSnapshotMessage, findContestByIdOrSlug, getContestAvailability, getContestPlayableCounts, hasTimedContestSnapshot } from "@/lib/contests";
import { validateContestAccessGrant } from "@/lib/security/access-grant";
import { contestStatusLabels, contestTypeLabels } from "@/lib/labels";
import { privateRobots, publicMetadata } from "@/lib/site-indexing";
import { prisma } from "@/lib/prisma";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const getContest = cache(findContestByIdOrSlug);

export async function generateMetadata({ params, searchParams }: PageProps) {
  const contest = await getContest((await params).id);
  if (!contest || contest.visibility !== "PUBLIC" || contest.status === "DRAFT" ||
      contest.status === "ARCHIVED" || hasTimedMock(contest) || getContestPlayableCounts(contest).totalQuestions === 0) {
    return { robots: privateRobots };
  }
  return publicMetadata("/contests/" + encodeURIComponent(contest.slug), contest.title,
    contest.description ?? "Làm đề tiếng Anh trên Englishphile.", { filtered: (await searchParams).error !== undefined });
}

export default async function ContestDetailPage({ params, searchParams }: PageProps) {
  const user = await getCurrentUser();
  const { id } = await params;
  const query = await searchParams;
  const error = typeof query.error === "string" ? query.error : "";
  const now = new Date();
  const contest = await getContest(id);
  if (!contest || contest.status === "DRAFT" || contest.status === "ARCHIVED") notFound();
  if (hasTimedMock(contest)) redirect(`/contests/${contest.slug}/mock`);
  const latestAttempt = user
    ? await prisma.contestAttempt.findFirst({
        where: { contestId: contest.id, userId: user.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      })
    : null;
  const playable = getContestPlayableCounts(contest);
  const sectionSummaries = playable.sectionSummaries;
  const availability = getContestAvailability(contest, now);
  const openAttempt = latestAttempt?.status === "IN_PROGRESS" ? latestAttempt : null;
  const deadline = openAttempt && (openAttempt.deadline ?? contestDeadline(contest, openAttempt.startedAt));
  const activeTimedOut = Boolean(deadline && now >= deadline);
  const expiredWithoutSnapshot = Boolean(openAttempt && activeTimedOut && !hasTimedContestSnapshot(openAttempt));
  const activeAttempt = expiredWithoutSnapshot ? null : openAttempt;
  const latestSubmitted = latestAttempt?.submittedAt ? latestAttempt : user && latestAttempt
    ? await prisma.contestAttempt.findFirst({
      where: { contestId: contest.id, userId: user.id, status: { in: ["SUBMITTED", "LATE", "NEEDS_REVIEW"] }, submittedAt: { not: null } },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    })
    : null;

  // Check private access (admins bypass the gate; students must have a valid grant)
  const isAdmin = isContentAdminUser(user);
  const isPrivate = contest.visibility === "PRIVATE";

  // Validate grant if user is authenticated
  let hasAccess = !isPrivate || isAdmin;
  if (isPrivate && !isAdmin && user) {
    const grantResult = await validateContestAccessGrant(user.id, contest.id);
    hasAccess = grantResult.valid;
  }

  const showAccessForm = isPrivate && !hasAccess;

  const totalQuestions = playable.totalQuestions;

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
        <p className="text-sm font-semibold text-accent">{contestTypeLabels[contest.contestType]}</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{contest.title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-ink-soft text-pretty">{contest.description ?? "Contest luyện tập từ nội dung đã xuất bản."}</p>
        <div className="mt-5 flex flex-wrap gap-2.5 text-sm text-ink-soft">
          {playable.problemCount > 0 ? (
            <span className="rounded-lg bg-panel px-2.5 py-1 font-medium text-foreground shadow-[inset_0_0_0_1px_var(--line)]">
              {playable.problemCount} bài
            </span>
          ) : null}
          {playable.sectionCount > 0 ? (
            <span className="rounded-lg bg-panel px-2.5 py-1 font-medium text-foreground shadow-[inset_0_0_0_1px_var(--line)]">
              {playable.sectionCount} phần thi
            </span>
          ) : null}
          <span className="rounded-lg bg-panel px-2.5 py-1 font-medium text-foreground shadow-[inset_0_0_0_1px_var(--line)]">
            {totalQuestions} câu
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-panel px-2.5 py-1 font-medium text-foreground shadow-[inset_0_0_0_1px_var(--line)]">
            <Clock className="size-4 text-accent" aria-hidden="true" />
            {contest.durationMinutes ? `${contest.durationMinutes} phút` : "Không giới hạn"}
          </span>
          <span className="rounded-lg bg-panel-muted px-2.5 py-1 font-medium text-accent-strong">{contestStatusLabels[contest.status]}</span>
          {isPrivate && (
            <span className="flex items-center gap-1 rounded-lg bg-panel-muted px-2.5 py-1">
              <Lock className="size-3.5" aria-hidden="true" />
              Riêng tư
            </span>
          )}
          {contest.startsAt && <span className="rounded-lg bg-panel-muted px-2.5 py-1">Mở: {contest.startsAt.toLocaleString("vi-VN")}</span>}
          {contest.endsAt && <span className="rounded-lg bg-panel-muted px-2.5 py-1">Kết thúc: {contest.endsAt.toLocaleString("vi-VN")}</span>}
        </div>
      </section>

      {showAccessForm ? (
        <section id="contest-start" tabIndex={-1} className="surface rounded-2xl p-6">
          <div className="flex items-center gap-3">
            <Lock className="size-6 text-accent" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold">Contest này cần mã truy cập</h2>
              <p className="mt-1 text-sm text-ink-soft">Nhập mã truy cập để xem nội dung contest.</p>
            </div>
          </div>
          <form action={submitAccessCodeAction} className="mt-4 grid gap-3">
            <input type="hidden" name="contestId" value={contest.id} />
            <input type="hidden" name="contestSlug" value={contest.slug} />
            <label className="grid gap-1.5 text-sm font-semibold">
              Mã truy cập
              <input name="accessCode" type="text" placeholder="Nhập mã truy cập" className="field" autoComplete="off" />
            </label>
            {error && <p className="text-sm text-danger">{error}</p>}
            <button type="submit" className="btn btn-primary self-start">
              Vào contest
            </button>
          </form>
        </section>
      ) : (
        <section className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="surface rounded-2xl p-5">
            <div className="flex items-center gap-2">
              <ListChecks className="size-5 text-accent" aria-hidden="true" />
              <h2 className="text-lg font-semibold">Sections</h2>
            </div>
            <div className="mt-4 grid gap-2">
              {sectionSummaries.map((section) => (
                <div key={section.key} className="rounded-xl bg-panel-muted p-3 text-sm">
                  <span className="font-semibold">{section.title}</span>
                  <span className="text-ink-soft"> · {section.detail}</span>
                </div>
              ))}
              {sectionSummaries.length === 0 && (
                <p className="rounded-xl bg-panel-muted p-3 text-sm text-ink-soft">Contest chưa có phần thi.</p>
              )}
            </div>
          </div>

          <aside id="contest-start" tabIndex={-1} className="surface rounded-2xl p-5">
            <Trophy className="size-6 text-accent" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">Sẵn sàng làm bài?</h2>
            <p className="mt-2 text-sm leading-6 text-ink-soft">{contest.rules ?? "Hãy nộp bài khi hoàn thành. Câu chưa chấm sẽ được ghi rõ trong kết quả."}</p>
            {error ? <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{error}</p> : null}
            <p className="mt-3 rounded-lg bg-panel-muted px-3 py-2 text-sm text-ink-soft">{availability.reason}</p>
            {expiredWithoutSnapshot ? <p className="mt-3 text-sm text-ink-soft">{expiredContestWithoutSnapshotMessage}</p> : null}
            {latestAttempt?.status === "CONTENT_CHANGED" ? <p className="mt-3 text-sm text-ink-soft">{contestContentChangedMessage}</p> : null}
            <div className="mt-5 grid gap-2">
              {activeAttempt && availability.canStart ? (
                <Link href={`/contests/${contest.slug}/start?attempt=${activeAttempt.id}`} className="btn btn-primary">
                  {activeTimedOut ? "Mở lượt hết giờ" : "Tiếp tục lượt đang làm"}
                </Link>
              ) : null}
              {latestSubmitted ? (
                <Link href={`/contests/${contest.slug}/result?attempt=${latestSubmitted.id}`} className="btn btn-primary">
                  Xem kết quả gần nhất
                </Link>
              ) : null}
              {!activeAttempt ? <form action={startContestAction}>
                <input type="hidden" name="contestId" value={contest.id} />
                <button disabled={!availability.canStart || totalQuestions === 0} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-panel-muted px-4 text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-55">
                  {latestSubmitted ? "Bắt đầu lượt mới" : "Bắt đầu contest"}
                </button>
              </form> : null}
              <Link href={`/contests/${contest.slug}/leaderboard`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-panel-muted px-4 text-sm font-semibold">
                Bảng xếp hạng
              </Link>
            </div>
          </aside>
        </section>
      )}
    </div>
  );
}
