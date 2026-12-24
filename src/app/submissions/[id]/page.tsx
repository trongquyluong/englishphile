import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { collectPassages } from "@/components/exam/exam-questions";
import { savedReviewQuestions } from "@/components/exam/review-model";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth/session";
import { getLearnerSubmissionResult } from "@/lib/learner-submission-review";

export const metadata: Metadata = {
  title: "Kết quả bài luyện",
  robots: { index: false, follow: false },
};

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser("/submissions/" + encodeURIComponent(id));
  const result = await getLearnerSubmissionResult({ submissionId: id, userId: user.id, practiceReview: true });
  if (!result) notFound();

  const saved = await prisma.submission.findFirst({
    where: { id, userId: user.id },
    select: { problem: { select: { id: true, slug: true, title: true, contentStatus: true, gymRetirementReason: true } } },
  });
  const problem = saved?.problem;
  const available = problem?.contentStatus === "PUBLISHED" && !problem.gymRetirementReason;
  const questions = savedReviewQuestions(result);
  return (
    <ExamShell title={available ? problem.title : "Kết quả bài luyện"} exitHref="/gym" total={result.total}
      answered={0} confirmExit={false} result={result}
      action={available ? <Link href={`/problems/${encodeURIComponent(problem.slug)}?retry=1`} className="exam-submit btn btn-secondary">Làm lại</Link> : null}>
      <QuestionWorkspace questions={questions} answers={{}} passages={collectPassages(questions)} review={result}
        highlightScope={problem ? `gym-${problem.id}` : `submission-${id}`} />
    </ExamShell>
  );
}
