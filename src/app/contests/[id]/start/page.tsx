import { redirect } from "next/navigation";
import type { ContestAttempt } from "@prisma/client";
import { submitContestAction } from "@/app/contests/actions";
import { ContestWorkspace } from "@/components/contests/ContestWorkspace";
import { BuilderSection, ProblemSection } from "@/components/contests/ContestSections";
import { isContentAdminUser, requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import { findContestByIdOrSlug } from "@/lib/contests";
import { prisma } from "@/lib/prisma";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ContestStartPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(id)}/start`, query));
  const attemptId = typeof query.attempt === "string" ? query.attempt : "";
  const error = typeof query.error === "string" ? query.error : "";
  const isPreview = query.preview === "1" && isContentAdminUser(user);
  const contest = await findContestByIdOrSlug(id);
  if (!contest) redirect("/contests");

  // Admin preview renders the candidate view without an attempt; nothing is saved.
  let attempt: ContestAttempt | null = null;
  if (!isPreview) {
    if (!attemptId) redirect(`/contests/${contest.slug}`);
    attempt = await prisma.contestAttempt.findFirst({
      where: { id: attemptId, contestId: contest.id, userId: user.id },
    });
    if (!attempt) redirect(`/contests/${contest.slug}`);
    if (attempt.status !== "IN_PROGRESS") redirect(`/contests/${contest.slug}/result?attempt=${attempt.id}`);
  }

  const counts = [
    ...contest.problems.map(({ problem }) => problem.questions.length),
    ...contest.sections.map((section) => section.questions.length),
  ];
  const offsets = [0];
  for (const count of counts) offsets.push(offsets[offsets.length - 1] + count);
  const sections = [
    ...contest.problems.map((contestProblem, index) => ({
      id: `problem-${contestProblem.id}`,
      title: contestProblem.problem.title,
      content: <ProblemSection contestProblem={contestProblem} problemIndex={index} questionOffset={offsets[index]} />,
    })),
    ...contest.sections.map((section, index) => ({
      id: `section-${section.id}`,
      title: section.title,
      content: <BuilderSection section={section} globalQuestionOffset={offsets[contest.problems.length + index]} />,
    })),
  ];

  return <ContestWorkspace title={contest.title} contestId={contest.id}
    returnHref={attempt ? `/contests/${contest.slug}` : `/admin/contests-builder/${contest.id}/edit`}
    attempt={attempt ? { id: attempt.id, startedAt: attempt.startedAt.toISOString() } : undefined}
    durationMinutes={contest.durationMinutes} initialNowMs={new Date().getTime()} error={error}
    total={offsets[offsets.length - 1]} sections={sections} submitAction={submitContestAction} />;
}
