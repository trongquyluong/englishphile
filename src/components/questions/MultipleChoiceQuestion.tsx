"use client";

import type { ClientQuestion } from "@/lib/problem-types";
import { getOptions } from "@/components/questions/question-utils";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";

type Props = {
  question: ClientQuestion;
  value: unknown;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
  used?: Map<string, number[]>;
};

export function MultipleChoiceQuestion({ question, value, onChange, disabled, used }: Props) {
  return (
    <ChoiceOptions options={getOptions(question.options)} name={question.id} label={question.prompt}
      value={value} onChange={(id) => onChange(question.id, id)} disabled={disabled} used={used} />
  );
}
