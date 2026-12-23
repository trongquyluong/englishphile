"use client";

import { useId } from "react";
import { ExamText } from "@/components/exam/ExamText";
import { Check, X } from "lucide-react";
import type { Option } from "@/lib/problem-types";
import { optionDisplay, optionLayout } from "@/components/exam/exam-questions";

export function ChoiceOptions({
  options, name, label, value, onChange, disabled, used, required, review, formatted,
}: {
  options: Option[];
  name: string;
  label: string;
  value?: unknown;
  onChange?: (id: string) => void;
  disabled?: boolean;
  used?: Map<string, number[]>;
  required?: boolean;
  formatted?: boolean;
  review?: { selectedId?: string; correctOptionId?: string; correctOptionIds?: string[]; markedWrong: boolean };
}) {
  const descriptionId = useId();
  const display = options.map(optionDisplay);
  const layout = optionLayout(display);

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className={layout === "list" ? "grid gap-1.5" : layout === "token" ? "flex flex-wrap gap-1 md:gap-1.5" : "flex flex-wrap gap-2"}>
        {display.map((option, index) => {
          const size = `relative flex rounded-md text-sm ${layout === "list" ? "min-h-10 items-start gap-2.5 px-3 py-2.5" : `min-h-9 items-center justify-center gap-1 px-2.5 font-medium max-md:min-h-10 ${layout === "token" ? "min-w-10" : ""}`}`;
          const words = (
            <>
              {layout === "list" && !option.labelOnly ? <span className="shrink-0 font-semibold">{option.id}.</span> : null}
              <span className="min-w-0 whitespace-pre-line break-words"><ExamText text={option.display} formatted={formatted} /></span>
            </>
          );
          if (review) {
            const selected = option.id === review.selectedId;
            const verified = option.id === review.correctOptionId || review.correctOptionIds?.includes(option.id);
            const wrong = selected && review.markedWrong;
            const Icon = verified ? Check : wrong ? X : null;
            return (
              <div key={option.id} data-density={layout} data-review-tone={verified ? "correct" : wrong ? "wrong" : selected ? "ungraded" : undefined}
                className={`review-choice ${size}`}>
                {Icon ? <Icon aria-hidden="true" size={15} className={layout === "list" ? "mt-0.5 shrink-0" : "shrink-0"} /> : null}
                {words}
                {verified ? <span className="sr-only">Đáp án đúng</span> : null}
                {selected && !verified ? <span className={layout === "list" ? "ml-auto shrink-0 text-xs font-semibold" : "sr-only"}>Bạn chọn</span> : null}
              </div>
            );
          }
          const usedAt = used?.get(option.id);
          const description = usedAt?.length ? `Đã chọn ở ${usedAt.map((number) => `Câu ${number}`).join(", ")}` : undefined;
          const descriptionTarget = description ? `${descriptionId}-${index}` : undefined;
          return (
            <label key={option.id} title={description} data-density={layout} data-used={description ? "" : undefined}
              className={`exam-choice cursor-pointer bg-panel ${size}`}>
              <input type="radio" name={name} value={option.id} checked={onChange ? value === option.id : undefined}
                required={required} disabled={disabled} onChange={onChange ? () => onChange(option.id) : undefined}
                aria-label={description ? option.display : undefined}
                aria-describedby={descriptionTarget}
                className={layout === "list" ? "mt-0.5 size-4 shrink-0 accent-accent" : "sr-only"} />
              {words}
              {description ? (
                <>
                  <span aria-hidden="true" className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-ink-soft" />
                  <span id={descriptionTarget} className="sr-only">{description}</span>
                </>
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
