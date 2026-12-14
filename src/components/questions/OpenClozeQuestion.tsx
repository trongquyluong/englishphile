"use client";

import type { AnswerMap, ClientQuestion } from "@/lib/problem-types";

type Props = {
  questions: ClientQuestion[];
  answers: AnswerMap;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  singleColumn?: boolean;
};

export function OpenClozeQuestion({ questions, answers, onChange, disabled, singleColumn = false }: Props) {
  const passage = questions.find((question) => question.passage)?.passage;

  return (
    <div className={passage && !singleColumn ? "grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:items-start" : "grid gap-5"}>
      {passage ? (
        <article
          aria-label="Đoạn văn điền từ"
          className={`rounded-2xl border border-line bg-paper p-5 text-[15px] leading-8 text-foreground sm:p-6 ${singleColumn ? "" : "xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7.5rem)] xl:overflow-y-auto"}`}
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-accent">Đoạn văn</p>
          <div className="max-w-[65ch] whitespace-pre-line">{passage}</div>
        </article>
      ) : null}
      <div className={singleColumn ? "grid gap-3" : "grid gap-3 sm:grid-cols-2"}>
        {questions.map((question) => (
          <label key={question.id} data-practice-question={question.id} className="grid gap-2 text-sm font-medium">
            {question.prompt}
            <input
              value={typeof answers[question.id] === "string" ? String(answers[question.id]) : ""}
              disabled={disabled}
              onChange={(event) => onChange(question.id, event.target.value)}
              className="field min-h-11"
              placeholder="Nhập câu trả lời"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
