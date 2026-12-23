import { useId, type ReactNode } from "react";
import { ExamText } from "@/components/exam/ExamText";
import { isAnswered, isGapPrompt, type ExamQuestion } from "@/components/exam/exam-questions";

export function QuestionCard({ question, answer, prompt, status, header, children }: {
  question: ExamQuestion;
  answer: unknown;
  prompt?: string | null;
  status?: string;
  header?: ReactNode;
  children?: ReactNode;
}) {
  const headingId = useId();
  const done = isAnswered(answer);
  const gap = isGapPrompt(prompt);
  return (
    <section data-question-id={question.id} data-review-tone={status} aria-labelledby={headingId} tabIndex={-1}
      className={`exam-question min-w-0 rounded-xl border border-line bg-panel px-3 ${status ? "review-question py-2.5" : gap ? "py-1.5" : "py-2.5"}`}>
      <h2 id={headingId} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-6">
        <span className={`shrink-0 rounded-md px-1.5 text-xs font-semibold tabular-nums ${done ? "bg-accent-soft text-accent-strong" : "bg-panel-muted text-ink-soft"}`}>
          Câu {question.number}{status ? null : <span className="sr-only">{done ? ", đã trả lời" : ", chưa trả lời"}</span>}
        </span>
        {prompt ? <span className={`min-w-0 whitespace-pre-line break-words ${gap ? "text-xs text-ink-soft" : "font-medium"}`}><ExamText text={prompt} formatted={question.formatted} /></span> : null}
        {header}
      </h2>
      {children ? <div className="mt-1.5 min-w-0">{children}</div> : null}
    </section>
  );
}
