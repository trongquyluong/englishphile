import { notFound } from "next/navigation";
import { ProblemClient } from "@/components/problems/ProblemClient";
import { ProblemHeader } from "@/components/problems/ProblemHeader";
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
  searchParams?: Promise<{ submission?: string | string[] }>;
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
  const canManageContent = isContentAdminUser(user);

  const problem = await prisma.$transaction(async (tx) => {
    const current = await tx.problem.findUnique({
      where: { slug },
      include: {
        sourceCollection: { select: { name: true } },
        problemTopics: { include: { topic: { select: { name: true, slug: true } } } },
        questions: {
          where: canManageContent ? undefined : { contentStatus: "PUBLISHED" },
          orderBy: { orderIndex: "asc" },
          select: { ...learnerQuestionPresentationSelect, contentStatus: true, updatedAt: true },
        },
      },
    });
    if (!current || (current.contentStatus !== "PUBLISHED" && !canManageContent)) return null;
    if (!isListeningLearnerEnabled()) {
      if (hasListeningContent(current, current.questions)) return null;
      const boundaryQuestions = await tx.question.findMany({
        where: { problemId: current.id },
        select: { skillType: true, type: true, metadata: true },
      });
      if (hasListeningContent(current, boundaryQuestions)) return null;
    }
    return current;
  }, { isolationLevel: "RepeatableRead" });

  if (!problem) notFound();

  const [history, initialResult] = user
    ? await Promise.all([
        prisma.submission.findMany({
          where: { userId: user.id, problemId: problem.id },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
        problem.contentStatus === "PUBLISHED" && requestedSubmissionId
          ? getLearnerSubmissionResult({
              submissionId: requestedSubmissionId,
              userId: user.id,
              problemId: problem.id,
            })
          : Promise.resolve(null),
      ])
    : [[], null];

  // The learner submission API scores only published questions. An admin can
  // inspect an unpublished problem, but cannot persist its preview.
  const visibleQuestions = problem.contentStatus === "PUBLISHED"
    ? problem.questions.filter((question) => question.contentStatus === "PUBLISHED")
    : problem.questions;
  const writingRubrics = await getLearnerWritingRubrics(
    visibleQuestions.map((question) => question.id),
  );
  const clientProblem = toLearnerProblemDTO({ ...problem, questions: visibleQuestions }, writingRubrics);
  const currentQuestionSetVersion = questionSetVersion(visibleQuestions, getAuthSecret());

  return (
    <div className="grid gap-5">
      <ProblemHeader problem={clientProblem} />
      <ProblemClient
        key={`${problem.id}:${currentQuestionSetVersion}`}
        problem={clientProblem}
        isAuthenticated={Boolean(user)}
        learnerId={user?.id}
        questionSetVersion={currentQuestionSetVersion}
        previewMode={problem.contentStatus !== "PUBLISHED"}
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
