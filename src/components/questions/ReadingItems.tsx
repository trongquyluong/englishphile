"use client";

import type { AnswerMap, ClientQuestion } from "@/lib/problem-types";
import { MultipleChoiceQuestion } from "./MultipleChoiceQuestion";

export type ReadingItem = { question: ClientQuestion; number: number };

export function ReadingItems({ items, answers, onChange, disabled }: {
  items: ReadingItem[];
  answers: AnswerMap;
  onChange: (id: string, value: string) => void;
  disabled?: boolean;
}) {
  const groups: ReadingItem[][] = [];
  for (const item of items) {
    const preceding = groups.at(-1);
    if (preceding && preceding[0].question.readingTask?.id === item.question.readingTask?.id) preceding.push(item);
    else groups.push([item]);
  }

  return groups.map(group => {
    const first = group[0].question;
    const task = first.readingTask;
    const options = first.options;
    const sharedBank = task?.bank && options.length > 1 && group.every(({ question }) =>
      question.options.length === options.length && question.options.every((option, index) =>
        option.id === options[index].id && option.text === options[index].text,
      ),
    );
    const bankId = "reading-bank-" + first.id;

    return (
      <section key={first.id} className="grid min-w-0 gap-4">
        {task?.directions ? <p className="text-sm leading-6">{task.directions}</p> : null}
        {sharedBank ? (
          <div id={bankId} className="grid gap-2 rounded-xl border border-line bg-paper p-4">
            <h3 className="text-sm font-semibold">Lựa chọn chung</h3>
            {task.useOnce ? <p className="text-xs text-ink-soft">Mỗi lựa chọn chỉ dùng một lần.</p> : null}
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
              {options.map(option => <div key={option.id} className="contents">
                <dt className="font-semibold">{option.id}</dt>
                <dd lang="en" className="break-words">{option.text}</dd>
              </div>)}
            </dl>
          </div>
        ) : null}
        {group.map(({ question, number }) => {
          const value = answers[question.id];
          const selected = typeof value === "string" ? value : "";
          if (sharedBank) {
            const unavailable = new Set(task.useOnce
              ? group.flatMap(item => item.question.id === question.id ? [] : [answers[item.question.id]])
              : []);
            return <label key={question.id} data-practice-question={question.id} className="grid gap-2 text-sm font-semibold">
              <span>Câu {number}. {question.prompt}</span>
              <select
                aria-describedby={bankId}
                className="field min-h-11 w-full"
                value={selected}
                disabled={disabled}
                onChange={event => onChange(question.id, event.target.value)}
              >
                <option value="">Chọn đáp án</option>
                {options.map(option => <option key={option.id} value={option.id} disabled={unavailable.has(option.id)}>{option.id}</option>)}
              </select>
            </label>;
          }
          if (question.type === "OPEN_CLOZE" || question.type === "SHORT_ANSWER") {
            return <label key={question.id} data-practice-question={question.id} className="grid gap-2 text-sm font-semibold">
              <span>Câu {number}. {question.prompt}</span>
              <input className="field min-h-11" value={selected} disabled={disabled}
                onChange={event => onChange(question.id, event.target.value)} />
            </label>;
          }
          return <div key={question.id} data-practice-question={question.id}><MultipleChoiceQuestion question={question} number={number} value={selected} onChange={onChange} disabled={disabled} /></div>;
        })}
      </section>
    );
  });
}
