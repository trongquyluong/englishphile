"use client";

import type { ClientQuestion } from "@/lib/problem-types";
import { getOptions } from "@/components/questions/question-utils";
import { QuestionPrompt } from "@/components/questions/QuestionPrompt";

type Props = {
  question: ClientQuestion;
  value: unknown;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  number?: number;
};

export function MultipleChoiceQuestion({ question, value, onChange, disabled, number }: Props) {
  const options = getOptions(question.options);

  return (
    <fieldset className="grid gap-3">
      <legend className="text-sm font-semibold leading-6">{number ? <span className="mr-2 text-ink-soft">Câu {number}.</span> : null}<QuestionPrompt text={question.prompt} /></legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label
            key={option.id}
            className="flex min-h-12 cursor-pointer items-start gap-2.5 rounded-lg bg-panel px-3 py-2.5 text-sm shadow-[inset_0_0_0_1px_var(--control-line)] transition-colors duration-150 hover:bg-accent-soft/40 has-checked:bg-accent-soft has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
          >
            <input
              type="radio"
              name={question.id}
              value={option.id}
              checked={value === option.id}
              disabled={disabled}
              onChange={() => onChange(question.id, option.id)}
              className="mt-0.5 size-4 accent-[var(--accent)]"
            />
            <span>
              <span className="font-semibold">{option.id}.</span> {option.text}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
