"use client";

import { ExamText } from "@/components/exam/ExamText";
import { WorkspacePassage } from "@/components/exam/WorkspacePassage";
import { highlightStorageKey } from "@/components/exam/passage-highlights";
import type { ReviewRow } from "@/components/exam/review-model";

import { ArrowLeft, ArrowRight, Bookmark, Check, Minus, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { categoryLabels, sections, type LearnerPaper } from "@/lib/timed-mock/paper";
import type { indexMockQuestions } from "@/lib/timed-mock/progress";
import { MockSplit } from "./MockSplit";
import styles from "./mock-desk.module.css";

export type IndexedQuestion = ReturnType<typeof indexMockQuestions>[number];
export type BoardEntry = IndexedQuestion & {
  label: string;
  tone?: "correct" | "incorrect" | "pending" | "neutral";
  marked?: boolean;
  answered?: boolean;
};

export function MockDialog({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return <dialog ref={dialog} aria-labelledby={id} className={styles.dialog}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="flex items-start justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <button type="button" className={styles.iconButton} aria-label="Đóng" onClick={onClose}><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}

export function QuestionBoard({ entries, current, onJump, review = false }: {
  entries: BoardEntry[];
  current: IndexedQuestion;
  onJump: (id: string) => void;
  review?: boolean;
}) {
  return <nav aria-label="Bảng câu hỏi" className={styles.board}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Bảng câu hỏi</h2>
      {review ? null : <span className="text-xs tabular-nums text-ink-soft">
        {entries.filter(item => item.answered).length}/{entries.length} đã trả lời
      </span>}
    </div>
    {sections.map(category => {
      const group = entries.filter(item => item.section.category === category);
      if (!group.length) return null;
      const answered = group.filter(item => item.answered).length;
      return <details key={category} className={styles.boardGroup} open={category === current.section.category}>
        <summary className="flex cursor-pointer items-center justify-between gap-2">
          <span>{categoryLabels[category]}</span>
          <span className="text-xs tabular-nums text-ink-soft">{review ? `${group.length} câu` : `${answered}/${group.length}`}</span>
        </summary>
        <div className={styles.boardGrid}>
          {group.map(item => <button key={item.id} type="button" onClick={() => onJump(item.id)}
            className={styles.questionNumber} data-tone={item.tone} aria-current={item.id === current.id ? "true" : undefined}
            aria-label={`${categoryLabels[category]}, câu ${item.number}, ${item.label}${item.marked ? ", đánh dấu xem lại" : ""}`}
            title={`${item.section.title} · Câu ${item.number} · ${item.label}${item.marked ? " · Đánh dấu xem lại" : ""}`}>
            {item.number}
            {item.marked ? <Bookmark className={styles.marker} size={11} fill="currentColor" aria-hidden /> : null}
            {review && item.tone === "incorrect" ? <X className={styles.marker} size={11} aria-hidden /> : null}
            {review && item.tone === "correct" ? <Check className={styles.marker} size={11} aria-hidden /> : null}
          </button>)}
        </div>
      </details>;
    })}
    {review ? null : <ul className={styles.legend}>
      <li><span className={styles.currentDot} /> Đang xem</li>
      <li><Check size={13} className="text-accent" /> Đã trả lời</li>
      <li><Minus size={13} /> Chưa trả lời</li>
      <li><Bookmark size={13} className="text-warning" /> Đánh dấu xem lại</li>
    </ul>}
  </nav>;
}

export function MockPrompt({ text }: { text: string }) {
  return <ExamText text={text} formatted />;
}

const mockReviewRows = new Map<string, ReviewRow>();

export function MockDesk({ section, questionId, board, children, attemptId, review = false }: {
  section: LearnerPaper[number] & { transcript?: string };
  questionId: string;
  board: ReactNode;
  children: ReactNode;
  attemptId: string;
  review?: boolean;
}) {
  const position = section.questions.findIndex(question => question.id === questionId) + 1;
  const question = section.questions[position - 1];
  const questionMaterial = question?.type === "choice" ? question.material : undefined;
  const group = section.subjectGroups?.find(group => position >= group.first && position <= group.last);
  const split = Boolean(section.audio || section.passage || section.numberedLines || section.wordBank || section.supplementalPassage || section.sharedOptions || questionMaterial || group?.passage);
  function passage(text: string) {
    if (section.category === "LISTENING" || section.category === "WRITING") {
      return <div className={styles.passage} lang="en"><MockPrompt text={text} /></div>;
    }
    const scope = `mock-${attemptId}-${section.id}`;
    return <WorkspacePassage key={highlightStorageKey(scope, text)} passage={{ text, questionIds: [], formatted: true }}
      highlightScope={scope} questions={[]} answers={{}} review={review ? mockReviewRows : undefined}
      jump={() => {}} plainClassName={styles.passage} />;
  }
  const content = <>
    <h2 className="text-base font-semibold">{section.title}</h2>
    {section.instructions ? <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">{section.instructions}</p> : null}
    {section.audio ? <audio aria-label={section.title} controls preload="metadata" src={section.audio} className="w-full min-w-0" /> : null}
    {section.transcript ? <details className="text-sm text-ink-soft">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Bản chép lời</summary>
      <div lang="en" className="whitespace-pre-wrap text-sm leading-6">{section.transcript}</div>
    </details> : null}
    {group?.passage ? passage(group.passage) : null}
    {section.passage ? passage(section.passage) : null}
    {questionMaterial ? passage(questionMaterial) : null}
    {section.wordBank ? <table className="w-full border-collapse text-sm" aria-label="Ngân hàng từ">
      <tbody>{section.wordBank.map(row => <tr key={row.label}>
        <th scope="row" className="border border-line p-2 text-left">{row.label}</th>
        <td className="border border-line p-2" lang="en">{row.words.join(" · ")}</td>
      </tr>)}</tbody>
    </table> : null}
    {section.numberedLines ? <ol start={0} className="grid gap-2 text-sm leading-relaxed" lang="en">
      {section.numberedLines.map((line, index) => <li key={index} aria-current={index === position ? "true" : undefined}
        className={`grid grid-cols-[2rem_minmax(0,1fr)] rounded p-1 ${index === position ? "bg-accent-soft" : ""}`}>
        <span className="tabular-nums text-ink-soft">{index}</span><span>{line}</span>
      </li>)}
    </ol> : null}
    {section.supplementalPassage && (!section.subjectGroups || group?.last === section.questions.length)
      ? passage(section.supplementalPassage) : null}
    {section.sharedOptions ? <dl className="grid gap-3 text-sm leading-relaxed" lang="en">
      {section.sharedOptions.map(option => <div key={option.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)]">
        <dt className="font-semibold">{option.id.toUpperCase()}</dt><dd>{option.text}</dd>
      </div>)}
    </dl> : null}
  </>;
  return <div className={styles.desk}>
    <MockSplit material={split ? content : null}>
      <div className={styles.questionColumn}>
        {split ? null : <section className={styles.instructions}>{content}</section>}
        {group ? <section className={styles.instructions} lang="en">
          <h3 className="font-semibold">{group.title} · {section.questions[group.first - 1]?.number ?? group.first}–{section.questions[group.last - 1]?.number ?? group.last}</h3>
          <p className="text-sm text-ink-soft">{group.instructions}</p>
        </section> : null}
        {children}
      </div>
    </MockSplit>
    <aside className={styles.desktopBoard}>{board}</aside>
  </div>;
}

export function QuestionPager({ previous, next, onJump }: {
  previous?: IndexedQuestion;
  next?: IndexedQuestion;
  onJump: (id: string) => void;
}) {
  return <div className={styles.pager}>
    <button type="button" className={styles.secondary} disabled={!previous}
      onClick={() => { if (previous) onJump(previous.id); }}><ArrowLeft size={16} /> Câu trước</button>
    <button type="button" className={styles.primary} disabled={!next}
      onClick={() => { if (next) onJump(next.id); }}>Câu sau <ArrowRight size={16} /></button>
  </div>;
}

export function focusMockQuestion(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "start" });
  element?.focus({ preventScroll: true });
}
