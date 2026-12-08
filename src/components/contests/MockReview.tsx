"use client";

import { ArrowLeft, Check, Clock3, LayoutGrid, Minus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMockPoints, type MockCategory } from "@/lib/timed-mock/paper";
import { indexMockQuestions, type LearnerQuestion } from "@/lib/timed-mock/progress";
import type { MockReviewItem, MockReviewStatus, projectMockReview } from "@/lib/timed-mock/review";
import { focusMockQuestion, MockDesk, MockDialog, MockPrompt, QuestionBoard, QuestionPager, type BoardEntry } from "./MockDesk";
import styles from "./mock-desk.module.css";

const filters = [
  ["all", "Tất cả"], ["correct", "Đúng"], ["incorrect", "Sai"], ["blank", "Bỏ trống"],
] as const;
type Filter = typeof filters[number][0];

const labels: Record<MockReviewStatus, string> = {
  correct: "Đúng", incorrect: "Sai", blank: "Bỏ trống", pending: "Chờ chấm", graded: "Đã chấm AI",
};
const statusIcons = { correct: Check, incorrect: X, blank: Minus, pending: Clock3, graded: Check };

function ReviewAnswer({ question, item, scoreScale }: { question: LearnerQuestion; item: MockReviewItem; scoreScale: number }) {
  const { answer, accepted, points, grade, explanation, modelAnswer, rubric } = item;
  const pointsText = (score: number) => formatMockPoints(score, scoreScale);
  const answerLine = (line?: string | number) => line ? `Dòng ${line} · ` : "";
  if (question.type === "writing") {
    const writing = typeof answer === "object" && "text" in answer ? answer : null;
    const selected = question.choices.find(choice => choice.id === writing?.choice);
    return <div className="mt-4 grid gap-4">
      {selected ? <div className="rounded-lg bg-background p-3">
        <h4 className="text-sm font-semibold">Đề đã chọn</h4>
        <p className="mt-1 whitespace-pre-wrap text-sm" lang="en">{selected.prompt}</p>
        <p className="mt-1 text-xs text-ink-soft" lang="en">{selected.instructions}</p>
      </div> : null}
      <div>
        <h4 className="text-sm font-semibold">Bài của bạn</h4>
        <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-line p-3 text-sm" lang={writing?.text.trim() ? "en" : "vi"}>
          {writing?.text.trim() ? writing.text : "Bỏ trống"}
        </p>
      </div>
      <p className="text-sm font-semibold">{points === null ? "Điểm · Chờ chấm" : `Điểm · ${pointsText(points)} / ${pointsText(question.points)}`}</p>
      {grade ? <div className="rounded-lg bg-panel-muted p-3">
        <h4 className="text-sm font-semibold">Tiêu chí chấm AI</h4>
        <dl className="mt-2 space-y-2 text-sm">
          {grade.criteria.map(criterion => <div key={criterion.id} className="flex justify-between gap-2">
            <dt>{criterion.label}</dt><dd className="shrink-0 tabular-nums">{pointsText(criterion.score)} / {pointsText(criterion.max)}</dd>
          </div>)}
        </dl>
      </div> : null}
      {rubric ? <details className="rounded-lg bg-panel-muted p-3">
        <summary className="cursor-pointer text-sm font-semibold">Rubric Englishphile</summary>
        <dl className="mt-2 grid gap-3 text-sm">
          {rubric.map(criterion => <div key={criterion.id}>
            <dt className="font-medium">{criterion.label} · tối đa {pointsText(criterion.max)} điểm</dt>
            <dd>{criterion.anchors}</dd>
          </div>)}
        </dl>
      </details> : null}
      {explanation ? <p className="whitespace-pre-wrap text-sm">{explanation}</p> : null}
      {modelAnswer ? <details className="rounded-lg bg-panel-muted p-3">
        <summary className="cursor-pointer text-sm font-semibold">Bài mẫu</summary>
        <p className="mt-2 whitespace-pre-wrap text-sm" lang="en">{modelAnswer}</p>
      </details> : null}
    </div>;
  }

  const chosen = question.type === "choice" ? question.choices.find(choice => choice.id === answer)?.text : undefined;
  const correctChoice = question.type === "choice" && accepted?.type === "choice"
    ? question.choices.filter(choice => (accepted.acceptedKeys ?? [accepted.id]).includes(choice.id)).map(choice => choice.text).join(" / ") : undefined;
  const correction = typeof answer === "object" && "mistake" in answer ? answer : null;
  const correctionText = correction ? `${answerLine(correction.line)}${correction.mistake || "…"} → ${correction.correction || "…"}` : "";

  return <div className="mt-4 grid gap-4">
    {question.type === "choice" && accepted?.type === "choice" ? <ul className="grid gap-2">
      {question.choices.map(choice => {
        const correct = (accepted.acceptedKeys ?? [accepted.id]).includes(choice.id);
        const picked = choice.id === answer;
        return <li key={choice.id} className={styles.option} data-tone={correct ? "correct" : picked ? "incorrect" : undefined}>
          <span className="flex-1" lang="en">{choice.text}</span>
          {correct || picked ? <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold">
            {correct ? <span className="text-accent">Đáp án đúng</span> : null}
            {picked ? <span className={correct ? "text-accent" : "text-danger"}>Bạn chọn</span> : null}
          </span> : null}
        </li>;
      })}
    </ul> : null}
    <dl className="grid gap-3 rounded-lg bg-background p-3 text-sm">
      <div><dt className="font-semibold">Bài của bạn</dt>
        <dd className="mt-1 break-words">{item.status === "blank" ? "Bỏ trống" : chosen || correctionText || (typeof answer === "string" ? answer : "Bỏ trống")}</dd></div>
      <div><dt className="font-semibold">Đáp án chấp nhận</dt>
        <dd className="mt-1 break-words">
          {correctChoice}
          {accepted?.type === "text" ? accepted.variants.join(" / ") : null}
          {accepted?.type === "correction" ? <ul className="space-y-1">{accepted.pairs.map((pair, index) =>
            <li key={index}>{answerLine(pair.line)}{pair.mistake} → {pair.correction}</li>)}</ul> : null}
        </dd></div>
      <div><dt className="font-semibold">Điểm</dt><dd className="mt-1 tabular-nums">{pointsText(points ?? 0)} / {pointsText(question.points)}</dd></div>
    </dl>
    {explanation ? <p className="whitespace-pre-wrap text-sm">{explanation}</p> : null}
  </div>;
}

