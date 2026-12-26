"use client";

import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { highlightStorageKey } from "@/components/exam/passage-highlights";
import { savedReviewQuestions, type ReviewRow } from "@/components/exam/review-model";
import { WorkspacePassage } from "@/components/exam/WorkspacePassage";
import type { AnswerMap, ClientProblem, ClientQuestion, Option, SubmissionResultPayload } from "@/lib/problem-types";
import { practiceDirections } from "@/lib/problems/practice-copy";
import { listeningExerciseDirections } from "@/lib/questions/listening-contract";
import { ListeningPracticePlayer, type ReadyListening } from "./ListeningPracticePlayer";
import { getListeningRenderModel, ListeningQuestion } from "./ListeningQuestion";

type ListeningProblem = Pick<ClientProblem, "id" | "statement" | "instructions" | "questionType">;
const emptyAnswers: AnswerMap = {};
const reviewAnnotations = new Map<string, ReviewRow>();
const numberedBlank = /\{\{(\d+)\}\}|(?:\((\d+)\)|\[(\d+)\])[ \t]*_{2,}/g;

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

function splitListeningStatement(statement: string, questions: ClientQuestion[], byQuestion: Map<string, ReadyListening>) {
  const blocks = statement.trim().split(/\r?\n[ \t]*\r?\n/);
  const firstNotesBlock = blocks.findIndex((block) => Boolean(block.match(numberedBlank)));
  if (firstNotesBlock < 0 || !questions.some(({ id }) => byQuestion.get(id)?.gapFill || byQuestion.get(id)?.exerciseGroup?.startsWith("NOTES_"))) {
    return { instruction: statement, passage: "" };
  }
  // Wave packs store the directions in the first paragraph, then the complete notes.
  const passageStart = firstNotesBlock > 0 ? 1 : 0;
  return {
    instruction: blocks.slice(0, passageStart).join("\n\n"),
    passage: blocks.slice(passageStart).join("\n\n").replace(numberedBlank, (_, raw, parenthesized, bracketed) => `(${raw ?? parenthesized ?? bracketed}) ______`),
  };
}

function ListeningContextTabs({ exercise, transcript }: { exercise: ReactNode; transcript: ReactNode }) {
  const id = useId();
  const [selected, setSelected] = useState<"exercise" | "transcript">("exercise");
  const tabs = [{ key: "exercise", label: "Đề bài" }, { key: "transcript", label: "Transcript" }] as const;

  return <>
    <div role="tablist" aria-label="Nội dung bài nghe" className="flex gap-1 border-b border-line px-3 py-1">
      {tabs.map(({ key, label }) => <button key={key} id={`${id}-${key}`} type="button" role="tab"
        aria-selected={selected === key} aria-controls={`${id}-${key}-panel`} tabIndex={selected === key ? 0 : -1}
        className="min-h-10 rounded-md px-3 text-sm font-semibold aria-selected:bg-accent-soft aria-selected:text-accent-strong"
        onClick={() => setSelected(key)} onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const target = event.key === "Home" ? "exercise" : event.key === "End" ? "transcript"
            : key === "exercise" ? "transcript" : "exercise";
          setSelected(target);
          document.getElementById(`${id}-${target}`)?.focus();
        }}>{label}</button>)}
    </div>
    <section role="tabpanel" id={`${id}-exercise-panel`} aria-labelledby={`${id}-exercise`} hidden={selected !== "exercise"}>{exercise}</section>
    <section role="tabpanel" id={`${id}-transcript-panel`} aria-labelledby={`${id}-transcript`} hidden={selected !== "transcript"}>{transcript}</section>
  </>;
}

