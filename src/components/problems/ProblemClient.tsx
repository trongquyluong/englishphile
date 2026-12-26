"use client";

import Link from "next/link";
import { type SyntheticEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { gymBankForSkill, gymPathBySkill } from "@/lib/gym/catalog";
import { useTimedPractice } from "./useTimedPractice";
import { isTimedPractice } from "@/lib/problems/timed-practice";
import { requestPracticeFullscreen } from "@/lib/gym/fullscreen";
import { PracticeFullscreenButton } from "./GymPracticeToolbar";
import { GymClock, GymTimer } from "./GymTimer";
import { MockDialog } from "@/components/contests/MockDesk";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { savedReviewQuestions, withSubmittedAnswers } from "@/components/exam/review-model";
import { collectPassages } from "@/components/exam/exam-questions";
import { gymQuestionItems, QuestionRenderer } from "@/components/questions/QuestionRenderer";
import { ListeningPractice } from "@/components/questions/ListeningPractice";
import type { AnswerMap, ClientProblem, SubmissionResultPayload } from "@/lib/problem-types";
import type { SubmissionStatus } from "@prisma/client";
import { parseSavedSubmissionResult, parseSubmissionResult } from "@/lib/submission-result-client";
import { submissionHistorySummary, submissionStatusLabels } from "@/lib/labels";
import { authUrl } from "@/lib/auth/return-destination";

type HistoryItem = {
  id: string;
  status: string;
  mode?: string;
  score: number | null;
  total: number | null;
  createdAt: string;
};

type ProblemClientProps = {
  problem: ClientProblem;
  displayTitle?: string;
  backHref?: string;
  history: HistoryItem[];
  isAuthenticated: boolean;
  learnerId?: string;
  previewMode?: boolean;
  reviewOnly?: boolean;
  practiceClosed?: boolean;
  restartTimedPractice?: boolean;
  questionSetVersion?: string;
  initialResult?: SubmissionResultPayload;
};

/** Production Client Component guard: preview must return before fetch/persistence. */
export function preventsProblemSubmission(previewMode: boolean) {
  return previewMode;
}

export async function requestProblemSubmission(
  previewMode: boolean,
  persist: () => Promise<Response>,
): Promise<Response | null> {
  return previewMode ? null : persist();
}

const noDraftSubscription = () => () => {};
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const SUBMISSION_REQUEST_TIMEOUT_MS = 20_000;

export function parsePendingSubmissionPayload(
  raw: string | null,
  expectedProblemId: string,
  expectedQuestionSetVersion: string | undefined,
): string | null {
  if (!raw || !expectedQuestionSetVersion || raw.length > 220_000) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (
      record.problemId !== expectedProblemId ||
      record.questionSetVersion !== expectedQuestionSetVersion ||
      typeof record.attemptId !== "string" ||
      !UUID_V4_PATTERN.test(record.attemptId) ||
      !record.answers ||
      typeof record.answers !== "object" ||
      Array.isArray(record.answers)
    ) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function parseDraft(raw: string | null, questionIds: string[]): AnswerMap {
  if (!raw || raw.length > 200_000) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const allowed = new Set(questionIds);
    return Object.fromEntries(Object.entries(parsed).filter(([id, value]) => allowed.has(id) && (
      typeof value === "string" || (value !== null && typeof value === "object" && !Array.isArray(value) &&
        Object.values(value).every((part) => typeof part === "string"))
    )));
  } catch { return {}; }
}

export function ProblemClient({ problem, displayTitle, backHref, history, isAuthenticated, learnerId, previewMode = false, reviewOnly = false, practiceClosed = false, restartTimedPractice = false, questionSetVersion, initialResult }: ProblemClientProps) {
  const [editedAnswers, setAnswers] = useState<AnswerMap | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const [result, setResult] = useState<SubmissionResultPayload | null>(initialResult ?? null);
  const [visibleHistory, setVisibleHistory] = useState(history);
  const submittingRef = useRef(false);
  const [confirm, setConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<string | null>(null);
  const [loadingSubmissionId, setLoadingSubmissionId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const draftKey = !previewMode && !reviewOnly && questionSetVersion ? `englishphile:practice-draft:${problem.id}:${questionSetVersion}` : null;
  const pendingKey = draftKey && isAuthenticated ? `${draftKey}:pending:${learnerId ?? "learner"}` : null;

  const isLexico = gymBankForSkill(problem.skillType) === "LEXICO";
  const hasTimer = !previewMode && !reviewOnly && isTimedPractice(problem.skillType, problem.estimatedMinutes) && Boolean(problem.questions.length);
  const gymWorkspace = !previewMode && !reviewOnly;
  const questions = gymQuestionItems(problem, previewMode);
  const serverTimer = hasTimer && isAuthenticated && !result;
  const questionIds = useMemo(() => [...problem.questions].sort((a, b) => a.orderIndex - b.orderIndex).map((question) => question.id), [problem.questions]);
  const restoreLocalAnswers = useCallback(() => {
    try {
      return draftKey ? parseDraft(window.sessionStorage.getItem(draftKey), questionIds) : {};
    } catch { return {}; }
  }, [draftKey, questionIds]);
  const timed = useTimedPractice(problem.id, questionSetVersion, serverTimer, restartTimedPractice,
    pendingKey ? pendingKey + ":timed" : undefined, restoreLocalAnswers);
  const [guestExpired, setGuestExpired] = useState(false);
  const expired = serverTimer ? timed.seconds === 0 : guestExpired;
  const timedBlocked = serverTimer && (timed.state?.kind !== "active" || timed.status === "error" || timed.status === "auth");
  const timerKey = hasTimer && !isAuthenticated && draftKey ? draftKey + ":timer:guest" : null;
  const positionKey = gymWorkspace && !result && draftKey ? draftKey + ":question:" + (learnerId ?? "guest") : null;
  const attemptId = timed.state?.kind === "active" ? timed.state.id : undefined;
  const questionsRegion = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);

  useEffect(() => {
    if (!positionKey || expired || (serverTimer && !attemptId)) return;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(positionKey) ?? "null");
      if (!saved || (saved.attemptId && saved.attemptId !== attemptId)) return;
      const question = questionsRegion.current?.querySelector(`[data-practice-question="${CSS.escape(saved.questionId)}"]`);
      question?.scrollIntoView({ block: "start" });
    } catch { /* Position is optional when browser storage is unavailable. */ }
  }, [attemptId, expired, positionKey, serverTimer]);

  function storePosition(questionId: string) {
    if (!positionKey || expired) return;
    try {
      window.sessionStorage.setItem(positionKey, JSON.stringify({ questionId, attemptId }));
    } catch { /* Position is optional when browser storage is unavailable. */ }
  }

  function rememberQuestion(event: SyntheticEvent) {
    if (!(event.target instanceof Element)) return;
    const questionId = event.target.closest<HTMLElement>("[data-practice-question]")?.dataset.practiceQuestion;
    if (questionId) storePosition(questionId);
  }

  const storedDraft = useSyncExternalStore(noDraftSubscription, () => {
    try { return draftKey ? window.sessionStorage.getItem(draftKey) : null; } catch { return null; }
  }, () => null);
  const storedPending = useSyncExternalStore(noDraftSubscription, () => {
    try {
      return pendingKey
        ? parsePendingSubmissionPayload(window.sessionStorage.getItem(pendingKey), problem.id, questionSetVersion)
        : null;
    } catch {
      return null;
    }
  }, () => null);
  const pending = !serverTimer && Boolean(pendingPayload || storedPending);
  const fallbackPendingAnswers = useMemo(() => {
    const rawPending = pendingPayload ?? storedPending;
    if (!rawPending) return {};
    try {
      const parsed = JSON.parse(rawPending) as { answers?: unknown };
      return parseDraft(parsed.answers ? JSON.stringify(parsed.answers) : null, questionIds);
    } catch {
      return {};
    }
  }, [pendingPayload, storedPending, questionIds]);
  const localAnswers = useMemo(
    () => storedDraft ? parseDraft(storedDraft, questionIds) : fallbackPendingAnswers,
    [fallbackPendingAnswers, questionIds, storedDraft],
  );
  const answers = serverTimer ? timed.state?.kind === "ready" && !restartTimedPractice ? localAnswers : timed.answers : editedAnswers ?? localAnswers;

  const answeredQuestions = new Set(problem.questions.filter((question) => {
    const answer = answers[question.id];
    if (answer && typeof answer === "object") {
      if (question.type === "ERROR_IDENTIFICATION") {
        const parts = answer as { part?: string; correction?: string };
        return Boolean(parts.part && parts.correction?.trim());
      }
      return Object.values(answer).some((value) => String(value ?? "").trim());
    }
    return Boolean(String(answer ?? "").trim());
  }).map(question => question.id));
  const answeredCount = answeredQuestions.size;

  const handleChange = (questionId: string, value: unknown) => {
    if (expired || timedBlocked || pending) return;
    if (serverTimer) {
      timed.change(questionId, value);
      return;
    }
    const next = { ...answers, [questionId]: value };
    setAnswers(next);
    if (draftKey) {
      try {
        const serialized = JSON.stringify(next);
        if (serialized.length > 200_000) throw new Error("draft too large");
        window.sessionStorage.setItem(draftKey, serialized);
        setDraftUnavailable(false);
      } catch {
        setDraftUnavailable(true);
      }
    }
  };

  const handleSubmit = async () => {
    if (submittingRef.current) return;
    if (preventsProblemSubmission(previewMode)) {
      setError("Chế độ xem trước dành cho quản trị — không lưu kết quả.");
      return;
    }

    if (serverTimer) {
      if (!timedBlocked && !expired) await timed.request("submit");
      return;
    }
    if (!pending && answeredCount === 0) {
      setError("Hãy trả lời ít nhất một câu trước khi nộp bài.");
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setError(null);
    setResult(null);
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      if (!pendingKey || !questionSetVersion) {
        throw new Error("Pending submission storage unavailable");
      }
      let payload = parsePendingSubmissionPayload(pendingPayload, problem.id, questionSetVersion);
      if (!payload) {
        payload = parsePendingSubmissionPayload(window.sessionStorage.getItem(pendingKey), problem.id, questionSetVersion);
      }
      if (!payload) {
        const attemptId = globalThis.crypto?.randomUUID?.();
        if (!attemptId || !UUID_V4_PATTERN.test(attemptId)) {
          throw new Error("Stable attempt identifier unavailable");
        }
        payload = JSON.stringify({ problemId: problem.id, questionSetVersion, answers, attemptId });
        window.sessionStorage.setItem(pendingKey, payload);
      }
      setPendingPayload(payload);

      const controller = typeof AbortController === "function" ? new AbortController() : null;
      if (controller) {
        timeoutId = setTimeout(() => controller.abort(), SUBMISSION_REQUEST_TIMEOUT_MS);
      }

      const response = await requestProblemSubmission(previewMode, () => fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Englishphile-Review": "gym" },
        body: payload,
        ...(controller ? { signal: controller.signal } : {}),
      }));
      if (!response) return;
      if (!response.ok) {
        let errorCode: string | null = null;
        try {
          const errorBody = await response.json();
          if (errorBody && typeof errorBody === "object" && typeof (errorBody as { code?: unknown }).code === "string") {
            errorCode = (errorBody as { code: string }).code;
          }
        } catch {
          // Non-JSON error bodies still map cleanly by HTTP status.
        }
        if (response.status === 401) {
          setSessionExpired(true);
          setError("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.");
        } else if (response.status === 409) {
          setError(
            errorCode === "ATTEMPT_CONFLICT"
              ? "Lượt nộp không khớp với dữ liệu đã lưu. Hãy sao chép câu trả lời và tải lại trang."
              : "Nội dung bài đã thay đổi. Hãy sao chép câu trả lời trước khi tải lại trang.",
          );
        } else if (response.status === 429) {
          setError("Bạn nộp bài quá nhanh. Bài làm của bạn vẫn được giữ nguyên — vui lòng đợi một lát rồi thử lại.");
        } else if (response.status === 503) {
          setError("Hệ thống đang bận, bài làm của bạn vẫn được giữ nguyên. Hãy thử nộp lại.");
        } else {
          setError("Không thể xác nhận kết quả. Hãy thử nộp lại hoặc kiểm tra lịch sử.");
        }
        return;
      }
      const saved = parseSubmissionResult(await response.json(), problem.questions.map((question) => question.id));
      if (!saved.submissionId) throw new Error("Missing saved submission");
      const savedId = saved.submissionId;
      setResult(withSubmittedAnswers(saved, answers));
      setVisibleHistory((current) => [{
        id: savedId, status: submissionStatusLabels[saved.status as SubmissionStatus],
        mode: "SINGLE_PROBLEM", score: saved.score, total: saved.total, createdAt: new Date().toISOString(),
      }, ...current.filter((item) => item.id !== savedId)].slice(0, 8));
      if (draftKey) {
        try { window.sessionStorage.removeItem(draftKey); } catch { /* Result has already been persisted. */ }
      }
      try { window.sessionStorage.removeItem(pendingKey); } catch { /* Retrying the same result remains safe. */ }
      if (timerKey) {
        try { window.sessionStorage.removeItem(timerKey); } catch { /* The submission already succeeded. */ }
      }
      setPendingPayload(null);
    } catch (caught) {
      const isTimeout = caught instanceof Error && caught.name === "AbortError";
      setError(
        isTimeout
          ? "Yêu cầu nộp bài quá thời gian chờ. Bài làm của bạn vẫn được giữ nguyên — hãy thử nộp lại."
          : "Không thể xác nhận kết quả hoặc lưu lượt nộp trong thẻ này. Hãy giữ thẻ và thử nộp lại.",
      );
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleOpenSubmission = async (submissionId: string) => {
    if (previewMode || !isAuthenticated || loadingSubmissionId) return;
    setLoadingSubmissionId(submissionId);
    setHistoryError(null);
    try {
      const response = await fetch(`/api/submissions/${encodeURIComponent(submissionId)}`, {
        method: "GET",
        headers: { Accept: "application/json", "X-Englishphile-Review": "gym" },
      });
      if (!response.ok) {
        if (response.status === 401) {
          setSessionExpired(true);
          setHistoryError("Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để xem kết quả.");
        } else {
          setHistoryError("Không thể mở kết quả bài làm này. Vui lòng thử lại.");
        }
        return;
      }
      const saved = parseSavedSubmissionResult(await response.json());
      setResult(saved);
    } catch {
      setHistoryError("Không thể mở kết quả bài làm này. Vui lòng thử lại.");
    } finally {
      setLoadingSubmissionId(null);
    }
  };

  const reviewHref = result?.submissionId
    ? "/problems/" + encodeURIComponent(problem.slug) + "?submission=" + encodeURIComponent(result.submissionId)
    : "/problems/" + encodeURIComponent(problem.slug);

  const reviewQuestions = result ? savedReviewQuestions(result) : [];
  const bank = backHref ?? (isLexico ? gymPathBySkill.USE_OF_ENGLISH : gymPathBySkill[problem.skillType as keyof typeof gymPathBySkill] ?? "/gym");
  const action = result
    ? reviewOnly || practiceClosed ? null : (
      <Link href={"/problems/" + encodeURIComponent(problem.slug) + (hasTimer ? "?retry=1" : "")}
        className="exam-submit btn btn-secondary" onClick={(event) => {
          requestPracticeFullscreen(event);
          if (!hasTimer) { setResult(null); setAnswers(null); }
        }}>Làm lại</Link>
    )
    : previewMode || reviewOnly ? null : !isAuthenticated || sessionExpired || timed.status === "auth" ? (
      <Link href={authUrl("/auth/sign-in", reviewHref)} className="exam-submit btn btn-primary" aria-label="Đăng nhập để nộp bài">
        <span className="exam-login-label">Đăng nhập để nộp bài</span>
        <span className="exam-login-compact" aria-hidden="true">Đăng nhập</span>
      </Link>
    ) : (
      <button ref={submitButton} type="button" disabled={isSubmitting || timed.busy || !questions.length || timedBlocked || expired}
        className="exam-submit btn btn-primary" onClick={() => {
          if (pending || error && answeredCount || answeredCount === questions.length) return handleSubmit();
          else setConfirm(true);
        }}>
        {isSubmitting || timed.busy ? "Đang nộp…" : pending || error && answeredCount ? "Thử nộp lại" : "Nộp bài"}
      </button>
    );

  function dismissConfirmation() {
    setConfirm(false);
    requestAnimationFrame(() => submitButton.current?.focus());
  }

  return (
    <ExamShell focusMode={!previewMode} title={displayTitle ?? problem.title} exitHref={bank} answered={answeredCount} total={questions.length}
      confirmExit={Boolean(answeredCount || pending) && !previewMode} result={result ?? undefined} action={action}
      headingRef={resultHeading}
      timer={!result ? <>
        {timerKey && problem.estimatedMinutes ? <GymTimer key={timerKey} storageKey={timerKey} minutes={problem.estimatedMinutes} onExpire={() => setGuestExpired(true)} />
          : timed.seconds != null && serverTimer ? <GymClock seconds={timed.seconds} /> : null}
        {gymWorkspace ? <PracticeFullscreenButton /> : null}
      </> : null}>
      {previewMode ? <p className="bg-warning-soft px-3 py-2 text-sm text-warning">Chế độ xem trước dành cho quản trị — không lưu kết quả.</p> : null}
      {!result && confirm && !expired && !timedBlocked ? (
        <MockDialog title="Rà soát trước khi nộp" onClose={dismissConfirmation}>
          <p className="mt-3 text-sm text-ink-soft">Bạn còn {questions.length - answeredCount} câu chưa trả lời.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={dismissConfirmation}>Quay lại làm bài</button>
            <button type="button" className="btn btn-primary" onClick={() => { dismissConfirmation(); void handleSubmit(); }}>Xác nhận nộp bài</button>
          </div>
        </MockDialog>
      ) : null}
      {result ? (problem.skillType === "LISTENING" ? (
        <ListeningPractice problem={problem} questions={questions} review={result} highlightScope={`gym-${problem.id}`} />
      ) : (
        <QuestionWorkspace notice={<h2 className="sr-only">Kết quả và Lời giải</h2>} questions={reviewQuestions} answers={{}} passages={collectPassages(reviewQuestions)}
          highlightScope={`gym-${problem.id}`} review={result} />
      )) : reviewOnly ? null : (
        <>
          {serverTimer && !expired && !timedBlocked && timed.status === "offline" ? (
            <p role="status" className="border-l-2 border-warning bg-warning-soft px-3 py-2 text-sm text-warning">Chưa lưu được. Hệ thống sẽ thử lại khi có kết nối.</p>
          ) : null}
          {serverTimer && timedBlocked && timed.status === "idle" && timed.state?.kind !== "changed" ? (
            <p role="status" className="text-sm text-ink-soft">Đang khôi phục lượt làm…</p>
          ) : null}
          {serverTimer && timed.state?.kind === "changed" && !restartTimedPractice ? (
            <Link href={"/problems/" + encodeURIComponent(problem.slug) + "?retry=1"} onClick={requestPracticeFullscreen} className="btn btn-primary justify-self-start">Tải lại bài</Link>
          ) : null}
          {serverTimer && expired && timed.state?.kind !== "submitted" && timed.status !== "auth" && timed.status !== "error" ? (
            <p role="status" className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
              {timed.status === "offline" ? "Hết giờ. Đang chờ kết nối để kiểm tra trạng thái nộp. Các câu chưa đến máy chủ trước hạn có thể không được tính." : "Hết giờ, đang nộp bài…"}
            </p>
          ) : null}
          {serverTimer && timed.status === "offline" && !expired && timedBlocked ? (
            <p role="status" className="text-sm text-warning">Chưa kết nối được để tải lượt làm. Hệ thống sẽ tự thử lại.</p>
          ) : null}
          {serverTimer && timed.status === "auth" ? <p role="alert" className="text-sm text-warning">Hãy đăng nhập lại bằng tài khoản đã dùng để mở lượt làm.</p> : null}
          {serverTimer && timed.status === "error" ? <p role="alert" className="text-sm text-warning">Chưa thể xác nhận lượt làm. Hãy tải lại trang để kiểm tra.</p> : null}
          {guestExpired ? <p role="status" className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">Hết giờ. Bạn có thể xem bản nháp trong thẻ này. Bài làm thử không được ghi vào lịch sử tài khoản.</p> : null}
          {gymWorkspace && error ? <p role="alert" className="rounded-lg border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
          {gymWorkspace && draftUnavailable ? <p role="alert" className="text-sm text-warning">Không thể giữ câu trả lời trong thẻ này. Hãy sao chép câu trả lời trước khi rời trang.</p> : null}
          {gymWorkspace && draftKey && !draftUnavailable && !isAuthenticated ? <p className="sr-only">Câu trả lời được giữ tạm trong thẻ này.</p> : null}
          <div ref={questionsRegion} className="exam-fill flex min-w-0 flex-col" onFocusCapture={rememberQuestion} onClickCapture={rememberQuestion}>
            <QuestionRenderer questions={questions} questionType={problem.questionType} problem={problem} answers={answers} onChange={handleChange} disabled={isSubmitting || pending || timed.busy || expired || timedBlocked} />
          </div>
        </>
      )}

      {visibleHistory.length && (result || pending) ? (
        <details className="relative z-10 shrink-0 border-t border-line bg-panel px-4 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-accent">Lịch sử nộp bài</summary>
          {historyError ? <p role="alert" className="mt-3 text-sm text-danger">{historyError}</p> : null}
          {sessionExpired ? <Link className="mt-3 inline-block text-sm text-accent underline" href={authUrl("/auth/sign-in", reviewHref)}>Đăng nhập lại để xem kết quả</Link> : null}
          <ul className="absolute inset-x-0 bottom-full max-h-52 divide-y divide-line overflow-y-auto border-y border-line bg-panel px-4">
            {visibleHistory.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <span className="font-semibold">{submissionHistorySummary(item.status, item.mode ?? "SINGLE_PROBLEM", item.score, item.total)}</span>{" "}
                  <time dateTime={item.createdAt} className="text-ink-soft">· {new Date(item.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</time>
                </div>
                <button type="button" onClick={() => handleOpenSubmission(item.id)} disabled={loadingSubmissionId !== null || sessionExpired} className="min-h-11 px-2 text-sm font-semibold text-accent underline disabled:opacity-60">
                  {loadingSubmissionId === item.id ? "Đang mở…" : "Xem kết quả"}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </ExamShell>
  );
}
