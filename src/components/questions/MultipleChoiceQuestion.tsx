"use client";

import type { ClientQuestion } from "@/lib/problem-types";
import { getOptions } from "@/components/questions/question-utils";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";
import { QuestionPrompt } from "@/components/questions/QuestionPrompt";

type Props = {
  question: ClientQuestion;
  value: unknown;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  number?: number;
  used?: Map<string, number[]>;
};

export function MultipleChoiceQuestion({ question, value, onChange, disabled, used, number }: Props) {
  return (
    <>
    {number !== undefined ? <p className="mb-2 text-sm font-semibold"><span className="mr-2 text-ink-soft">Câu {number}.</span><QuestionPrompt text={question.prompt} /></p> : null}
    <ChoiceOptions options={getOptions(question.options)} name={question.id} label={question.prompt}
      value={value} onChange={(id) => onChange(question.id, id)} disabled={disabled} used={used} />
    </>
  );
}
