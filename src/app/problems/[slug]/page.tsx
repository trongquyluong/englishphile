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
import { questionSetVersion } from "@/lib/question-set-version";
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
  if (requestedSubmissionId && !user) {
    redirect(authUrl("/auth/sign-in", "/problems/" + encodeURIComponent(slug) + "?submission=" + encodeURIComponent(requestedSubmissionId)));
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
          select: { ...learnerQuestionPresentationSelect, contentStatus: true, updatedAt: true },
        },
      },
    });
    if (!current) return null;
    const ownerReview = current.contentStatus === "ARCHIVED" && user && requestedSubmissionId;
    if (current.contentStatus !== "PUBLISHED" && !canManageContent && !ownerReview) return null;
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
    const active = practiceClosed && !requestedSubmissionId && user && !resolvedSearchParams?.retry
      ? await tx.timedPracticeAttempt.findUnique({ where: { userId_problemId: { userId: user.id, problemId: current.id } }, select: { closedAt: true } })
      : null;
    const mayResume = active?.closedAt === null;
    return { ...current, practiceClosed, mayResume };
  }, { isolationLevel: "RepeatableRead" });

  if (!problem) notFound();

  if (problem.practiceClosed && !problem.mayResume && !requestedSubmissionId) {
    if (problem.gymReplacementSlug) redirect("/problems/" + encodeURIComponent(problem.gymReplacementSlug));
    if (!canManageContent) notFound();
  }
  const reviewOnly = problem.contentStatus === "ARCHIVED" && Boolean(requestedSubmissionId);
  const [history, initialResult] = user
    ? await Promise.all([
        prisma.submission.findMany({
          where: { userId: user.id, problemId: problem.id, ...(reviewOnly ? { mode: { in: ["SINGLE_PROBLEM", "RANDOM_PRACTICE"] } } : {}) },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
        (problem.contentStatus === "PUBLISHED" || reviewOnly) && requestedSubmissionId
          ? getLearnerSubmissionResult({
              submissionId: requestedSubmissionId,
              userId: user.id,
              problemId: problem.id,
              practiceReview: true,
              ...(reviewOnly ? { archivedOnly: true } : {}),
            })
          : Promise.resolve(null),
      ])
    : [[], null];

  if (requestedSubmissionId && !initialResult) notFound();

  // The learner submission API scores only published questions. An admin can
  // inspect an unpublished problem, but cannot persist its preview.
  const visibleQuestions = reviewOnly ? [] : problem.contentStatus === "PUBLISHED"
    ? problem.questions.filter((question) => question.contentStatus === "PUBLISHED")
    : problem.questions;
  const writingRubrics = await getLearnerWritingRubrics(
    visibleQuestions.map((question) => question.id),
  );
  const clientProblem = toLearnerProblemDTO({ ...problem, sourceCollection: null, problemTopics: [], questions: visibleQuestions }, writingRubrics);
  const displayTitle = gymBankForSkill(problem.skillType) === "LEXICO"
    ? lexicoDisplayTitle(problem, classifyProblem(
        problem.skillType, problem.questions.filter(question => question.contentStatus === "PUBLISHED"), [], problem.slug, problem.questionType,
      ).formats)
    : undefined;
  const isTransformation = problem.questions.length > 0 && problem.questions
    .filter(question => question.contentStatus === "PUBLISHED")
    .every(question => isSentenceRewrite(question, problem.skillType));
  const currentQuestionSetVersion = questionSetVersion(visibleQuestions, getAuthSecret());

  return (
    <div className="grid gap-5">
      <div data-gym-page-heading><ProblemHeader problem={clientProblem} displayTitle={displayTitle} questionCount={initialResult?.answers.length} compact={
        !initialResult && problem.contentStatus === "PUBLISHED" && (problem.skillType === "READING" || problem.skillType === "LISTENING")
      } /></div>
      <ProblemClient
        key={`${problem.id}:${currentQuestionSetVersion}:${requestedSubmissionId}`}
        problem={clientProblem}
        displayTitle={displayTitle}
        backHref={isTransformation ? gymPathBySkill.WRITING : undefined}
        practiceClosed={problem.practiceClosed}
        isAuthenticated={Boolean(user)}
        learnerId={user?.id}
        questionSetVersion={currentQuestionSetVersion}
        restartTimedPractice={resolvedSearchParams?.retry === "1"}
        reviewOnly={reviewOnly}
        previewMode={!requestedSubmissionId && !problem.mayResume && (problem.contentStatus !== "PUBLISHED" || problem.practiceClosed)}
        initialResult={initialResult ?? undefined}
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
