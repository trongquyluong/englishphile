import Link from "next/link";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { DifficultyBadge, SkillBadge, TopicTag } from "@/components/ui/Badges";
import { HistoryUnavailable } from "@/components/analytics/HistoryUnavailable";
import { requireUser } from "@/lib/auth/session";
import { getStudentWrongQuestionStats } from "@/lib/analytics/student";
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
  const wrongAnswers = await getStudentWrongQuestionStats(user.id, 40);

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="page-title">Câu đã làm sai</h1>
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
                    {answer.current ? <>
                      <SkillBadge skill={answer.current.skillType} />
                      <DifficultyBadge difficulty={answer.current.difficulty} />
                    </> : null}
                  </div>
                  <h2 className="mt-3 text-lg font-semibold">{answer.current?.problem.title ?? "Câu hỏi từ lượt đã nộp"}</h2>
                  {answer.current ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {answer.current.problem.problemTopics.slice(0, 3).map(({ topic }) => (
                        <TopicTag key={topic.id} name={topic.name} />
                      ))}
                    </div>
                  ) : null}
                  <dl className="mt-4 grid gap-2 text-sm">
                    <div>
                      <dt className="font-semibold">Lần trả lời sai</dt>
                      <dd className="mt-1 text-ink-soft">{formatStudentAnswer(answer.studentAnswer)}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold">Phản hồi</dt>
                      <dd className="mt-1 text-ink-soft">{answer.feedback}</dd>
                    </div>
                  </dl>
                </div>
                <Link
                  href={answer.current ? `/problems/${answer.current.problem.slug}` : `/submissions/${answer.submissionId}`}
                  className="btn btn-secondary"
                >
                  {answer.current ? "Làm lại bài" : "Xem lượt đã nộp"}
                  {answer.current ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
                </Link>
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
