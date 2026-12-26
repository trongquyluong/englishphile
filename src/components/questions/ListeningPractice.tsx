"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import type { AnswerMap, ClientQuestion } from "@/lib/problem-types";
import { listeningExerciseDirections } from "@/lib/questions/listening-contract";
import { ListeningPracticePlayer, type ReadyListening } from "./ListeningPracticePlayer";
import { getListeningRenderModel, ListeningQuestion } from "./ListeningQuestion";

export function collectListeningAssets(questions: ClientQuestion[]) {
  const byQuestion = new Map<string, ReadyListening>();
  const assets = new Map<string, ReadyListening>();
  const conflicts = new Set<string>();

  for (const question of questions) {
    const model = getListeningRenderModel(question);
    if (model.state !== "READY") continue;
    const media = model.presentation;
    const current = assets.get(media.src);
    if (current && (current.durationMs !== media.durationMs || current.attributionText !== media.attributionText || current.mimeType !== media.mimeType)) conflicts.add(media.src);
    if (!current) assets.set(media.src, media);
    byQuestion.set(question.id, media);
  }

  for (const src of conflicts) assets.delete(src);
  return { byQuestion, assets: [...assets.values()], conflicts };
}

export function ListeningPractice({ questions, answers, onChange, disabled, instruction }: {
  questions: ClientQuestion[];
  answers: AnswerMap;
  onChange: (questionId: string, value: unknown) => void;
  disabled?: boolean;
  instruction: ReactNode;
}) {
  const { assets, byQuestion, conflicts } = useMemo(() => collectListeningAssets(questions), [questions]);
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const active = assets.find(({ src }) => src === selected) ?? assets[0];
  const activeSrc = active?.src;
  const matchingBank = questions.find(question => byQuestion.get(question.id)?.matching)?.options;
  const setMediaFailure = useCallback((isFailed: boolean) => {
    if (!activeSrc) return;
    setFailed((current) => {
      if (current.has(activeSrc) === isFailed) return current;
      const next = new Set(current);
      if (isFailed) next.add(activeSrc);
      else next.delete(activeSrc);
      return next;
    });
  }, [activeSrc]);
  const english = questions.some(({ id }) => byQuestion.get(id)?.exerciseGroup);

  const stimulus = active ? <div className="grid gap-3 p-3">
    {assets.length > 1 ? <label className="grid gap-1 text-sm font-semibold">
      Chọn bản ghi
      <select className="field min-h-11 w-full max-w-sm" value={active?.src} onChange={(event) => setSelected(event.target.value)}>
        {assets.map((asset, index) => <option key={asset.src} value={asset.src}>{asset.partLabel || "Bản ghi " + (index + 1)}</option>)}
      </select>
    </label> : null}
    <ListeningPracticePlayer key={active.src} asset={active} onFailure={setMediaFailure} />
  </div> : null;
  return <QuestionWorkspace questions={questions.map(({ id, prompt }, index) => ({ id, prompt, number: index + 1 }))}
    answers={answers} stimulus={stimulus}>
    {conflicts.size ? <p role="status" className="text-sm font-medium text-danger">Thông tin bản ghi không khớp. Các câu liên quan tạm thời chưa thể trả lời.</p> : null}
    <div lang={english ? "en" : undefined} className="grid gap-4">
      {instruction}
      {matchingBank?.length ? <ul lang="en" aria-label="Các lựa chọn để ghép"
        className="grid gap-2 rounded-xl bg-panel-muted p-4 text-sm leading-6 text-ink">
        {matchingBank.map(({ id, text }) => <li key={id} className="flex gap-2">
          <strong className="text-accent-strong">{id}.</strong><span className="min-w-0 break-words">{text}</span>
        </li>)}
      </ul> : null}
      {questions.map((question, index) => {
        const media = byQuestion.get(question.id);
        const group = media?.exerciseGroup;
        return <div key={question.id} data-practice-question={question.id} data-question-id={question.id} tabIndex={-1} className="grid gap-2">
          {group && group !== byQuestion.get(questions[index - 1]?.id)?.exerciseGroup
            ? <h2 className="mt-2 text-base font-semibold text-accent-strong">{listeningExerciseDirections[group]}</h2>
            : null}
          <ListeningQuestion question={question} number={index + 1} inlineAudio={false} english={Boolean(group)} value={answers[question.id]}
            matchingBankVisible={question.options?.length === matchingBank?.length && question.options?.every((option, optionIndex) =>
              option.id === matchingBank?.[optionIndex]?.id && option.text === matchingBank?.[optionIndex]?.text)}
            onChange={onChange} disabled={disabled}
            mediaUnavailable={!media || conflicts.has(media.src) || failed.has(media.src)} />
        </div>;
      })}
    </div>
  </QuestionWorkspace>;
}