export function MockReview({ slug, attempt, initialGroup, review }: {
  slug: string;
  attempt: string;
  initialGroup?: MockCategory;
  review: ReturnType<typeof projectMockReview> & { title: string; scoreScale: number };
}) {
  const questions = useMemo(() => indexMockQuestions(review.sections), [review.sections]);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState(() => questions.find(item => item.section.category === initialGroup)?.id ?? questions[0]?.id);
  const [boardOpen, setBoardOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(false);
  const visible = questions.filter(item => filter === "all" || review.items[item.id]?.status === filter);
  const current = visible.find(item => item.id === selected) ?? visible[0];
  const index = current ? visible.indexOf(current) : -1;
  const item = current ? review.items[current.id] : undefined;
  const href = `/contests/${encodeURIComponent(slug)}/mock?attempt=${encodeURIComponent(attempt)}`;

  useEffect(() => {
    if (focused.current) {
      focused.current = false;
      focusMockQuestion(heading.current);
    }
  }, [selected, boardOpen, filter]);

  function jump(id: string) {
    if (id === selected && !boardOpen) focusMockQuestion(heading.current);
    else focused.current = true;
    setSelected(id);
    setBoardOpen(false);
  }

  const entries = visible.map<BoardEntry>(entry => {
    const status = review.items[entry.id].status;
    const tone = status === "graded" ? "correct" : status === "blank" ? "neutral" : status;
    return { ...entry, tone, label: labels[status] };
  });

  return <div data-mock-room="active" className={styles.shell}>
    <header className={styles.toolbar}>
      <Link href={href} prefetch={false} className={styles.secondary} aria-label="Về kết quả"><ArrowLeft size={16} /><span className="hidden sm:inline">Kết quả</span></Link>
      <h1 className={`${styles.toolbarTitle} text-sm font-semibold sm:text-base`} title={review.title}>Xem lại bài</h1>
      <button type="button" className={`${styles.secondary} ${styles.mobileBoard}`} onClick={() => setBoardOpen(true)}><LayoutGrid size={16} /> Bảng câu hỏi</button>
      <div role="group" aria-label="Lọc câu hỏi" className="flex flex-wrap gap-1.5">
        {filters.map(([value, label]) => <button type="button" key={value} aria-pressed={filter === value}
          className={filter === value ? styles.primary : styles.secondary} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
    </header>
    {current && item ? (() => {
      const status = item.status;
      const Icon = statusIcons[status];
      const board = <QuestionBoard entries={entries} current={current} onJump={jump} review />;
      return <>
        <MockDesk section={current.section} questionId={current.id} board={board}>
          <section className={styles.questionPanel}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Câu {current.number}</p>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold" data-review-status={status}>
                <Icon size={16} />{labels[status]}
              </span>
            </div>
            <h3 ref={heading} tabIndex={-1} className={styles.questionTitle} lang="en"><MockPrompt text={current.question.prompt} /></h3>
            <ReviewAnswer question={current.question} item={item} scoreScale={review.scoreScale} />
            <QuestionPager previous={visible[index - 1]} next={visible[index + 1]} onJump={jump} />
          </section>
        </MockDesk>
        {boardOpen ? <MockDialog title="Đi đến câu hỏi" onClose={() => setBoardOpen(false)}>{board}</MockDialog> : null}
      </>;
    })() : <section className="mt-4 rounded-xl border border-line bg-panel p-5">
      <p>Không có câu hỏi trong bộ lọc này.</p>
      <button type="button" className={`${styles.secondary} mt-3`} onClick={() => { setFilter("all"); setBoardOpen(false); }}>Xem tất cả câu hỏi</button>
    </section>}
  </div>;
}
