"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ListChecks, LoaderCircle, Quote } from "lucide-react";
import {
  countWords,
  WRITING_GRADER_MAX_ESSAY_CHARS,
  isWritingReviewTimestamp,
  targetWordCountOptions,
  WRITING_GRADER_MAX_WORDS,
  writingMinimumWords,
  type TargetWordCount,
  type WritingGradeResult,
  type WritingReviewData,
} from "@/lib/writing-grader-shared";
import { PracticeFullscreenButton } from "@/components/problems/GymPracticeToolbar";
import { exitPracticeFullscreen, requestPracticeFullscreen } from "@/lib/gym/fullscreen";
import { authUrl } from "@/lib/auth/return-destination";
import { readWritingLength } from "@/lib/writing-task";
import { WritingPrompt as WritingPromptContent } from "./WritingPrompt";
import { WritingReference } from "./WritingReference";
import { WritingTimer } from "./WritingTimer";
import { WritingAnnotations } from "./WritingAnnotations";
import { PreviousWritingFeedback, WritingRevisionComparison } from "./WritingRevision";
import { WritingUpgradesView } from "./WritingUpgrades";
import type { WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";
import { gymRevisionHref, gymRevisionScore, gymWritingCriteria, gymWritingResultHref, isWritingSubmissionId } from "@/lib/writing/revision";
import type { WritingPrompt } from "@/lib/writing-prompts";
import {
  clearWritingDraft,
  getSafeSessionStorage,
  loadWritingDraft,
  saveWritingDraft,
} from "@/lib/writing-draft";
import {
  applySuccessfulWritingGrade,
  beginWritingRevision,
  createWritingFormContentState,
  discardWritingDraft,
  preserveFailedWritingDraft,
  reconcileWritingDraft,
} from "@/lib/writing-grader-form-state";

type PromptData = WritingPrompt;

type Props = {
  enabled: boolean;
  canSaveWithoutGrading?: boolean;
  taskBasedGrading?: boolean;
  isAuthenticated: boolean;
  prompt: PromptData;
  quota: {
    remaining: number;
    total: number;
  } | null;
  initialReview: WritingReviewData | null;
  initialUpgrades?: WritingUpgrades;
  previousReview?: WritingReviewData | null;
  draftKey: string | null;
  practiceWorkspace?: boolean;
  readOnly?: boolean;
  startRevision?: boolean;
  submissionId?: string;
};

const criterionRows = gymWritingCriteria;

function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function resolveRemainingAttempts(
  value: unknown,
  current: number | null,
  total: number | null,
): number | null {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    total === null ||
    value < 0 ||
    value > total
  ) {
    return current;
  }
  return value;
}

function CriterionCard({ label, score, maxScore, comment }: { label: string; score: number; maxScore: number; comment: string }) {
  const percent = maxScore > 0 ? Math.min(100, Math.max(0, (score / maxScore) * 100)) : 0;
  return (
    <div className="rounded-2xl bg-panel-muted p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="tabular-nums text-sm font-semibold">
          {formatScore(score)}
          <span className="font-medium text-ink-soft">/{maxScore}</span>
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      {comment ? <p className="mt-3 text-sm leading-6 text-ink-soft">{comment}</p> : null}
    </div>
  );
}

