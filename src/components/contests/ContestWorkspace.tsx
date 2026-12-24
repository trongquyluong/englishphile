"use client";

import { createContext, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync, useFormStatus } from "react-dom";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { isAnswered, usedOptions, type ExamPassage, type ExamQuestion } from "@/components/exam/exam-questions";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import { QuestionCard } from "@/components/questions/QuestionCard";
import type { ListeningPresentationDTO } from "@/lib/questions/listening-contract";
import { ContestTimer } from "./ContestTimer";

export const ContestAnswers = createContext<Record<string, string>>({});

export function ContestQuestion({ item, siblings, prompt, choice, children }: {
  item: ExamQuestion;
  siblings: ExamQuestion[];
  prompt?: string | null;
  choice?: boolean;
  children?: ReactNode;
}) {
  const answers = useContext(ContestAnswers);
  return (
    <QuestionCard question={item} answer={answers[item.id]} prompt={prompt}>
      {children}
      {choice && item.options ? (
        <ChoiceOptions name={item.id} label={item.prompt || `Câu ${item.number}`}
          options={item.options} used={usedOptions(item, siblings, answers)} />
      ) : null}
    </QuestionCard>
  );
}

export function ContestQuestionWorkspace({ questions, passages, notice, listening, children, highlightScope }: {
  questions: ExamQuestion[];
  passages: ExamPassage[];
  notice?: ReactNode;
  listening?: ListeningPresentationDTO;
  children: ReactNode;
  highlightScope?: string;
}) {
  const answers = useContext(ContestAnswers);
  if (listening) {
    return (
      <ListeningMediaPlayer presentation={listening} layout={(player, enabled) => (
        <QuestionWorkspace questions={enabled ? questions : []} answers={answers} notice={notice}
          stimulus={enabled ? <div className="p-3">{player}</div> : undefined}>
          {enabled ? children : player}
        </QuestionWorkspace>
      )} />
    );
  }
  return <QuestionWorkspace questions={questions} answers={answers} passages={passages} notice={notice} highlightScope={highlightScope}>{children}</QuestionWorkspace>;
}

function ContestSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="exam-submit btn btn-primary">
      {pending ? "Đang nộp…" : "Nộp bài"}
    </button>
  );
}

export type ContestWorkspaceSection = { id: string; title: string; content: ReactNode };

export function ContestSectionPicker({ sections }: { sections: ContestWorkspaceSection[] }) {
  const [selected, setSelected] = useState(sections[0]?.id);
  return <>
    {sections.length > 1 ? (
      <label className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-1.5 text-sm font-medium sm:px-4">
        Phần thi
        <select value={selected} onChange={(event) => setSelected(event.target.value)} className="field min-h-9 min-w-0 max-w-full">
          {sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
        </select>
      </label>
    ) : null}
    {sections.map((section) => (
      <div key={section.id} data-contest-section={section.id} hidden={selected !== section.id}
        className="exam-fill flex flex-col [&[hidden]]:hidden">{section.content}</div>
    ))}
  </>;
}

type ContestWorkspaceProps = {
  title: string;
  returnHref: string;
  attempt?: { id: string; startedAt: string };
  contestId: string;
  durationMinutes: number | null;
  initialNowMs: number;
  version?: string | null;
  total: number;
  error: string;
  sections: { id: string; title: string; content: ReactNode }[];
  submitAction: (data: FormData) => Promise<void>;
};

export function ContestWorkspace({
  title, returnHref, attempt, contestId, durationMinutes, initialNowMs, version, total, error, sections, submitAction,
}: ContestWorkspaceProps) {
  const [selected, setSelected] = useState(sections[0]?.id);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const validationStarted = useRef(false);
  const answered = Object.values(answers).filter(isAnswered).length;

  function trackAnswer(event: FormEvent) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
    if (!/^(answer|sectionAnswer):/.test(input.name)) return;
    const { name, value } = input;
    setAnswers((current) => ({ ...current, [name]: value }));
  }

  const workspace = (
    <ExamShell title={title} exitHref={returnHref} exitLabel={attempt ? "Về trang contest" : "Quay lại trình tạo contest"}
      answered={answered} total={total} confirmExit={Boolean(attempt) && answered > 0}
      timer={attempt ? <ContestTimer startedAt={attempt.startedAt} durationMinutes={durationMinutes} initialNowMs={initialNowMs} /> : null}
      action={attempt ? <ContestSubmitButton /> : undefined}>
      {error ? <p role="alert" className="bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{error}</p> : null}
      {!attempt ? (
        <p className="bg-accent-soft px-3 py-2 text-sm text-accent-strong">Chế độ xem trước. Câu trả lời chưa được lưu hay chấm điểm.</p>
      ) : null}
      {sections.length > 1 ? (
        <label className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-1.5 text-sm font-medium sm:px-4">
          Phần thi
          <select value={selected} onChange={(event) => setSelected(event.target.value)} className="field min-h-9 min-w-0 max-w-full">
            {sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
          </select>
        </label>
      ) : null}
      <ContestAnswers.Provider value={answers}>
        {sections.map((section) => (
          <div key={section.id} data-contest-section={section.id} hidden={selected !== section.id}
            className="exam-fill flex flex-col [&[hidden]]:hidden">
            {section.content}
          </div>
        ))}
      </ContestAnswers.Provider>
      {!sections.length ? <p className="mx-auto w-full max-w-3xl p-4 text-sm text-ink-soft">Đề thi chưa có câu hỏi.</p> : null}
    </ExamShell>
  );

  if (!attempt) return <div className="exam-contest contents" onChange={trackAnswer}>{workspace}</div>;

  return (
    <form className="exam-contest contents" action={submitAction} onChange={trackAnswer}
      onSubmit={(event) => {
        if (!window.confirm("Bạn chắc chắn muốn nộp contest? Sau khi nộp, lượt làm này sẽ được chấm và lưu kết quả.")) event.preventDefault();
      }}
      onInvalidCapture={(event) => {
        const owner = (event.target as HTMLElement).closest<HTMLElement>("[data-contest-section]");
        const section = owner?.dataset.contestSection;
        // Reveal the first invalid field before the browser tries to focus it.
        if (section && !validationStarted.current) {
          validationStarted.current = true;
          queueMicrotask(() => { validationStarted.current = false; });
          if (section !== selected) flushSync(() => setSelected(section));
        }
      }}>
      <input type="hidden" name="contestId" value={contestId} />
      <input type="hidden" name="attemptId" value={attempt.id} />
      <input type="hidden" name="questionVersion" value={version ?? ""} />
      {workspace}
    </form>
  );
}
