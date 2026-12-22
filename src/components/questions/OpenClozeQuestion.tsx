"use client";

import type { ClientQuestion } from "@/lib/problem-types";

export function OpenClozeQuestion({ question, value, onChange, disabled }: {
  question: ClientQuestion;
  value: unknown;
  onChange: (questionId: string, value: string) => void;
  disabled?: boolean;
}) {
  return (
    <input
      aria-label={question.prompt}
      value={typeof value === "string" ? value : ""}
      disabled={disabled}
      onChange={(event) => onChange(question.id, event.target.value)}
      className="field min-h-11 w-full max-w-xs"
      placeholder="Nhập câu trả lời"
    />
  );
}
