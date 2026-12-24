"use client";

import { Bookmark, Clock3, LayoutGrid, Maximize } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { categoryLabels, formatMockPoints, mockListeningCoverageLabel, mockQuestionCoverageLabel, type MockPracticeCoverage, type LearnerPaper, type MockAnswers } from "@/lib/timed-mock/paper";
import { answerProgress, indexMockQuestions } from "@/lib/timed-mock/progress";
import { focusMockQuestion, MockDesk, MockDialog, MockPrompt, QuestionBoard, QuestionPager } from "./MockDesk";
import { WritingPrompt } from "@/components/writing/WritingPrompt";
import { MockQuestionInput } from "./MockQuestionInput";
import styles from "./mock-desk.module.css";

type Preferences = { current: string; marked: string[] };
type ActiveProps = {
  attemptId: string;
  title: string;
  sections: LearnerPaper;
  answers: MockAnswers;
  seconds: number;
  scoreScale: number;
  practice?: MockPracticeCoverage;
  busy: boolean;
  saved: boolean;
  offline: boolean;
  hiddenListening: boolean;
  message: React.ReactNode;
  onEdit: (id: string, answer: MockAnswers[string]) => void;
  onNavigate: () => void;
  onFullscreen: () => void;
  onSubmit: () => void;
};

function clockText(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
}

