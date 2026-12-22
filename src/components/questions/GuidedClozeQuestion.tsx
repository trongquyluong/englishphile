"use client";

import type { AnswerMap, ClientQuestion } from "@/lib/problem-types";
import { MultipleChoiceQuestion } from "@/components/questions/MultipleChoiceQuestion";

type Props = {
  questions: ClientQuestion[];
  answers: AnswerMap;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  singleColumn?: boolean;
};

export function GuidedClozeQuestion({ questions, answers, onChange, disabled, singleColumn = false }: Props) {
  const passage = questions.find((question) => question.passage)?.passage;

  return (
    <div className={passage && !singleColumn ? "grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:items-start" : "grid gap-5"}>
      {passage ? (
        <article
          aria-label="Đoạn văn điền từ"
          className={`rounded-2xl border border-line bg-paper p-5 text-[15px] leading-8 text-foreground sm:p-6 ${singleColumn ? "" : "xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7.5rem)] xl:overflow-y-auto"}`}
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.06em] text-accent">Đoạn văn</p>
          <div className="max-w-[65ch] whitespace-pre-line">{passage}</div>
        </article>
      ) : null}
      <div className="grid gap-5">
        {questions.map((question) => (
          <div key={question.id} data-practice-question={question.id}>
            <MultipleChoiceQuestion
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
