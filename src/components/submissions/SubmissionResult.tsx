import { CheckCircle2, CircleHelp, XCircle } from "lucide-react";
import { ListeningTranscriptCard } from "@/components/questions/ListeningTranscriptCard";
import { ScoreSummary } from "@/components/submissions/ScoreSummary";
import type { SubmissionResultPayload } from "@/lib/problem-types";

export function SubmissionResult({ result, gym = false }: { result: SubmissionResultPayload; gym?: boolean }) {
  return (
    <section className="grid gap-4">
      <ScoreSummary result={result} gym={gym} />
      <div className="grid gap-3">
        {result.answers.map((answer, index) => {
          const Icon = answer.isCorrect === true ? CheckCircle2 : answer.isCorrect === false ? XCircle : CircleHelp;
          const status = answer.isCorrect === true ? "Đúng" : answer.isCorrect === false ? "Sai" : "Chờ chấm";
          const review = gym ? answer.practiceReview ?? answer.readingReview : answer.readingReview;
          const color =
            answer.isCorrect === true ? "text-success" : answer.isCorrect === false ? "text-danger" : "text-warning";

          return (
            <article key={answer.questionId} className="rounded-2xl bg-panel p-4 shadow-[inset_0_0_0_1px_var(--line)]">
              <div className="flex items-start gap-2">
                <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Câu {index + 1}</p>
                  {gym ? <span className={answer.isCorrect === null ? "text-xs text-warning" : "sr-only"}>{status}</span> : <p className="mt-1 text-sm leading-6 text-ink-soft">{answer.feedback}</p>}
                  {review ? (
                    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                      <div className="flex gap-2"><dt>Lựa chọn của bạn</dt><dd className="font-semibold">{review.selected ?? "Bỏ trống"}</dd></div>
                      {review.correct ? <div className="flex gap-2 text-success"><dt>Đáp án đúng</dt><dd className="font-semibold">{review.correct}</dd></div> : null}
                    </dl>
                  ) : null}
                  {answer.listeningKey ? (
                    <dl className="mt-2 text-sm text-success">
                      <div className="flex flex-wrap gap-x-2">
                        <dt>Đáp án đúng</dt><dd className="font-semibold" lang="en">{answer.listeningKey}</dd>
                      </div>
                    </dl>
                  ) : null}
                  {answer.explanation ? (
                    <div className="mt-2 rounded-xl bg-panel-muted px-3 py-2 text-sm leading-6 text-foreground">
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
        <div className="grid gap-3">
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
