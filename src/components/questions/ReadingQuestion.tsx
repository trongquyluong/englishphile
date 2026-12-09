"use client";

import type { ReactNode } from "react";
import type { AnswerMap, ClientQuestion } from "@/lib/problem-types";
import { MultipleChoiceQuestion } from "@/components/questions/MultipleChoiceQuestion";

type Props = {
  questions: ClientQuestion[];
  answers: AnswerMap;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  instruction?: ReactNode;
};

export function ReadingQuestion({ questions, answers, onChange, disabled, instruction }: Props) {
  const passages = new Map<string, { question: ClientQuestion; number: number }[]>();
  let currentPassage = questions.find(question => question.passage?.trim())?.passage?.trim() ?? "";
  questions.forEach((question, index) => {
    currentPassage = question.passage?.trim() || currentPassage;
    const group = passages.get(currentPassage) ?? [];
    group.push({ question, number: index + 1 });
    passages.set(currentPassage, group);
  });

  return (
    <div className="grid min-w-0 gap-8">
      {[...passages].map(([passage, group], index) => {
        const passageId = "reading-passage-" + (index + 1);
        return (
          <section key={group[0].question.id} className={passage ? "grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-8" : "grid min-w-0 gap-5"}>
            {passage ? (
              <article
                id={passageId}
                tabIndex={0}
                aria-label="Đoạn văn đọc hiểu"
                lang="en"
                className="min-w-0 scroll-mt-24 rounded-xl border border-line bg-paper p-4 font-serif text-[17px] leading-[1.7] wrap-break-word focus-visible:outline focus-visible:outline-accent sm:p-6 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto"
              >
                <div className="mx-auto max-w-[68ch] whitespace-pre-line">{passage}</div>
              </article>
            ) : null}
            <div className="grid min-w-0 gap-6">
              {index === 0 ? instruction : null}
              {group.map(({ question, number }) => (
                <MultipleChoiceQuestion key={question.id} question={question} number={number} value={answers[question.id]} onChange={onChange} disabled={disabled} />
              ))}
              {passage && passage.length > 900 ? (
                <a href={"#" + passageId} onClick={() => document.getElementById(passageId)?.focus()} className="justify-self-start text-sm font-semibold text-accent underline lg:hidden">Về đoạn văn</a>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
