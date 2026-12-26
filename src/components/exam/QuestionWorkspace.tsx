"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ArrowRight } from "lucide-react";
import type { AnswerMap, SubmissionResultPayload } from "@/lib/problem-types";
import { ReviewHeader } from "@/components/submissions/ReviewHeader";
import { SubmissionResult } from "@/components/submissions/SubmissionResult";
import { isAnswered, type ExamPassage } from "./exam-questions";
import { ResizableSplitPane } from "./ResizableSplitPane";
import { buildReviewRows, nextMistake, reviewStatusLabels, type ReviewFilter, type ReviewQuestion, type ReviewRow } from "./review-model";
import { WorkspacePassage } from "./WorkspacePassage";
import { highlightStorageKey } from "./passage-highlights";

type ReviewState = {
  result: SubmissionResultPayload;
  filter?: ReviewFilter;
  allExpanded?: boolean;
  overrides: Record<string, boolean>;
  jumpId?: string;
};
const emptyReviewState: Omit<ReviewState, "result"> = { overrides: {} };

export function QuestionWorkspace({
  questions, answers, passages = [], stimulus, children, notice, review, initialReviewFilter, renderReviewAction, highlightScope, listening,
}: {
  questions: ReviewQuestion[];
  answers: AnswerMap;
  passages?: ExamPassage[];
  stimulus?: ReactNode;
  children?: ReactNode;
  notice?: ReactNode;
  review?: SubmissionResultPayload | null;
  initialReviewFilter?: ReviewFilter;
  renderReviewAction?: (row: ReviewRow) => ReactNode;
  highlightScope?: string;
  listening?: {
    player?: ReactNode;
    context?: ReactNode;
    contextLabel: string;
    sharedOptions: ReadonlySet<string>;
  };
}) {
  const [takingView, setTakingView] = useState<"passage" | "questions">("passage");
  const [reviewView, setReviewView] = useState<{ result: SubmissionResultPayload; view: "passage" | "questions" }>();
  const [reviewState, setReviewState] = useState<ReviewState>();
  const questionPane = useRef<HTMLDivElement>(null);
  const highlighted = useRef<HTMLElement | null>(null);
  const jumpFrame = useRef(0);
  const clearHighlight = useRef(0);
  const hasPassage = listening ? Boolean(listening.context) : passages.length > 0 || Boolean(stimulus);
  const mobileView = review ? (reviewView?.result === review ? reviewView.view : "questions") : takingView;
  function setMobileView(view: "passage" | "questions") {
    if (review) setReviewView({ result: review, view });
    else setTakingView(view);
  }
  const answered = questions.filter((question) => isAnswered(answers[question.id])).length;

  const rows = review ? buildReviewRows(review, questions) : [];
  const byId = new Map(rows.map((row) => [row.question.id, row]));
  const state = reviewState?.result === review && reviewState ? reviewState : emptyReviewState;
  const mistake = nextMistake(rows, state.jumpId);
  const initialFilter = initialReviewFilter ?? (rows.some((row) => row.status === "wrong") ? "wrong" : mistake ? "blank" : "all");
  const filter = state.filter ?? initialFilter;
  const displayed = filter === "all" ? rows : rows.filter((row) => row.status === filter);
  const explaining = rows.filter((row) => row.explanation);
  function isExpanded(row: ReviewRow) {
    const override = state.overrides[row.question.id];
    if (typeof override === "boolean") return override;
    return state.allExpanded ?? (row.status === "wrong" || row.status === "blank");
  }
  const allExpanded = explaining.length > 0 && explaining.every(isExpanded);
  const jumpItems = review ? rows.map((row) => row.question) : questions;

  function changeReview(next: Partial<Omit<ReviewState, "result">>) {
    if (review) setReviewState({ ...state, ...next, result: review });
  }

  useEffect(() => {
    return () => {
      window.cancelAnimationFrame(jumpFrame.current);
      window.clearTimeout(clearHighlight.current);
    };
  }, []);

  function jump(id: string) {
    const row = byId.get(id);
    if (row) {
      changeReview({
        jumpId: id,
        filter: filter === "all" || filter === row.status ? filter : "all",
        overrides: row.explanation ? { ...state.overrides, [id]: true } : state.overrides,
      });
    }
    setMobileView("questions");
    window.cancelAnimationFrame(jumpFrame.current);
    jumpFrame.current = window.requestAnimationFrame(() => {
      const target = questionPane.current?.querySelector<HTMLElement>(`[data-question-id="${CSS.escape(id)}"]`);
      if (!target) return;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (highlighted.current) delete highlighted.current.dataset.jump;
      highlighted.current = target;
      target.dataset.jump = "";
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "instant" : "smooth" });
      window.clearTimeout(clearHighlight.current);
      clearHighlight.current = window.setTimeout(() => { delete target.dataset.jump; }, 1100);
    });
  }

  const questionContent = (
    <div ref={questionPane} className="exam-fill flex min-w-0 flex-col" onInvalidCapture={() => {
      if (!review && hasPassage && mobileView !== "questions") flushSync(() => setMobileView("questions"));
    }}>
      {listening?.player && !hasPassage ? <div data-listening-player className="shrink-0 bg-paper">{listening.player}</div> : null}
      {review ? (
        <ReviewHeader rows={rows} filter={filter} onFilter={(next) => changeReview({ filter: next })}
          expanded={allExpanded} canExpand={explaining.length > 0}
          onExpand={() => changeReview({ allExpanded: !allExpanded, overrides: {} })} />
      ) : null}
      <div className={`exam-fill exam-scroll flex flex-col gap-2 ${review ? "pt-2" : ""}`}>
        {hasPassage ? null : notice}
        {review ? (
          <SubmissionResult result={review} rows={displayed} isExpanded={isExpanded} renderReviewAction={renderReviewAction}
            transcriptInWorkspace={Boolean(listening)} sharedOptions={listening?.sharedOptions}
            toggleExplanation={(row) => changeReview({ overrides: { ...state.overrides, [row.question.id]: !isExpanded(row) } })} />
        ) : children}
      </div>
      {jumpItems.length > 0 ? (
        <nav aria-label="Đi đến câu hỏi" className="sticky bottom-0 z-10 flex shrink-0 items-start gap-1 border-t border-line bg-background px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
            {jumpItems.map(({ id, number }) => {
              const done = isAnswered(answers[id]);
              const row = byId.get(id);
              const label = row ? reviewStatusLabels[row.status] : done ? "Đã trả lời" : "Chưa trả lời";
              return (
                <button key={id} type="button" onClick={() => jump(id)}
                  aria-label={`Câu ${number}, ${label.toLowerCase()}`} title={label} data-review-tone={row?.status}
                  className={`min-h-9 min-w-9 shrink-0 rounded-md border px-1 text-xs font-semibold tabular-nums focus-visible:outline-offset-[-2px] ${row ? "review-tint review-outline" : done ? "border-accent bg-accent-soft text-accent-strong" : "border-(--exam-control-border) bg-panel text-ink-soft hover:bg-panel-muted"}`}>
                  {number}
                </button>
              );
            })}
          </div>
          {mistake ? (
            <button type="button" onClick={() => jump(mistake.question.id)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md border border-line-strong bg-panel px-2 text-xs font-semibold text-foreground hover:bg-panel-muted">
              {rows.some((row) => row.status === "wrong") ? "Câu sai tiếp" : "Câu trống tiếp"} <ArrowRight size={14} aria-hidden="true" />
            </button>
          ) : null}
        </nav>
      ) : null}
    </div>
  );

  if (!hasPassage) {
    return <div data-listening-layout={listening ? "single" : undefined}
      className={`exam-fill mx-auto flex w-full flex-col px-3 pt-2 pb-3 sm:px-4 ${listening ? "max-w-[820px]" : "max-w-3xl"}`}>{questionContent}</div>;
  }

  function renderPassage(passage: ExamPassage) {
    return <WorkspacePassage key={`${highlightStorageKey(highlightScope ?? "", passage.text)}:${Boolean(review)}`}
      passage={passage} questions={questions} answers={answers} review={review ? byId : undefined} jump={jump} highlightScope={highlightScope} />;
  }

  return (
    <ResizableSplitPane
      mobileView={mobileView === "questions" ? "questions" : "passage"}
      onViewChange={setMobileView}
      progress={`${answered}/${questions.length}`}
      review={Boolean(review)}
      listening={listening ? { player: listening.player, passageLabel: listening.contextLabel } : undefined}
      passage={listening ? <div data-listening-context className="exam-scroll exam-fill min-h-0">
        {notice}
        {listening.context}
      </div> : (
        <>
          {notice ? <div className="shrink-0">{notice}</div> : null}
          {passages.length === 1 && !stimulus ? (
            renderPassage(passages[0])
          ) : (
            <div className="exam-scroll min-h-0 divide-y divide-line">
              {stimulus}
              {passages.map(renderPassage)}
            </div>
          )}
        </>
      )}
      questions={questionContent}
    />
  );
}
