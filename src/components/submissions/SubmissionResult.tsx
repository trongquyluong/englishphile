import { CheckCircle2, CircleHelp, XCircle } from "lucide-react";
import { ListeningTranscriptCard } from "@/components/questions/ListeningTranscriptCard";
import { ScoreSummary } from "@/components/submissions/ScoreSummary";
import type { SubmissionResultPayload } from "@/lib/problem-types";

export function SubmissionResult({ result, gym = false }: { result: SubmissionResultPayload; gym?: boolean }) {
  return (
    <section aria-label="Kết quả nộp bài" className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(13rem,0.33fr)_minmax(0,1fr)]">
      <ScoreSummary result={result} gym={gym} />
      <div className="ruled-list bg-panel">
        {result.answers.map((answer, index) => {
          const Icon = answer.isCorrect === true ? CheckCircle2 : answer.isCorrect === false ? XCircle : CircleHelp;
          const status = answer.isCorrect === true ? "Đúng" : answer.isCorrect === false ? "Sai" : "Chờ chấm";
          const review = gym ? answer.practiceReview ?? answer.readingReview : answer.readingReview;
          const color =
            answer.isCorrect === true ? "text-success" : answer.isCorrect === false ? "text-danger" : "text-warning";

          return (
            <article key={answer.questionId} className="min-w-0 p-4 sm:p-5">
              <div className="flex items-start gap-2">
                <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Câu {index + 1}</p>
                  {gym ? <span className={color + " text-sm"}>{status}</span> : <p className="mt-1 text-sm leading-6 text-ink-soft">{answer.feedback}</p>}
                  {review ? (
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div className="min-w-0 wrap-anywhere"><dt className="text-ink-soft">Câu trả lời của bạn</dt><dd className="font-semibold">{review.selected ?? "Bỏ trống"}</dd></div>
                      {review.correct ? <div className="min-w-0 wrap-anywhere text-success"><dt>Đáp án đúng</dt><dd className="font-semibold">{review.correct}</dd></div> : null}
                    </dl>
                  ) : null}
                  {answer.reviewUnavailable ? (
                    <div className="mt-3 text-sm text-ink-soft">
                      <p>Chưa có lời giải được lưu cho lượt này.</p>
                      <p className="mt-1 whitespace-pre-wrap wrap-anywhere">Câu trả lời của bạn: {answer.studentResponse || "Bỏ trống"}</p>
                    </div>
                  ) : null}
                  {answer.listeningKey ? (
                    <dl className="mt-2 text-sm text-success">
                      <div className="flex flex-wrap gap-x-2">
                        <dt>Đáp án đúng</dt><dd className="font-semibold" lang="en">{answer.listeningKey}</dd>
                      </div>
                    </dl>
                  ) : null}
                  {answer.explanation ? (
                    <div className="mt-3 border-t border-line py-2 text-sm leading-6 text-foreground">
                      <p className="text-xs font-semibold text-ink-soft">Lời giải</p>
                      <p className="mt-1 whitespace-pre-line">{answer.explanation}</p>
                    </div>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {result.listeningTranscripts?.length ? (
        <div className="grid gap-3 lg:col-start-2">
          {result.listeningTranscripts.map((transcript, index) => (
            <ListeningTranscriptCard
              key={`${transcript.partLabel ?? "listening"}-${index}`}
              {...transcript}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