export function GradeResultView({ result }: { result: WritingGradeResult }) {
  return (
    <div className="grid gap-4">
      <section className="border-y border-line bg-paper p-4 sm:p-6">
        <p className="text-sm font-semibold text-accent">Điểm ước lượng</p>
        <p className="tabular-nums mt-2 text-5xl font-semibold tracking-tight">
          {formatScore(result.totalScore)}
          <span className="text-2xl font-medium text-ink-soft">/{result.maxScore}</span>
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft text-pretty">
          Điểm theo tiêu chí Chuyên Anh giúp bạn chọn nội dung cần luyện thêm.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {criterionRows.map((row) => (
          <CriterionCard
            key={row.key}
            label={row.label}
            score={result.criteria[row.key].score}
            maxScore={result.criteria[row.key].maxScore}
            comment={result.criteria[row.key].comment}
          />
        ))}
      </section>

      {result.warnings.length ? (
        <section className="rounded-3xl bg-warning-soft p-5">
          <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-sm leading-6 text-warning">
            {result.warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.overallComment ? (
        <section className="study-panel min-w-0 p-4 sm:p-6">
          <h3 className="text-lg font-semibold">Nhận xét chung</h3>
          <p className="mt-2 text-sm leading-7 text-ink-soft text-pretty">{result.overallComment}</p>
        </section>
      ) : null}

      {result.strengths.length || result.priorityIssues.length ? (
        <section className="grid gap-3 md:grid-cols-2">
          {result.strengths.length ? (
            <div className="study-panel min-w-0 p-4 sm:p-6">
              <h3 className="text-lg font-semibold">Điểm mạnh</h3>
              <ul className="mt-3 grid gap-2.5">
                {result.strengths.map((strength, index) => (
                  <li key={index} className="flex gap-2.5 text-sm leading-6 text-ink-soft">
                    <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
                    <span>{strength}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.priorityIssues.length ? (
            <div className="study-panel min-w-0 p-4 sm:p-6">
              <h3 className="text-lg font-semibold">Cần ưu tiên sửa</h3>
              <ul className="mt-3 grid gap-2.5">
                {result.priorityIssues.map((issue, index) => (
                  <li key={index} className="flex gap-2.5 text-sm leading-6 text-ink-soft">
                    <span className="mt-1 shrink-0 text-warning" aria-hidden="true">⚠</span>
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {result.detailedFeedback.length ? (
        <section className="study-panel min-w-0 p-4 sm:p-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Quote className="size-4 text-accent" aria-hidden="true" />
            Nhận xét theo trích dẫn
          </h3>
          <div className="mt-4 grid gap-3">
            {result.detailedFeedback.map((item, index) => (
              <article key={index} className="rounded-2xl bg-panel-muted p-4">
                <blockquote className="border-l-2 border-accent pl-3 text-sm italic leading-6 break-words">
                  „{item.quote}&quot;
                </blockquote>
                <p className="mt-3 text-sm leading-6">
                  <span className="font-semibold">Vấn đề: </span>
                  {item.issue}
                </p>
                {item.explanation ? (
                  <p className="mt-1.5 text-sm leading-6 text-ink-soft">
                    <span className="font-semibold text-foreground">Vì sao quan trọng: </span>
                    {item.explanation}
                  </p>
                ) : null}
                {item.suggestedRevision ? (
                  <p className="mt-2.5 rounded-xl bg-accent-soft/60 p-3 text-sm leading-6 text-accent-strong break-words">
                    <span className="font-semibold">Gợi ý sửa: </span>
                    {item.suggestedRevision}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {result.suggestedRewrite?.thesis || result.suggestedRewrite?.paragraph ? (
        <section className="study-panel min-w-0 p-4 sm:p-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Check className="size-4 text-accent" aria-hidden="true" />
            Gợi ý viết lại
          </h3>
          {result.suggestedRewrite.thesis ? (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Thesis gợi ý</p>
              <p className="mt-1.5 rounded-2xl bg-panel-muted p-4 text-sm leading-7 break-words">{result.suggestedRewrite.thesis}</p>
            </div>
          ) : null}
          {result.suggestedRewrite.paragraph ? (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Đoạn văn gợi ý</p>
              <p className="mt-1.5 rounded-2xl bg-panel-muted p-4 text-sm leading-7 break-words">{result.suggestedRewrite.paragraph}</p>
            </div>
          ) : null}
        </section>
      ) : null}

      {result.nextPracticeTasks.length ? (
        <section className="study-panel min-w-0 p-4 sm:p-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <ListChecks className="size-4 text-accent" aria-hidden="true" />
            Bài luyện tiếp theo
          </h3>
          <ol className="mt-3 grid gap-2.5">
            {result.nextPracticeTasks.map((task, index) => (
              <li key={index} className="flex gap-3 text-sm leading-6 text-ink-soft">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-bold text-on-accent">
                  {index + 1}
                </span>
                <span>{task}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

export function WritingGraderForm({
  enabled,
  canSaveWithoutGrading = false,
  taskBasedGrading = false,
  isAuthenticated,
  prompt,
  quota,
  initialReview,
  initialUpgrades,
  previousReview,
  draftKey,
  practiceWorkspace = false,
  readOnly = false,
  startRevision = false,
  submissionId,
}: Props) {
  const [contentState, setContentState] = useState(() => {
    const state = createWritingFormContentState(initialReview);
    return startRevision ? beginWritingRevision(state) : state;
  });
  const {
    targetWordCount,
    essayText,
    result,
    reviewingStoredResult,
    draftActive,
    draftRestored,
    latestSuccessfulReview,
  } = contentState;
  const [loading, setLoading] = useState(false);
  const [upgrades, setUpgrades] = useState(initialUpgrades);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(
    quota?.remaining ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [dailyLimitError, setDailyLimitError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  const [draftStorageFailed, setDraftStorageFailed] = useState(false);

  useEffect(() => {
    if (!draftKey) return;
    const storage = getSafeSessionStorage(window);
    const draft = loadWritingDraft(storage, draftKey);
    if (!draft) return;
    const initialReconciliation = reconcileWritingDraft(
      createWritingFormContentState(initialReview),
      draft,
    );
    if (initialReconciliation.staleDraft) {
      clearWritingDraft(storage, draftKey);
      return;
    }

    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setContentState((current) => reconcileWritingDraft(current, draft).state);
    });
    return () => {
      active = false;
    };
  }, [draftKey, initialReview]);

  const wordCount = useMemo(() => countWords(essayText), [essayText]);
  const formDisabled = readOnly || (!enabled && !canSaveWithoutGrading) || !isAuthenticated || loading;

  function preserveCurrentDraft(): void {
    const draftSaved = saveWritingDraft(getSafeSessionStorage(window), draftKey, {
      essayText,
      targetWordCount,
    });
    setContentState((current) =>
      preserveFailedWritingDraft(current, draftSaved),
    );
  }

  function handleDiscardDraft(): void {
    const deletionConfirmed = clearWritingDraft(
      getSafeSessionStorage(window),
      draftKey,
    );
    const discard = discardWritingDraft(contentState, deletionConfirmed);
    if (!discard.discarded) {
      setError(discard.error);
      return;
    }
    setContentState(startRevision ? beginWritingRevision(discard.state) : discard.state);
    setError(null);
    setDailyLimitError(null);
    setDraftStorageFailed(false);
  }

  const length = readWritingLength(taskBasedGrading ? prompt.targetWordCount : undefined) ??
    readWritingLength(targetWordCount);
  const progressMax = length ? length.kind === "minimum" ? length.min : length.max : WRITING_GRADER_MAX_WORDS;
  const wordCountTone = length && wordCount >= length.min
    ? length.kind !== "minimum" && wordCount > length.max ? "text-warning" : "text-success"
    : "text-ink-soft";
  const minutes = prompt.writingFormat === "essay" ? prompt.level === "THPT" ? 40 : 35 : prompt.writingFormat === "report" ? 20 : 15;
  const title = prompt.sourceTitle ?? prompt.title;
  const backHref = prompt.level ? "/gym/writing?level=" + prompt.level + (prompt.writingFormat ? "&format=" + prompt.writingFormat : "") : "/gym/writing";
  const signInHref = authUrl("/auth/sign-in", "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug));
  const saved = Boolean(latestSuccessfulReview && !draftActive &&
    (reviewingStoredResult || result || (!startRevision && !draftStorageFailed && essayText === latestSuccessfulReview.essayText)));
  const displayedResult = result ?? latestSuccessfulReview?.result;
  const revisionBase = startRevision ? initialReview : previousReview;
  const canCompare = saved && revisionBase?.result && latestSuccessfulReview?.result &&
    revisionBase.submissionId !== latestSuccessfulReview.submissionId;
  const reviewSubmissionId = latestSuccessfulReview?.submissionId ?? submissionId;

  function updateEssay(next: string) {
    const storage = getSafeSessionStorage(window);
    const draftSaved = next.trim()
      ? saveWritingDraft(storage, draftKey, { essayText: next, targetWordCount })
      : false;
    if (!next.trim()) clearWritingDraft(storage, draftKey);
    setDraftStorageFailed(Boolean(draftKey && next.trim() && !draftSaved));
    setContentState(current => ({
      ...beginWritingRevision(current),
      essayText: next,
      draftActive: draftSaved,
    }));
    setError(null);
  }

  function revise() {
    if (formDisabled) return;
    updateEssay(essayText);
    requestAnimationFrame(() => editorRef.current?.focus());
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formDisabled || submitting.current) return;

    if (!essayText.trim()) {
      setError("Vui lòng nhập bài viết của bạn vào ô bài làm.");
      return;
    }
    const minimumWords = writingMinimumWords(taskBasedGrading ? prompt.targetWordCount : undefined);
    if (wordCount < minimumWords) {
      setError(`Bài viết hiện có ${wordCount} từ — cần ít nhất ${minimumWords} từ để chấm chính xác.`);
      return;
    }
    if (wordCount > WRITING_GRADER_MAX_WORDS) {
      setError(`Bài viết hiện có ${wordCount} từ — vượt giới hạn ${WRITING_GRADER_MAX_WORDS} từ cho mỗi lần chấm. Hãy rút gọn bớt.`);
      return;
    }

    submitting.current = true;
    setLoading(true);
    setError(null);
    setDailyLimitError(null);
    try {
      const response = await fetch("/api/writing/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptSlug: prompt.slug,
          essayText,
          targetWordCount,
          ...(startRevision && enabled && initialReview?.submissionId ? { revisedFromId: initialReview.submissionId } : {}),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        result?: WritingGradeResult;
        saved?: boolean;
        reviewTimestamp?: unknown;
        submissionId?: string;
        upgrades?: WritingUpgrades;
        remaining?: unknown;
        error?: string;
      } | null;

      setRemainingAttempts((current) =>
        resolveRemainingAttempts(
          data?.remaining,
          current,
          quota?.total ?? null,
        ),
      );

      if (!response.ok || !data || (!data.result && !data.saved)) {
        preserveCurrentDraft();
        const remainingAfterFailure = resolveRemainingAttempts(
          data?.remaining,
          remainingAttempts,
          quota?.total ?? null,
        );
        if (response.status === 429 && remainingAfterFailure === 0) {
          setDailyLimitError(data?.error ?? "Bạn đã dùng hết 2 lượt chấm Writing hôm nay. Hãy quay lại vào ngày mai.");
        } else {
          setError(data?.error ?? "Có lỗi xảy ra khi chấm bài. Vui lòng thử lại.");
        }
        return;
      }
      const reviewTimestamp = isWritingReviewTimestamp(data.reviewTimestamp)
        ? data.reviewTimestamp
        : Date.now();
      setContentState((current) =>
        applySuccessfulWritingGrade(
          { ...current, essayText: current.essayText.trim() },
          data.result ?? null,
          reviewTimestamp,
          data.submissionId,
        ),
      );
      setUpgrades(data.upgrades);
      clearWritingDraft(getSafeSessionStorage(window), draftKey);
      setDraftStorageFailed(false);
      if (startRevision && isWritingSubmissionId(data.submissionId)) {
        window.history.replaceState(null, "", gymWritingResultHref(prompt.slug, data.submissionId));
      }
      requestAnimationFrame(() => {
        resultRef.current?.focus();
      });
    } catch {
      preserveCurrentDraft();
      setError("Không gửi được bài viết. Hãy kiểm tra kết nối mạng và thử lại.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-5" data-gym-workspace={practiceWorkspace || undefined}>
      {practiceWorkspace ? (
        <div data-gym-toolbar className="sticky top-0 z-30 -mx-(--page-gutter) border-b border-line bg-panel">
          <div className="mx-auto flex min-h-14 max-w-7xl items-center gap-2 px-(--page-gutter)">
            <Link href={backHref} aria-label="Quay lại kho luyện viết" onClick={exitPracticeFullscreen}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md text-sm font-semibold text-accent-strong hover:underline">
              <ArrowLeft className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Về kho đề</span>
            </Link>
            <span className="min-w-0 flex-1">
              <a href="#essay-text" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline lg:hidden">Đến ô viết</a>
              <span className="hidden text-sm font-semibold lg:inline">Gym Writing</span>
            </span>
            {isAuthenticated ? <button type="submit" form="gym-writing-form" disabled={formDisabled}
              className="btn btn-primary shrink-0 px-3 text-sm">
              {loading ? "Đang nộp…" : enabled ? "Nộp bài" : "Lưu bài"}
            </button> : <Link href={signInHref} className="btn btn-primary shrink-0 px-3 text-sm">Đăng nhập</Link>}
          </div>
        </div>
      ) : null}

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]">
        <section aria-labelledby="writing-prompt-heading"
          className={`grid min-w-0 gap-4 rounded-xl border border-line bg-paper p-3 sm:p-5
            ${practiceWorkspace ? "lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto" : ""}`}>
          <header className="grid min-w-0 gap-2">
            {practiceWorkspace ? <h1 id="writing-prompt-heading" className="font-serif text-2xl font-semibold wrap-anywhere sm:text-3xl">{title}</h1>
              : <h2 id="writing-prompt-heading" className="section-title">Đề bài</h2>}
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-soft">
              {prompt.level ? <span>{prompt.level}</span> : null}
              <span>{prompt.formatLabel ?? prompt.essayType}</span>
              {prompt.targetWordCount ? <span>{prompt.targetWordCount}</span> : null}
            </p>
            {prompt.examOrigin ? <p className="text-sm text-ink-soft wrap-anywhere"><span className="font-semibold">Nguồn đề</span> · {prompt.examOrigin}</p> : null}
          </header>
          <div className="grid min-w-0 gap-2">
            {practiceWorkspace ? <h2 className="text-sm font-semibold">Đề bài</h2> : null}
            <WritingPromptContent text={prompt.statement} />
            {prompt.audience ? <p className="text-sm text-ink-soft">Người nhận · <span lang="en">{prompt.audience}</span></p> : null}
          </div>
          {prompt.source ? <WritingReference source={prompt.source} report={prompt.writingFormat === "report"} /> : null}
          <details className="border-t border-line">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Tiêu chí chấm tổng quan</summary>
            <ul className="grid gap-1 pl-5 text-sm text-ink-soft">
              {criterionRows.map(row => <li key={row.key} className="list-disc">{row.label} · {row.key === "mechanics" ? 3 : 9} điểm</li>)}
            </ul>
          </details>
        </section>

        <form id="gym-writing-form" onSubmit={handleSubmit} className="form-sheet grid min-w-0 gap-3 p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <label htmlFor="essay-text" className="font-semibold">Bài viết của bạn</label>
            {practiceWorkspace ? <PracticeFullscreenButton /> : null}
          </div>

          {!readOnly && !taskBasedGrading ? <label className="grid gap-1 text-sm font-medium">Độ dài mục tiêu
            <select value={targetWordCount} disabled={formDisabled} className="field min-h-11 text-base"
              onChange={event => {
                const next = event.target.value as TargetWordCount;
                if (draftActive) saveWritingDraft(getSafeSessionStorage(window), draftKey, { essayText, targetWordCount: next });
                setContentState(current => ({ ...current, targetWordCount: next }));
              }}>
              {targetWordCountOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label> : null}
          {!readOnly ? <div className="grid min-w-0 gap-2 border-y border-line py-2">
            <div className={`text-sm tabular-nums ${wordCountTone}`}>
              <span className="font-semibold">{wordCount} từ</span>
              {length ? <span className="text-ink-soft"> / {taskBasedGrading && prompt.targetWordCount ? prompt.targetWordCount
                : targetWordCountOptions.find(option => option.value === targetWordCount)?.label}</span> : null}
              {length && wordCount > 0 ? <span className="ml-2">{wordCount < length.min ? `Còn ${length.min - wordCount} từ`
                : length.kind !== "minimum" && wordCount > length.max ? `Vượt ${wordCount - length.max} từ` : "Đạt mục tiêu"}</span> : null}
            </div>
            <progress aria-label="Tiến độ số từ" className={`h-2 w-full min-w-0 appearance-none overflow-hidden rounded bg-chart-track
                [&::-webkit-progress-bar]:bg-chart-track [&::-webkit-progress-value]:bg-current [&::-moz-progress-bar]:bg-current ${wordCountTone}`}
              max={progressMax} value={Math.min(wordCount, progressMax)} />
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <WritingTimer minutes={minutes} />
              {quota && remainingAttempts !== null ? <p aria-live="polite" className="text-sm text-ink-soft tabular-nums">
                Còn {remainingAttempts}/{quota.total} lượt chấm hôm nay
              </p> : null}
            </div>
          </div> : null}

          {startRevision && !saved && initialReview?.result ? <PreviousWritingFeedback
            issues={initialReview.result.priorityIssues.length ? initialReview.result.priorityIssues
              : initialReview.result.nextPracticeTasks.length ? initialReview.result.nextPracticeTasks : [initialReview.result.overallComment].filter(Boolean)}
            upgrades={initialUpgrades} /> : null}
          <textarea ref={editorRef} id="essay-text" lang="en" value={essayText}
            disabled={loading} readOnly={formDisabled && !loading} maxLength={WRITING_GRADER_MAX_ESSAY_CHARS}
            onChange={event => updateEssay(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.altKey &&
                !event.shiftKey && !event.nativeEvent.isComposing && !formDisabled) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={15} className="field min-h-56 w-full min-w-0 scroll-mt-24 resize-y p-3 text-base leading-7" placeholder="Viết bài bằng tiếng Anh…" />

          {!readOnly ? <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 text-sm text-ink-soft">
            <p role="status">{draftStorageFailed ? "Chưa thể tự lưu bản nháp." : draftRestored ? "Đã khôi phục bản nháp chưa được chấm."
              : draftActive ? "Đã tự lưu nháp trong thẻ này." : saved ? "Đã lưu lượt nộp." : "Bản nháp được lưu trong thẻ này."}</p>
            {draftActive ? <button type="button" onClick={handleDiscardDraft} disabled={loading}
              className="min-h-11 font-semibold text-accent-strong underline">Bỏ bản nháp</button> : null}
          </div> : null}

          {!readOnly && !isAuthenticated ? <p className="text-sm text-ink-soft">
            <Link href={signInHref} className="font-semibold text-accent-strong underline">Đăng nhập</Link> để viết và nộp bài.
          </p> : null}
          {!readOnly && isAuthenticated && !enabled ? <p role="status" className="text-sm text-ink-soft">
            {canSaveWithoutGrading ? "Bạn có thể lưu bài để xem lại trong lịch sử." : "Tính năng chấm bài Writing chưa sẵn sàng."}
          </p> : null}
          {error || dailyLimitError ? <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error ?? dailyLimitError}</p> : null}
          {!readOnly && isAuthenticated ? <button type="submit" className="btn btn-primary justify-self-start" disabled={formDisabled}>
            {loading ? <><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {enabled ? "Đang chấm bài…" : "Đang lưu bài…"}</> : enabled ? "Nộp bài" : "Lưu bài"}
          </button> : null}
        </form>
      </div>

      <div id="writing-grade-result" ref={resultRef} tabIndex={-1} className="grid min-w-0 scroll-mt-24 gap-4">
        {reviewSubmissionId && saved && enabled && displayedResult ? <Link href={gymRevisionHref(prompt.slug, reviewSubmissionId)}
          prefetch={false} className="btn btn-secondary justify-self-start">Viết lại từ bản này</Link>
          : readOnly && submissionId && !displayedResult ? <Link href={gymRevisionHref(prompt.slug, submissionId)}
            onClick={requestPracticeFullscreen} className="btn btn-secondary justify-self-start">Sửa bài &amp; nộp lượt mới</Link>
          : saved && !formDisabled ? <button type="button" onClick={revise} className="btn btn-secondary justify-self-start">
            Sửa bài &amp; nộp lượt mới
          </button> : null}
        {canCompare && revisionBase.result && latestSuccessfulReview.result ? <WritingRevisionComparison
          before={gymRevisionScore(revisionBase.result, revisionBase.essayText)}
          after={gymRevisionScore(latestSuccessfulReview.result, latestSuccessfulReview.essayText)} /> : null}
        {displayedResult ? <>
          {!result ? <h2 className="section-title">Nhận xét lượt trước</h2> : null}
          <GradeResultView result={displayedResult} />
          <WritingUpgradesView upgrades={upgrades} />
          {displayedResult.annotations ? <WritingAnnotations text={latestSuccessfulReview?.essayText ?? essayText}
            annotations={displayedResult.annotations} /> : null}
        </> : saved && latestSuccessfulReview?.feedback ? (
          <section className="surface rounded-xl p-4 sm:p-6">
            <h2 className="font-semibold">Phản hồi đã lưu</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{latestSuccessfulReview.feedback}</p>
          </section>
        ) : saved ? <p role="status" className="text-sm text-ink-soft">Đã lưu bài để xem lại trong lịch sử.</p> : null}
      </div>
    </div>
  );
}