export function MockActive({
  attemptId, title, sections, answers, seconds, scoreScale, practice, busy, saved, offline, hiddenListening,
  message, onEdit, onNavigate, onFullscreen, onSubmit,
}: ActiveProps) {
  const questions = useMemo(() => indexMockQuestions(sections), [sections]);
  const [prefs, setPrefs] = useState<Preferences>(() => ({ current: questions[0]?.id ?? "", marked: [] }));
  const [dialog, setDialog] = useState<"board" | "submit" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const storageKey = `englishphile:timed-mock:v1:${attemptId}`;
  const current = questions.find(item => item.id === prefs.current) ?? questions[0];
  const isExpired = seconds === 0;
  const focused = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const value = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (!value || typeof value.current !== "string" || !Array.isArray(value.marked)) return;
        setPrefs({
          current: value.current,
          marked: value.marked.filter((id: unknown): id is string => typeof id === "string").slice(0, 250),
        });
      } catch { /* The room also works without local storage. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, [storageKey]);

  useEffect(() => {
    if (focused.current) {
      focused.current = false;
      focusMockQuestion(heading.current);
    }
  });

  if (!current) return <p className="p-4">Phần thi này đang tạm thời chưa khả dụng.</p>;

  const { question, section, number } = current;
  const currentIndex = questions.indexOf(current);
  const entries = questions.map(item => {
    const progress = answerProgress(item.question, answers[item.id]);
    return {
      ...item,
      marked: prefs.marked.includes(item.id),
      answered: progress === "answered",
      tone: progress === "answered" ? "correct" as const : progress === "partial" ? "pending" as const : "neutral" as const,
      label: progress === "answered" ? "Đã trả lời" : progress === "partial" ? "Chưa trả lời đủ" : "Chưa trả lời",
    };
  });
  const incomplete = entries.filter(item => !item.answered);
  const flagged = entries.filter(item => item.marked);
  const marked = prefs.marked.includes(question.id);
  const saveLabel = isExpired ? "Đã hết giờ" : offline ? "Mất mạng" : saved ? "Đã lưu" : "Đang lưu";

  function savePreferences(next: Preferences) {
    setPrefs(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Optional device preference. */ }
  }

  function jump(id: string) {
    if (id === current.id && !dialog) focusMockQuestion(heading.current);
    else focused.current = true;
    setDialog(null);
    savePreferences({ ...prefs, current: id });
    onNavigate();
  }

  function toggleMark() {
    savePreferences({ ...prefs, marked: marked ? prefs.marked.filter(id => id !== question.id) : [...prefs.marked, question.id] });
  }

  const board = <QuestionBoard entries={entries} current={current} onJump={jump} />;
  const matchList = (items: typeof entries) => <ul className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto py-1">
    {items.map(item => <li key={item.id}>
      <button type="button" className="rounded-md border border-line-strong px-2 py-1 text-xs hover:bg-panel-muted"
        onClick={() => jump(item.id)}>{categoryLabels[item.section.category]} · {item.number}</button>
    </li>)}
  </ul>;

  return <div className={styles.shell}>
    <header className={styles.toolbar} data-mock-topbar>
      <h1 className="sr-only">{title}</h1>
      <p className={`${styles.toolbarTitle} truncate text-sm font-semibold sm:text-base`}>{section.title}</p>
      <div className={styles.utility}>
        <Clock3 size={16} aria-hidden /><span role="timer" aria-label="Thời gian còn lại" className="exam-clock" data-warning={seconds < 300 || undefined}>{clockText(seconds)}</span>
        {!isExpired && seconds < 300 ? <span className="text-xs font-medium text-warning">Còn dưới 5 phút</span> : null}
      </div>
      <p role="status" className={`text-xs sm:text-sm ${offline || isExpired ? "text-warning" : "text-ink-soft"}`}>{saveLabel}</p>
      <div className={styles.toolbarActions}>
        <button type="button" className={`${styles.secondary} ${styles.mobileBoard}`}
          aria-label="Bảng câu hỏi" onClick={() => setDialog("board")}><LayoutGrid size={16} /><span className="hidden sm:inline">Bảng câu hỏi</span></button>
        <button type="button" className={styles.iconButton} aria-label="Toàn màn hình" title="Toàn màn hình"
          onClick={onFullscreen}><Maximize size={16} /></button>
        <button type="button" className={styles.primary} disabled={busy || isExpired}
          onClick={() => setDialog("submit")}>Nộp bài</button>
      </div>
    </header>

    {message}
    {hiddenListening ? <p role="status" className="mt-2 px-2 text-sm text-ink-soft">Phần Nghe đang tạm tắt.</p> : null}

    {practice ? <p className="mt-2 px-2 text-sm text-ink-soft">
      {mockQuestionCoverageLabel(practice)} · {mockListeningCoverageLabel(practice)}
    </p> : null}

    <MockDesk section={section} questionId={question.id} board={board} attemptId={attemptId}>
      <section className={styles.questionPanel} aria-labelledby="mock-active-question">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Câu {number} <span className="font-normal text-ink-soft">· {question.type === "choice" && question.unscored ? "Không tính điểm" : `${formatMockPoints(question.points, scoreScale)} điểm`}</span></p>
          <button type="button" className={styles.secondary} aria-pressed={marked} onClick={toggleMark}>
            <Bookmark size={15} fill={marked ? "currentColor" : "none"} className={marked ? "text-warning" : ""} />
            {marked ? "Đã đánh dấu" : "Đánh dấu xem lại"}
          </button>
        </div>
        {question.type === "writing" ? <WritingPrompt text={question.prompt}
          heading={text => <h2 id="mock-active-question" ref={heading} tabIndex={-1} lang="en" className={styles.questionTitle + " whitespace-pre-line"}><MockPrompt text={text} /></h2>}
          renderText={text => <MockPrompt text={text} />} />
          : <h2 id="mock-active-question" ref={heading} tabIndex={-1} lang="en" className={styles.questionTitle + " whitespace-pre-line"}><MockPrompt text={question.prompt} /></h2>}
        <fieldset aria-labelledby="mock-active-question" disabled={busy || isExpired} className="mt-4 min-w-0">
          <MockQuestionInput question={question} value={answers[question.id]} onChange={answer => onEdit(question.id, answer)} />
        </fieldset>
        <QuestionPager previous={questions[currentIndex - 1]} next={questions[currentIndex + 1]} onJump={jump} />
      </section>
    </MockDesk>

    {dialog === "board" ? <MockDialog title="Đi đến câu hỏi" onClose={() => setDialog(null)}>{board}</MockDialog> : null}
    {dialog === "submit" && !isExpired ? <MockDialog title="Rà soát trước khi nộp" onClose={() => setDialog(null)}>
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background p-3">
        <p className="text-sm text-ink-soft">Đồng hồ vẫn chạy</p>
        <p role="timer" aria-label="Thời gian còn lại" className="font-semibold tabular-nums">{clockText(seconds)}</p>
        <p role="status" className="text-sm text-ink-soft">{saveLabel}</p>
      </div>
      <div className="grid gap-4">
        <div>
          <h3 className="text-sm font-semibold">{incomplete.length} câu chưa trả lời đủ</h3>
          {incomplete.length ? matchList(incomplete) : null}
        </div>
        <div>
          <h3 className="text-sm font-semibold">{flagged.length} câu đánh dấu xem lại</h3>
          {flagged.length ? matchList(flagged) : null}
        </div>
      </div>
      {message}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={styles.secondary} onClick={() => setDialog(null)}>Tiếp tục làm bài</button>
        <button type="button" className={styles.primary} disabled={busy || offline || isExpired} onClick={onSubmit}>
          {busy ? "Đang nộp…" : "Xác nhận nộp bài"}
        </button>
      </div>
    </MockDialog> : null}
  </div>;
}
