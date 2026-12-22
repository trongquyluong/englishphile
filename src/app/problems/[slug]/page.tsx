import { notFound, redirect } from "next/navigation";
import { ProblemClient } from "@/components/problems/ProblemClient";
import { classifyProblem, gymBankForSkill, gymPathBySkill, isSentenceRewrite, lexicoDisplayTitle } from "@/lib/gym/catalog";
import { gymLevelForPractice, gymQuestionUnavailable } from "@/lib/gym/publication";
import { ProblemHeader } from "@/components/problems/ProblemHeader";
import { authUrl } from "@/lib/auth/return-destination";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import {
  learnerQuestionPresentationSelect,
  toLearnerProblemDTO,
} from "@/lib/dto/learner-question";
import { getLearnerWritingRubrics } from "@/lib/dto/learner-writing-rubric.server";
import { getLearnerSubmissionResult } from "@/lib/learner-submission-review";
import { submissionStatusLabels } from "@/lib/labels";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { hasListeningContent, isListeningLearnerEnabled } from "@/lib/listening-learner-access";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ submission?: string | string[]; retry?: string }>;
};

export default async function ProblemDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const requestedSubmissionId =
    typeof resolvedSearchParams?.submission === "string"
      ? resolvedSearchParams.submission.trim()
      : Array.isArray(resolvedSearchParams?.submission)
        ? (resolvedSearchParams.submission[0]?.trim() ?? "")
        : "";
  const user = await getCurrentUser();
  if (requestedSubmissionId) {
    if (!user) {
      redirect(authUrl("/auth/sign-in", "/problems/" + encodeURIComponent(slug) + "?submission=" + encodeURIComponent(requestedSubmissionId)));
    }
    const reference = await prisma.problem.findUnique({ where: { slug }, select: { id: true } });
    if (!reference) notFound();
    const saved = await getLearnerSubmissionResult({
      submissionId: requestedSubmissionId, userId: user.id, problemId: reference.id, practiceReview: true,
    });
    if (!saved) notFound();
    redirect("/submissions/" + encodeURIComponent(saved.submissionId));
  }
  const canManageContent = isContentAdminUser(user);

  const problem = await prisma.$transaction(async (tx) => {
    const current = await tx.problem.findUnique({
      where: { slug },
      include: {
        problemTopics: { select: { topic: { select: { name: true } } } },
        questions: {
          where: canManageContent ? undefined : { contentStatus: "PUBLISHED" },
          orderBy: { orderIndex: "asc" },
          select: { ...learnerQuestionPresentationSelect, contentStatus: true, reviewRevision: true },
        },
      },
    });
    if (!current) return null;
    if (current.contentStatus !== "PUBLISHED" && !canManageContent) return null;
    if (!isListeningLearnerEnabled()) {
      if (hasListeningContent(current, current.questions)) return null;
      const boundaryQuestions = await tx.question.findMany({
        where: { problemId: current.id },
        select: { skillType: true, type: true, metadata: true },
      });
      if (hasListeningContent(current, boundaryQuestions)) return null;
    }
    const publishedQuestions = current.questions.filter(question => question.contentStatus === "PUBLISHED");
    const level = gymLevelForPractice(current.gymLevel, current.problemTopics?.map(({ topic }) => topic.name) ?? [], publishedQuestions);
    const errorQuestions = publishedQuestions.some(question => question.type === "ERROR_IDENTIFICATION") ? await tx.question.findMany({
      where: { problemId: current.id, contentStatus: "PUBLISHED", type: "ERROR_IDENTIFICATION" },
      select: { type: true, options: true, prompt: true, answer: true },
    }) : [];
    const practiceClosed = Boolean(current.gymRetirementReason) ||
      gymQuestionUnavailable(publishedQuestions.filter(question => question.type !== "ERROR_IDENTIFICATION"), level) ||
      gymQuestionUnavailable(errorQuestions);
    const active = practiceClosed && user && !resolvedSearchParams?.retry
      ? await tx.timedPracticeAttempt.findUnique({ where: { userId_problemId: { userId: user.id, problemId: current.id } }, select: { closedAt: true } })
      : null;
    const mayResume = active?.closedAt === null;
    const rubricIds = (current.contentStatus === "PUBLISHED" ? publishedQuestions : current.questions).map(({ id }) => id);
    const writingRubrics = await getLearnerWritingRubrics(rubricIds, tx);
    return { ...current, practiceClosed, mayResume, writingRubrics };
  }, { isolationLevel: "RepeatableRead" });

  if (!problem) notFound();

  if (problem.practiceClosed && !problem.mayResume) {
    if (problem.gymReplacementSlug) redirect("/problems/" + encodeURIComponent(problem.gymReplacementSlug));
    if (!canManageContent) notFound();
  }
  const history = user ? await prisma.submission.findMany({
    where: { userId: user.id, problemId: problem.id },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { id: true, status: true, mode: true, score: true, total: true, createdAt: true },
  }) : [];

  const visibleQuestions = problem.contentStatus === "PUBLISHED"
    ? problem.questions.filter((question) => question.contentStatus === "PUBLISHED")
    : problem.questions;
  const writingRubrics = problem.writingRubrics;
  const clientProblem = toLearnerProblemDTO({ ...problem, sourceCollection: null, problemTopics: [], questions: visibleQuestions }, writingRubrics);
  const displayTitle = gymBankForSkill(problem.skillType) === "LEXICO"
    ? lexicoDisplayTitle(problem, classifyProblem(
        problem.skillType, problem.questions.filter(question => question.contentStatus === "PUBLISHED"), [], problem.slug, problem.questionType,
      ).formats)
    : undefined;
  const isTransformation = problem.questions.length > 0 && problem.questions
    .filter(question => question.contentStatus === "PUBLISHED")
    .every(question => isSentenceRewrite(question, problem.skillType));
  const currentQuestionSetVersion = practiceQuestionSetVersion(visibleQuestions, getAuthSecret());

  return (
    <div data-problem-page className="grid gap-5">
      <div data-gym-page-heading><ProblemHeader problem={clientProblem} displayTitle={displayTitle} compact={
        problem.contentStatus === "PUBLISHED" && (problem.skillType === "READING" || problem.skillType === "LISTENING")
      } /></div>
      <ProblemClient
        key={`${problem.id}:${currentQuestionSetVersion}`}
        problem={clientProblem}
        displayTitle={displayTitle}
        backHref={isTransformation ? gymPathBySkill.WRITING : undefined}
        practiceClosed={problem.practiceClosed}
        isAuthenticated={Boolean(user)}
        learnerId={user?.id}
        questionSetVersion={currentQuestionSetVersion}
        restartTimedPractice={resolvedSearchParams?.retry === "1"}
        previewMode={!problem.mayResume && (problem.contentStatus !== "PUBLISHED" || problem.practiceClosed)}
        history={history.map((submission) => ({
          id: submission.id,
          status: submissionStatusLabels[submission.status],
          mode: submission.mode,
          score: submission.score,
          total: submission.total,
          createdAt: submission.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
