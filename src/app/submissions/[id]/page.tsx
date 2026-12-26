import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { ListeningPractice } from "@/components/questions/ListeningPractice";
import { learnerQuestionPresentationSelect, toLearnerQuestionDTO } from "@/lib/dto/learner-question";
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
    select: { problem: { select: { id: true, slug: true, title: true, skillType: true, contentStatus: true, gymRetirementReason: true } } },
  });
  const problem = saved?.problem;
  const available = problem?.contentStatus === "PUBLISHED" && !problem.gymRetirementReason;
  const questions = savedReviewQuestions(result);
  const isListening = problem?.skillType === "LISTENING";
  const current = isListening && available ? await prisma.problem.findFirst({
    where: { id: problem.id, contentStatus: "PUBLISHED", gymRetirementReason: null },
    select: {
      id: true, statement: true, instructions: true, questionType: true,
      questions: { where: { contentStatus: "PUBLISHED" }, orderBy: { orderIndex: "asc" }, select: learnerQuestionPresentationSelect },
    },
  }) : null;
  const listeningQuestions = current?.questions.map(question => toLearnerQuestionDTO(question)) ?? [];
  const byQuestion = new Map(questions.map(question => [question.id, question]));
  const sameQuestionSet = listeningQuestions.length > 0 && listeningQuestions.length === result.answers.length &&
    listeningQuestions.every(({ id, prompt, options }) => {
      const savedQuestion = byQuestion.get(id);
      return savedQuestion?.prompt === prompt && options.length === savedQuestion.options?.length &&
        options.every(({ id: optionId, text }, index) => savedQuestion.options?.[index]?.id === optionId &&
          savedQuestion.options[index].text === text);
    });
  const highlightScope = problem ? `gym-${problem.id}` : `submission-${id}`;
  return (
    <ExamShell title={available ? problem.title : "Kết quả bài luyện"} exitHref="/gym" total={result.total}
      answered={0} confirmExit={false} result={result}
      action={available ? <Link href={`/problems/${encodeURIComponent(problem.slug)}?retry=1`} className="exam-submit btn btn-secondary">Làm lại</Link> : null}>
      {isListening ? <ListeningPractice problem={sameQuestionSet ? current ?? undefined : undefined}
        questions={sameQuestionSet ? listeningQuestions : []} review={result} highlightScope={highlightScope} /> :
        <QuestionWorkspace questions={questions} answers={{}} passages={collectPassages(questions)} review={result}
          highlightScope={highlightScope} />}
    </ExamShell>
  );
}