export function ListeningPractice({ problem, questions, answers = emptyAnswers, onChange, disabled, review, highlightScope }: {
  problem?: ListeningProblem;
  questions: ClientQuestion[];
  answers?: AnswerMap;
  onChange?: (questionId: string, value: unknown) => void;
  disabled?: boolean;
  review?: SubmissionResultPayload;
  highlightScope: string;
}) {
  const { assets, byQuestion, conflicts } = useMemo(() => collectListeningAssets(questions), [questions]);
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const active = assets.find(({ src }) => src === selected) ?? assets[0];
  const activeSrc = active?.src;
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

  const { instruction, passage } = splitListeningStatement(problem?.statement ?? "", questions, byQuestion);
  const directionInput = { statement: instruction, instructions: problem?.instructions, questionType: problem?.questionType ?? null, questions };
  const directions = practiceDirections(directionInput);
  const fallbackDirection = problem?.instructions?.trim() || instruction.trim();
  const instructionContent = directions.length || fallbackDirection ? (
    <div data-listening-instruction className="grid gap-1 px-3 py-2 text-sm leading-6 text-ink-soft">
      {directions.length ? directions.map((line) => <p key={line}>{line}</p>) : <p>{fallbackDirection}</p>}
    </div>
  ) : null;

  const reviewQuestions = review ? savedReviewQuestions(review) : [];
  const displayed = review ? reviewQuestions : questions.map(({ id, prompt, options }, index) => ({ id, prompt, options, number: index + 1 }));
  const byId = new Map(displayed.map((question) => [question.id, question]));
  const sharedOptions = new Set<string>();
  const matchingBanks = new Map<string, { options: Option[]; numbers: number[] }>();
  const legacyNotes = new Map<string, string>();
  const groupDirections = new Map<string, number[]>();

  for (const { id, number, prompt, options } of displayed) {
    const media = byQuestion.get(id);
    if (media?.matching && options?.length) {
      const key = JSON.stringify(options.map(({ id, text }) => [id, text]));
      const bank = matchingBanks.get(key) ?? { options, numbers: [] as number[] };
      bank.numbers.push(number);
      matchingBanks.set(key, bank);
      sharedOptions.add(id);
    }
    const group = media?.exerciseGroup;
    if (group) {
      const direction = listeningExerciseDirections[group];
      const numbers = groupDirections.get(direction) ?? [];
      numbers.push(number);
      groupDirections.set(direction, numbers);
      if (group.startsWith("NOTES_") && !passage && prompt && /_{2,}/.test(prompt)) {
        legacyNotes.set(id, prompt.replace(/_{2,}/, `(${number}) ______`));
      }
    }
  }

  const notes = passage || [...legacyNotes.values()].join("\n\n");
  const reviewMap = review ? reviewAnnotations : undefined;
  const transcript = review?.listeningTranscripts.length ? (
    <div data-listening-transcript>
      {review.listeningTranscripts.map(({ partLabel, languageTag, transcript: text }, index) =>
        <WorkspacePassage key={highlightStorageKey(`${highlightScope}-transcript-${index}`, text)} passage={{ text, questionIds: [] }} questions={[]} answers={emptyAnswers}
          review={reviewAnnotations} jump={() => {}} highlightScope={`${highlightScope}-transcript`}
          heading={partLabel || "Transcript"} language={languageTag} plainClassName="exam-passage w-full" />)}
    </div>
  ) : null;
  const exercise = notes || matchingBanks.size ? <div data-listening-exercise>
    {instructionContent}
    {groupDirections.size ? <div className="grid gap-1 px-3 pb-2 text-sm leading-6 text-ink-soft">
      {[...groupDirections.entries()].map(([direction, numbers]) => <p key={direction}>
        {groupDirections.size > 1 ? <strong>Câu {numbers.join(", ")}. </strong> : null}
        <span lang="en">{direction}</span>
      </p>)}
    </div> : null}
    {notes ? <div data-listening-passage>
      <WorkspacePassage key={highlightStorageKey(`${highlightScope}-${Boolean(review)}`, notes)} passage={{ text: notes, questionIds: [] }} questions={[]}
        answers={emptyAnswers} review={reviewMap} jump={() => {}} highlightScope={highlightScope}
        heading="Nội dung điền từ" plainClassName="exam-passage w-full" markNumberedBlanks />
    </div> : null}
    {[...matchingBanks.entries()].map(([key, { options, numbers }]) => <section key={key} data-listening-matching className="p-3">
      <h2 className="mb-2 text-sm font-semibold">
        Các lựa chọn để ghép{matchingBanks.size > 1 ? ` · Câu ${numbers.join(", ")}` : ""}
      </h2>
      <ul lang="en" className="grid gap-2 rounded-xl bg-panel-muted p-4 text-sm leading-6 text-ink">
        {options.map(({ id, text }) => <li key={id} className="flex gap-2">
          <strong className="text-accent-strong">{id}.</strong><span className="min-w-0 wrap-anywhere">{text}</span>
        </li>)}
      </ul>
    </section>)}
  </div> : null;
  const context = exercise && transcript
    ? <ListeningContextTabs key={review?.submissionId} exercise={exercise} transcript={transcript} />
    : exercise ?? transcript;

  const player = active ? <div className="grid gap-2">
    {assets.length > 1 ? <label className="grid gap-1 px-3 pt-2 text-sm font-semibold">
      Chọn bản ghi
      <select className="field min-h-11 w-full max-w-sm" value={active.src} onChange={(event) => setSelected(event.target.value)}>
        {assets.map((asset, index) => <option key={asset.src} value={asset.src}>{asset.partLabel || "Bản ghi " + (index + 1)}</option>)}
      </select>
    </label> : null}
    <ListeningPracticePlayer key={active.src} asset={active} onFailure={setMediaFailure} />
  </div> : null;

  const workspaceQuestions = displayed.map((question) => legacyNotes.has(question.id)
    ? { ...question, prompt: `Chỗ trống (${question.number})` } : question);
  return <QuestionWorkspace questions={workspaceQuestions} answers={answers} review={review}
    notice={<>{review ? <h2 className="sr-only">Kết quả và Lời giải</h2> : null}{context ? null : instructionContent}</>}
    listening={{ player, context, contextLabel: exercise ? "Đề bài" : "Transcript", sharedOptions }}>
    {conflicts.size ? <p role="status" className="text-sm font-medium text-danger">Thông tin bản ghi không khớp. Các câu liên quan tạm thời chưa thể trả lời.</p> : null}
    <div className="grid gap-3">
      {questions.map((question, index) => {
        const media = byQuestion.get(question.id);
        const group = media?.exerciseGroup;
        const note = legacyNotes.has(question.id);
        const number = byId.get(question.id)?.number ?? index + 1;
        return <div key={question.id} data-practice-question={question.id} data-question-id={question.id} tabIndex={-1} className="grid gap-2">
          {group && !exercise && group !== byQuestion.get(questions[index - 1]?.id)?.exerciseGroup
            ? <h2 lang="en" className="mt-2 text-base font-semibold text-accent-strong">{listeningExerciseDirections[group]}</h2>
            : null}
          <ListeningQuestion question={note ? { ...question, prompt: `Chỗ trống (${number})` } : question}
            number={number} inlineAudio={false} english={Boolean(group) && !note} value={answers[question.id]}
            matchingBankVisible={sharedOptions.has(question.id)} onChange={onChange} disabled={disabled}
            mediaUnavailable={!media || conflicts.has(media.src) || failed.has(media.src)} />
        </div>;
      })}
    </div>
  </QuestionWorkspace>;
}
