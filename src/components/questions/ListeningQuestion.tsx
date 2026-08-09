"use client";

import { Headphones } from "lucide-react";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import type { ClientQuestion } from "@/lib/problem-types";
import {
  isReadyListeningPresentation,
  validateListeningMCQAnswerContract,
  type ListeningOption,
  type ListeningPresentationDTO,
} from "@/lib/questions/listening-contract";

type Props = {
  question: ClientQuestion;
  value?: unknown;
  onChange?: (questionId: string, value: string) => void;
  disabled?: boolean;
  inputName?: string;
};

type ListeningRenderModel =
  | { state: "UNAVAILABLE" }
  | {
      state: "READY";
      presentation: Extract<ListeningPresentationDTO, { state: "READY" }>;
      options: ListeningOption[];
    };

export function getListeningRenderModel(
  question: ClientQuestion,
): ListeningRenderModel {
  const presentation = isReadyListeningPresentation(
    question.listeningPresentation,
  )
    ? question.listeningPresentation
    : null;
  if (!presentation) {
    return { state: "UNAVAILABLE" };
  }
  if (question.type === "LISTENING_MCQ") {
    const optionContract = validateListeningMCQAnswerContract(question.options, {
      correctOptionId: "A",
    });
    if (
      optionContract.issues.some((candidate) =>
        candidate.path.startsWith("options"),
      )
    ) {
      return { state: "UNAVAILABLE" };
    }
    return { state: "READY", presentation, options: optionContract.options };
  }
  if (question.type !== "LISTENING_SHORT_ANSWER") {
    return { state: "UNAVAILABLE" };
  }
  return { state: "READY", presentation, options: [] };
}

export function ListeningQuestion({
  question,
  value,
  onChange,
  disabled = false,
  inputName,
}: Props) {
  const model = getListeningRenderModel(question);
  const presentation = model.state === "READY" ? model.presentation : null;
  const headingId = `listening-heading-${question.id}`;
  const answerName = inputName ?? question.id;
  const playerPresentation: ListeningPresentationDTO = presentation ?? {
    state: "UNAVAILABLE",
    messageCode: "LISTENING_MEDIA_UNAVAILABLE",
  };

  return (
    <div className="grid gap-4 rounded-2xl bg-panel-muted p-4">
      <div className="flex items-start gap-2">
        <Headphones className="mt-0.5 size-5 text-accent" aria-hidden="true" />
        <div className="grid gap-1">
          <h3 className="text-sm font-semibold" id={headingId}>
            Bài nghe
          </h3>
        </div>
      </div>

      <p className="text-sm font-semibold leading-6 whitespace-pre-line">
        {question.prompt}
      </p>

      <ListeningMediaPlayer presentation={playerPresentation} disabled={disabled}>
        {model.state === "READY" ? (
          question.type === "LISTENING_MCQ" ? (
            <fieldset className="grid gap-3">
              <legend className="sr-only">Chọn một đáp án cho câu hỏi nghe</legend>
              <div className="grid gap-2">
                {model.options.map((option) => (
                  <label
                    key={option.id}
                    className="flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl bg-panel px-4 py-3 text-sm shadow-[inset_0_0_0_1px_var(--line-strong)] transition-[background-color,box-shadow] duration-150 hover:bg-accent-soft/40"
                  >
                    <input
                      type="radio"
                      name={answerName}
                      value={option.id}
                      checked={onChange ? value === option.id : undefined}
                      required={Boolean(inputName)}
                      disabled={disabled}
                      onChange={
                        onChange
                          ? () => onChange(question.id, option.id)
                          : undefined
                      }
                      className="mt-0.5 size-4 accent-[var(--accent)]"
                    />
                    <span>
                      <span className="font-semibold">{option.id}.</span>{" "}
                      {option.text}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label
              htmlFor={`listening-answer-${question.id}`}
              className="grid gap-2 text-sm font-medium"
            >
              Câu trả lời
              <input
                id={`listening-answer-${question.id}`}
                name={answerName}
                value={onChange && typeof value === "string" ? value : undefined}
                required={Boolean(inputName)}
                maxLength={120}
                autoComplete="off"
                disabled={disabled}
                onChange={
                  onChange
                    ? (event) => onChange(question.id, event.target.value)
                    : undefined
                }
                className="field min-h-11 w-full"
                placeholder="Nhập câu trả lời"
              />
            </label>
          )
        ) : null}
      </ListeningMediaPlayer>
    </div>
  );
}
