"use client";

import { ArrowLeft, Check, Clock3, LayoutGrid, Minus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatMockPoints, mockListeningCoverageLabel, mockQuestionCoverageLabel, type MockCategory, type MockPracticeCoverage } from "@/lib/timed-mock/paper";
import { indexMockQuestions, type LearnerQuestion } from "@/lib/timed-mock/progress";
import type { MockReviewItem, MockReviewStatus, projectMockReview } from "@/lib/timed-mock/review";
import type { PendingReason } from "@/lib/timed-mock/scoring";
import { WritingPrompt } from "@/components/writing/WritingPrompt";
import { MockWritingReview } from "./MockWritingReview";
import type { WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";
import { QuestionExplanationPanel } from "@/components/exam/QuestionExplanationPanel";
import { MistakeSaveButton } from "@/components/mistakes/MistakeSaveButton";
import { pendingNotes } from "./mock-writing-status";
import { focusMockQuestion, MockDesk, MockDialog, MockPrompt, QuestionBoard, QuestionPager, type BoardEntry } from "./MockDesk";
import styles from "./mock-desk.module.css";

const filters = [
  ["all", "Tất cả"], ["correct", "Đúng"], ["partial", "Đúng một phần"], ["incorrect", "Sai"], ["blank", "Bỏ trống"],
] as const;
type Filter = typeof filters[number][0];

const labels: Record<MockReviewStatus, string> = {
  correct: "Đúng", partial: "Đúng một phần", incorrect: "Sai", blank: "Bỏ trống", pending: "Chờ chấm", graded: "Đã chấm AI", unscored: "Không tính điểm",
};
const statusIcons = { correct: Check, partial: Minus, incorrect: X, blank: Minus, pending: Clock3, graded: Check, unscored: Minus };

type WritingReviewExtras = { upgrades: WritingUpgrades; revisionHref?: string };

export function ReviewAnswer({ question, item, scoreScale, writing }: {
  question: LearnerQuestion; item: MockReviewItem; scoreScale: number; writing?: WritingReviewExtras;
}) {
  const { answer, accepted, points, explanation } = item;
  const pointsText = (score: number) => formatMockPoints(score, scoreScale);
  const answerLine = (line?: string | number) => line ? `Dòng ${line} · ` : "";
  if (question.type === "writing") return <MockWritingReview key={question.id} question={question} item={item} scoreScale={scoreScale} {...writing} />;

  const chosen = question.type === "choice" ? question.choices.find(choice => choice.id === answer)?.text : undefined;
  const correctChoice = question.type === "choice" && accepted?.type === "choice"
    ? question.choices.filter(choice => (accepted.acceptedKeys ?? [accepted.id]).includes(choice.id)).map(choice => choice.text).join(" / ") : undefined;
  const correction = typeof answer === "object" && "mistake" in answer ? answer : null;
  const correctionText = correction ? `${answerLine(correction.line)}${correction.mistake || "…"} → ${correction.correction || "…"}` : "";

  return <div className="mt-4 grid gap-4">
    {question.type === "text" && question.gap ? <p lang="en">
      {question.gap.prefix} _____ {question.gap.suffix}
    </p> : null}
    {question.type === "choice" ? <ul className="grid gap-2">
      {question.choices.map(choice => {
        const correct = accepted?.type === "choice" && (accepted.acceptedKeys ?? [accepted.id]).includes(choice.id);
        const picked = choice.id === answer;
        return <li key={choice.id} className={styles.option} data-tone={correct ? "correct" : picked && accepted ? "incorrect" : undefined}>
          <span className="flex-1" lang="en">
            {question.number ? <><strong>{choice.id.toUpperCase()}.</strong>{" "}</> : null}<MockPrompt text={choice.text} />
          </span>
          {correct || picked ? <span className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold">
            {correct ? <span className="text-accent">Đáp án đúng</span> : null}
            {picked ? <span className={correct ? "text-accent" : accepted ? "text-danger" : "text-ink-soft"}>Bạn chọn</span> : null}
          </span> : null}
        </li>;
      })}
    </ul> : null}
    <dl className="grid gap-3 rounded-lg bg-background p-3 text-sm">
      <div><dt className="font-semibold">Bài của bạn</dt>
        <dd className="mt-1 break-words">{item.status === "blank" ? "Bỏ trống" : chosen || correctionText || (typeof answer === "string" ? answer : "Bỏ trống")}</dd></div>
      {accepted ? <div><dt className="font-semibold">Đáp án chấp nhận</dt>
        <dd className="mt-1 break-words">
          {correctChoice}
          {accepted?.type === "text" ? accepted.variants.join(" / ") : null}
          {accepted?.type === "correction" ? <ul className="space-y-1">{accepted.pairs.map((pair, index) =>
            <li key={index}>{answerLine(pair.line)}{pair.mistake} → {pair.correction}</li>)}</ul> : null}
        </dd></div> : null}
      {points !== null ? <div><dt className="font-semibold">Điểm</dt><dd className="mt-1 tabular-nums">{pointsText(points)} / {pointsText(question.points)}</dd></div> : null}
    </dl>
    {explanation ? <p className="whitespace-pre-wrap text-sm">{explanation}</p> : null}
  </div>;
}

export function MockReview({ slug, attempt, initialGroup, initialTask, review, savedMistakeIds = [], writingExtras }: {
  slug: string;
  attempt: string;
  initialGroup?: MockCategory;
  initialTask?: string;
  savedMistakeIds?: string[];
  writingExtras?: Record<string, WritingReviewExtras>;
  review: ReturnType<typeof projectMockReview> & { title: string; scoreScale: number; practice?: MockPracticeCoverage; grading: boolean; pending: PendingReason | null };
}) {
  const questions = useMemo(() => indexMockQuestions(review.sections), [review.sections]);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState(() => initialTask ?? questions.find(item => item.section.category === initialGroup)?.id ?? questions[0]?.id);
  const [boardOpen, setBoardOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const focused = useRef(Boolean(initialTask));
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
    const tone = status === "graded" ? "correct" : (status === "blank" || status === "unscored" || status === "partial") ? "neutral" : status;
    return { ...entry, tone, label: labels[status] };
  });

  return <div data-mock-room="active" className={styles.shell}>
    <header className={styles.toolbar} data-mock-topbar>
      <Link href={href} prefetch={false} className={styles.secondary} aria-label="Về kết quả"><ArrowLeft size={16} /><span className="hidden sm:inline">Kết quả</span></Link>
      <h1 className={`${styles.toolbarTitle} text-sm font-semibold sm:text-base`} title={review.title}>Xem lại bài</h1>
      <button type="button" className={`${styles.secondary} ${styles.mobileBoard}`} onClick={() => setBoardOpen(true)}><LayoutGrid size={16} /> Bảng câu hỏi</button>
      <div role="group" aria-label="Lọc câu hỏi" className="flex flex-wrap gap-1.5">
        {filters.filter(([value]) => value !== "partial" || Object.values(review.items).some(item => item.status === "partial")).map(([value, label]) => <button type="button" key={value} aria-pressed={filter === value}
          className={filter === value ? styles.primary : styles.secondary} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
    </header>
    {review.practice ? <p className="mt-2 px-2 text-sm text-ink-soft">
      {mockQuestionCoverageLabel(review.practice)} · {mockListeningCoverageLabel(review.practice)}
    </p> : null}
    {current && item ? (() => {
      const status = item.status;
      const Icon = statusIcons[status];
      const board = <QuestionBoard entries={entries} current={current} onJump={jump} review />;
      return <>
        <MockDesk section={current.section} questionId={current.id} board={board} attemptId={attempt} review>
          <section className={styles.questionPanel}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Câu {current.number}</p>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold" data-review-status={status}>
                <Icon size={16} />{labels[status]}
              </span>
            </div>
            {current.question.type === "writing" ? <WritingPrompt text={current.question.prompt}
              heading={text => <h3 ref={heading} tabIndex={-1} lang="en" className={styles.questionTitle + " whitespace-pre-line"}><MockPrompt text={text} /></h3>}
              renderText={text => <MockPrompt text={text} />} />
              : <h3 ref={heading} tabIndex={-1} lang="en" className={styles.questionTitle + " whitespace-pre-line"}><MockPrompt text={current.question.prompt} /></h3>}
            {item.status === "pending" && review.pending ? <p className="mt-3 text-sm text-ink-soft" role="status">
              {review.grading ? "Đang xử lý bài viết đã nộp." : pendingNotes[review.pending]}{" "}
              <Link href={href} prefetch={false} className="font-semibold underline">Về bảng điểm sơ bộ</Link>
            </p> : null}
            <ReviewAnswer question={current.question} item={item} scoreScale={review.scoreScale} writing={writingExtras?.[current.id]} />
            {item.accepted && (current.question.type === "choice" || current.question.type === "text") ? (
              <QuestionExplanationPanel key={current.id} access={{ kind: "contest", slug, attemptId: attempt }}
                questionId={current.id} signInNext={`/contests/${slug}/mock/review/${attempt}`}
                siblingAction={<MistakeSaveButton access={{ kind: "contest", slug, attemptId: attempt }} questionId={current.id}
                  signInNext={`/contests/${slug}/mock/review/${attempt}`} initiallySaved={savedMistakeIds.includes(current.id)} />} />
            ) : null}
            {current.section.unscoredCorrections?.length ? <aside className="mt-4 border-t border-line pt-4 text-sm">
              <h4 className="font-semibold">Các lỗi không tính điểm</h4>
              <ul className="mt-2 space-y-2 text-ink-soft">
                {current.section.unscoredCorrections.map(({ line, explanation }) => <li key={explanation}>
                  <strong>Dòng {line}.</strong> {explanation}
                </li>)}
              </ul>
            </aside> : null}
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
