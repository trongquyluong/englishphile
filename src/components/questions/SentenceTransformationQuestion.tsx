"use client";

import type { ClientQuestion } from "@/lib/problem-types";
import { QuestionPrompt } from "@/components/questions/QuestionPrompt";
import { transformationFrame, transformationGap } from "@/lib/questions/transformation-presentation";

type Props = {
  question: ClientQuestion;
  value: unknown;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
};

export function SentenceTransformationQuestion({ question, value, onChange, disabled }: Props) {
  const { original, blank } = transformationFrame(question.prompt, question.targetSentence);
  const answer = typeof value === "string" ? value : "";
  const input = blank && question.transformation !== "GAP" ? transformationGap(answer, blank) : answer;

  function change(text: string) {
    const fullAnswer = blank && question.transformation !== "GAP" ? blank.prefix + text + blank.suffix : text;
    onChange(question.id, text.trim() ? fullAnswer : "");
  }

  return (
    <div className="grid gap-2">
      <p lang="en" className="font-medium leading-7 whitespace-pre-line">
        <QuestionPrompt text={original} />{question.keyword ? <> ({question.keyword})</> : null}
      </p>
      <div className="flex items-baseline gap-2" lang="en">
        <span aria-hidden="true">→</span>
        {blank ? (
          <div className="min-w-0 flex-1 leading-[2.8]">
            {blank.prefix}
            <input aria-label="Phần câu còn thiếu" value={input} disabled={disabled} onChange={event => change(event.target.value)}
              className="field min-h-11 w-full max-w-[22rem] align-middle sm:w-2/3" />
            {blank.suffix}
          </div>
        ) : (
          <textarea aria-label="Câu viết lại" value={input} disabled={disabled} onChange={event => change(event.target.value)}
            className="field min-h-20 min-w-0 flex-1 p-3" />
        )}
      </div>
    </div>
  );
}
