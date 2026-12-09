import Link from "next/link";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { ContentStatusBadge, DifficultyBadge, SkillBadge, TopicTag } from "@/components/ui/Badges";
import { HistoryUnavailable } from "@/components/analytics/HistoryUnavailable";
import { requireUser } from "@/lib/auth/session";
import { LEARNER_FEEDBACK } from "@/lib/dto/submission";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

function formatStudentAnswer(value: unknown) {
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => `${key}: ${String(item ?? "")}`)
      .join("; ");
  }

  return String(value ?? "—");
}

export default async function WrongQuestionsPage() {
  const user = await requireUser();
  if (!isListeningLearnerEnabled()) return <HistoryUnavailable />;
  const wrongAnswers = await prisma.submissionAnswer.findMany({
    where: {
      isCorrect: false,
      submission: { userId: user.id },
    },
    select: {
      id: true,
      studentAnswer: true,
      submission: { select: { id: true, mode: true } },
      createdAt: true,
      question: {
        select: {
          skillType: true,
          difficulty: true,
          problem: {
            select: {
              title: true,
              slug: true,
              contentStatus: true,
              problemTopics: { select: { topic: { select: { id: true, name: true } } } },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Câu đã làm sai</h1>
        <p className="mt-2 text-sm text-ink-soft">Xem lại các câu trả lời sai trong bài luyện của bạn.</p>
      </div>

      {wrongAnswers.length ? (
        <div className="grid gap-3">
          {wrongAnswers.map((answer) => (
            <article key={answer.id} className="surface rounded-lg p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <TriangleAlert className="size-5 text-danger" aria-hidden="true" />
                    <SkillBadge skill={answer.question.skillType} />
                    <DifficultyBadge difficulty={answer.question.difficulty} />
                  </div>
                  <h2 className="mt-3 text-lg font-semibold">{answer.question.problem.title}</h2>
                  {answer.question.problem.contentStatus !== "PUBLISHED" ? (
                    <div className="mt-2 flex items-center gap-2">
                      <ContentStatusBadge status={answer.question.problem.contentStatus} />
                      <span className="text-xs text-ink-soft">Nội dung này không còn hiển thị mặc định trong kho bài.</span>
                    </div>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {answer.question.problem.problemTopics.slice(0, 3).map(({ topic }) => (
                      <TopicTag key={topic.id} name={topic.name} />
                    ))}
                  </div>
                  <dl className="mt-4 grid gap-2 text-sm">
                    <div>
                      <dt className="font-semibold">Lần trả lời sai</dt>
                      <dd className="mt-1 text-ink-soft">{formatStudentAnswer(answer.studentAnswer)}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">Phản hồi</dt>
                      <dd className="mt-1 text-ink-soft">{LEARNER_FEEDBACK.incorrect}</dd>
                    </div>
                  </dl>
                </div>
                {answer.question.problem.contentStatus === "PUBLISHED" ? (
                  <Link
                    href={`/problems/${answer.question.problem.slug}`}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-foreground px-4 text-sm font-semibold text-background"
                  >
                    Làm lại bài
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                ) : answer.question.problem.contentStatus === "ARCHIVED" && (answer.submission.mode === "SINGLE_PROBLEM" || answer.submission.mode === "RANDOM_PRACTICE") ? (
                  <Link
                    href={"/problems/" + encodeURIComponent(answer.question.problem.slug) + "?submission=" + encodeURIComponent(answer.submission.id)}
                    className="btn btn-secondary"
                  >
                    Xem lượt đã nộp
                  </Link>
                ) : (
                  <span className="inline-flex min-h-10 items-center justify-center rounded-md bg-panel-muted px-4 text-sm font-semibold text-ink-soft">
                    Đã lưu trữ
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="surface rounded-lg p-8 text-center">
          <h2 className="text-lg font-semibold">Chưa có câu sai</h2>
          <p className="mt-2 text-sm text-ink-soft">Các câu trả lời sai sẽ xuất hiện sau khi bạn nộp bài luyện.</p>
        </div>
      )}
    </div>
  );
}
