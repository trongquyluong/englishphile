"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ListChecks, LoaderCircle, LogIn, Quote, Sparkles } from "lucide-react";
import {
  countWords,
  isWritingReviewTimestamp,
  targetWordCountOptions,
  WRITING_GRADER_MAX_WORDS,
  WRITING_GRADER_MIN_WORDS,
  type TargetWordCount,
  type WritingGradeResult,
  type WritingReviewData,
} from "@/lib/writing-grader-shared";
import { PracticeFullscreenButton } from "@/components/problems/GymPracticeToolbar";
import { exitPracticeFullscreen, requestPracticeFullscreen } from "@/lib/gym/fullscreen";
import { authUrl } from "@/lib/auth/return-destination";
import type { WritingPrompt } from "@/lib/writing-prompts";
import {
  clearWritingDraft,
  getSafeSessionStorage,
  loadWritingDraft,
  saveWritingDraft,
} from "@/lib/writing-draft";
import {
  applySuccessfulWritingGrade,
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
  draftKey: string | null;
  practiceWorkspace?: boolean;
  readOnly?: boolean;
};

const criterionRows = [
  { key: "content", label: "Nội dung" },
  { key: "organization", label: "Bố cục" },
  { key: "language", label: "Ngôn ngữ" },
  { key: "mechanics", label: "Chính tả & trình bày" },
] as const;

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
          Điểm được ước lượng theo tiêu chí chuyên Anh và chỉ dùng để định hướng luyện tập — không phải kết quả thi chính thức.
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
            <Sparkles className="size-4 text-accent" aria-hidden="true" />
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
  draftKey,
  practiceWorkspace = false,
  readOnly = false,
}: Props) {
  const [contentState, setContentState] = useState(() =>
    createWritingFormContentState(initialReview),
  );
  const {
    targetWordCount,
    essayText,
    result,
    rubric,
    reviewingStoredResult,
    draftActive,
    draftRestored,
  } = contentState;
  const [loading, setLoading] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(
    quota?.remaining ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [dailyLimitError, setDailyLimitError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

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
    setContentState(discard.state);
    setError(null);
    setDailyLimitError(null);
  }

  const wordCountTone =
    wordCount > WRITING_GRADER_MAX_WORDS
      ? "text-danger"
      : wordCount > 0 && wordCount < WRITING_GRADER_MIN_WORDS
        ? "text-warning"
        : "text-ink-soft";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formDisabled) return;

    if (!essayText.trim()) {
      setError("Vui lòng nhập bài viết của bạn vào ô bài làm.");
      return;
    }
    if (wordCount < WRITING_GRADER_MIN_WORDS) {
      setError(`Bài viết hiện có ${wordCount} từ — cần ít nhất ${WRITING_GRADER_MIN_WORDS} từ để chấm chính xác.`);
      return;
    }
    if (wordCount > WRITING_GRADER_MAX_WORDS) {
      setError(`Bài viết hiện có ${wordCount} từ — vượt giới hạn ${WRITING_GRADER_MAX_WORDS} từ cho mỗi lần chấm. Hãy rút gọn bớt.`);
      return;
    }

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
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        result?: WritingGradeResult;
        saved?: boolean;
        rubric?: string;
        reviewTimestamp?: unknown;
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
          current,
          data.result ?? null,
          reviewTimestamp,
          data.rubric,
        ),
      );
      clearWritingDraft(getSafeSessionStorage(window), draftKey);
      requestAnimationFrame(() => {
        resultRef.current?.focus();
      });
    } catch {
      preserveCurrentDraft();
      setError("Không gửi được bài viết. Hãy kiểm tra kết nối mạng và thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-5" data-gym-workspace={practiceWorkspace || undefined}>
      {practiceWorkspace ? (
        <div className="sticky top-0 z-30 -mx-4 border-b border-line bg-panel sm:-mx-6 lg:-mx-8">
          <div className="mx-auto flex min-h-14 max-w-3xl items-center justify-between gap-1.5 px-2 sm:gap-3 sm:px-4">
            <Link href="/gym/writing" aria-label="Quay lại kho Luyện viết" onClick={exitPracticeFullscreen} className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-accent-strong hover:bg-panel-muted">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-serif font-semibold sm:text-xl" title={prompt.title}>{prompt.title}</h1>
              <a href="#essay-text" className="text-xs text-ink-soft underline-offset-2 hover:underline">Đã làm {wordCount ? 1 : 0}/1</a>
            </div>
            <PracticeFullscreenButton />
            {isAuthenticated ? <button type="submit" form="gym-writing-form" disabled={formDisabled} className="btn btn-primary shrink-0 px-2 text-xs sm:text-sm">
              {loading ? "Đang nộp…" : "Nộp bài"}
            </button> : <Link href={authUrl("/auth/sign-in", "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug))}
              className="btn btn-primary px-2 text-center text-xs sm:text-sm">Đăng nhập để nộp</Link>}
          </div>
        </div>
      ) : null}
      {isAuthenticated && quota && remainingAttempts !== null ? (
        <section className="surface rounded-2xl p-4" aria-live="polite">
          <p className="text-sm font-medium">
            Còn{" "}
            <span className="tabular-nums font-semibold text-accent-strong">
              {remainingAttempts}
            </span>
            /{quota.total} lượt chấm bài hôm nay
          </p>
        </section>
      ) : null}

      {!enabled && (isAuthenticated || !canSaveWithoutGrading) ? (
        <div className="surface rounded-2xl p-5 text-sm leading-6 text-ink-soft" role="status">
          {canSaveWithoutGrading ? "Bạn có thể lưu bài và xem tiêu chí sau khi nộp." : "Tính năng chấm bài Writing chưa sẵn sàng. Vui lòng thử lại sau."}
        </div>
      ) : null}

      {!practiceWorkspace && (enabled || canSaveWithoutGrading) && !isAuthenticated ? (
        <div className="surface flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6 text-ink-soft">{enabled ? "Đăng nhập để nộp bài và nhận nhận xét." : "Đăng nhập để lưu bài và xem tiêu chí."}</p>
          <Link href={authUrl("/auth/sign-in", "/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug))} className="btn btn-primary shrink-0 self-start sm:self-auto">
            <LogIn className="size-4" aria-hidden="true" />
            Đăng nhập
          </Link>
        </div>
      ) : null}

      {dailyLimitError ? (
        <div className="rounded-2xl bg-warning-soft p-4 text-sm leading-6 text-warning" role="alert">
          <p className="font-semibold">Đã hết lượt nộp hôm nay</p>
          <p className="mt-1">{dailyLimitError}</p>
        </div>
      ) : null}

      {draftActive ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft/60 p-4 text-sm leading-6 text-accent-strong"
          role="status"
        >
          <p>
            {draftRestored
              ? "Đã khôi phục bản nháp chưa được chấm."
              : "Bản nháp chưa được chấm đã được giữ trong phiên này."}
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleDiscardDraft}
          >
            Bỏ bản nháp
          </button>
        </div>
      ) : null}

      <form id="gym-writing-form" onSubmit={handleSubmit} className="form-sheet p-4 sm:p-6 md:p-8">
        <fieldset disabled={formDisabled} className="grid min-w-0 gap-5">
          {/* Read-only prompt display */}
          <div className="rounded-2xl bg-panel-muted p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Đề bài</p>
            <p lang="en" className="mt-2 text-base leading-7">{prompt.statement}</p>
          </div>

          {prompt.audience ? <p className="text-sm text-ink-soft">{prompt.audience}</p> : null}
          {prompt.source?.kind === "text" ? (
            <article lang="en" className="rounded-xl border border-line bg-paper p-4 sm:p-5">
              <h2 className="font-serif text-xl font-semibold">{prompt.source.title}</h2>
              <p className="mt-3 whitespace-pre-line font-serif text-[17px] leading-[1.7]">{prompt.source.text}</p>
            </article>
          ) : prompt.source?.kind === "data" ? (
            <div className="overflow-x-auto rounded-xl border border-line bg-paper p-3">
              <table lang="en" className="w-full text-left text-sm">
                <caption className="mb-3 text-left font-semibold">{prompt.source.title}<span className="block font-normal">{prompt.source.unit}</span></caption>
                <thead><tr>{prompt.source.columns.map(column => <th key={column} scope="col" className="border-b border-line px-2 py-2">{column}</th>)}</tr></thead>
                <tbody>{prompt.source.rows.map(([label, ...values]) => (
                  <tr key={label}>
                    <th scope="row" className="border-b border-line px-2 py-2">{label}</th>
                    {values.map((value, index) => <td key={index} className="border-b border-line px-2 py-2 tabular-nums">{value}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : null}
          {canSaveWithoutGrading ? (
            <p className="text-sm text-ink-soft">Độ dài theo đề · {prompt.targetWordCount}</p>
          ) : <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2 text-sm font-medium">
              <span>Dạng bài</span>
              <div className="field flex min-h-11 items-center rounded-lg border border-panel bg-panel-muted px-3 text-sm text-ink-soft">
                {prompt.formatLabel ?? prompt.essayType}
              </div>
            </div>
            <div className="grid gap-2 text-sm font-medium">
              {taskBasedGrading && !reviewingStoredResult ? <>
                <span>Độ dài theo đề</span>
                <div className="field flex min-h-11 items-center rounded-lg border border-panel bg-panel-muted px-3 text-sm text-ink-soft">
                  {prompt.targetWordCount ?? "Đề chưa nêu mục tiêu số từ"}
                </div>
              </> : <>
              <label htmlFor="target-word-count">Độ dài mục tiêu</label>
              <select
                id="target-word-count"
                value={targetWordCount}
                onChange={(event) =>
                  setContentState((current) => ({
                    ...current,
                    targetWordCount: event.target.value as TargetWordCount,
                  }))
                }
                className="field min-h-11"
              >
                {targetWordCountOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              </>}
            </div>
          </div>}

          <div className="grid gap-2 text-sm font-medium">
            <label htmlFor="essay-text">Bài viết của bạn</label>
            <textarea
              id="essay-text"
              value={essayText}
              onChange={(event) =>
                setContentState((current) => ({
                  ...current,
                  essayText: event.target.value,
                }))
              }
              rows={14}
              className="field min-h-72 resize-y p-3"
              placeholder="Viết bài bằng tiếng Anh…"
            />
            <span className={`tabular-nums text-xs font-medium ${wordCountTone}`}>
              {wordCount} từ · tối thiểu {WRITING_GRADER_MIN_WORDS}, tối đa {WRITING_GRADER_MAX_WORDS} từ
            </span>
          </div>

          {error ? (
            <p role="alert" className="rounded-2xl bg-danger-soft p-4 text-sm font-medium leading-6 text-danger">
              {error}
            </p>
          ) : null}

          {!practiceWorkspace && !readOnly ? <button type="submit" className="btn btn-primary justify-self-start" disabled={formDisabled}>
            {loading ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                {enabled ? "Đang chấm bài…" : "Đang lưu bài…"}
              </>
            ) : (
              <>
                <Sparkles className="size-4" aria-hidden="true" />
                {enabled ? "Nộp bài" : "Lưu bài"}
              </>
            )}
          </button> : null}
        </fieldset>
      </form>

      <div id="writing-grade-result" ref={resultRef} tabIndex={-1} aria-live="polite" className="scroll-mt-24">
        {readOnly ? <Link href={"/gym/writing/grader?prompt=" + encodeURIComponent(prompt.slug) + "&retry=1"} onClick={requestPracticeFullscreen}
          className="inline-block min-h-11 font-semibold text-accent-strong underline">Làm lại bài</Link> : null}
        {!readOnly && reviewingStoredResult && result ? (
          <p className="mb-4 rounded-2xl bg-accent-soft/60 p-4 text-sm leading-6 text-accent-strong">
            Đây là bài viết và kết quả chấm gần nhất của đề này. Bạn có thể sửa bài ở trên rồi nộp lại để nhận nhận xét mới.
          </p>
        ) : null}
        {result ? <GradeResultView result={result} /> : initialReview?.feedback ? (
          <section className="surface rounded-xl p-4 sm:p-6">
            <h2 className="font-semibold">Phản hồi đã lưu</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{initialReview.feedback}</p>
          </section>
        ) : null}
        {rubric ? (
          <section className="surface mt-4 rounded-xl p-4 sm:p-6">
            <h2 className="font-semibold">{result || initialReview?.feedback ? "Barem theo đề" : "Đã lưu · Chưa chấm"}</h2>
            {!result ? <p className="mt-2 text-sm font-semibold">Tiêu chí tự xem lại</p> : null}
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-ink-soft">{rubric}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
