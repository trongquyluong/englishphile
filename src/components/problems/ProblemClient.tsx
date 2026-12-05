"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { MessageSquare, Send, Sparkles } from "lucide-react";
import { QuestionRenderer } from "@/components/questions/QuestionRenderer";
import { SubmissionResult } from "@/components/submissions/SubmissionResult";
import type { AnswerMap, ClientProblem, SubmissionResultPayload } from "@/lib/problem-types";
import type { SubmissionStatus } from "@prisma/client";
import { cn } from "@/lib/utils";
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
  history: HistoryItem[];
  isAuthenticated: boolean;
  learnerId?: string;
  previewMode?: boolean;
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

const tabs = ["Đề bài", "Gợi ý", "Lời giải", "Thảo luận", "Lịch sử nộp bài"] as const;
type Tab = (typeof tabs)[number];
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

export function ProblemClient({ problem, history, isAuthenticated, learnerId, previewMode = false, questionSetVersion, initialResult }: ProblemClientProps) {
  const [editedAnswers, setAnswers] = useState<AnswerMap | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>(initialResult ? "Lời giải" : "Đề bài");
  const [result, setResult] = useState<SubmissionResultPayload | null>(initialResult ?? null);
  const [visibleHistory, setVisibleHistory] = useState(history);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<string | null>(null);
  const [loadingSubmissionId, setLoadingSubmissionId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const draftKey = !previewMode && questionSetVersion ? `englishphile:practice-draft:${problem.id}:${questionSetVersion}` : null;
  const pendingKey = draftKey && isAuthenticated ? `${draftKey}:pending:${learnerId ?? "learner"}` : null;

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
  const pending = Boolean(pendingPayload || storedPending);
  const questionIds = useMemo(() => problem.questions.map((question) => question.id), [problem.questions]);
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
  const answers = editedAnswers ?? (storedDraft ? parseDraft(storedDraft, questionIds) : fallbackPendingAnswers);

  const answeredCount = useMemo(
    () =>
      problem.questions.filter((question) => {
        const answer = answers[question.id];
        if (answer && typeof answer === "object") {
          return Object.values(answer).some((value) => String(value ?? "").trim().length > 0);
        }
        return String(answer ?? "").trim().length > 0;
      }).length,
    [answers, problem.questions],
  );

  const handleChange = (questionId: string, value: unknown) => {
    if (pending) return;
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
    if (isSubmitting) return;
    if (preventsProblemSubmission(previewMode)) {
      setError("Chế độ xem trước dành cho quản trị — không lưu kết quả.");
      return;
    }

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
        headers: { "Content-Type": "application/json" },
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
      setResult(saved);
      setVisibleHistory((current) => [{
        id: savedId, status: submissionStatusLabels[saved.status as SubmissionStatus],
        mode: "SINGLE_PROBLEM", score: saved.score, total: saved.total, createdAt: new Date().toISOString(),
      }, ...current.filter((item) => item.id !== savedId)].slice(0, 8));
      if (draftKey) {
        try { window.sessionStorage.removeItem(draftKey); } catch { /* Result has already been persisted. */ }
      }
      try { window.sessionStorage.removeItem(pendingKey); } catch { /* Retrying the same result remains safe. */ }
      setPendingPayload(null);
      setActiveTab("Lời giải");
    } catch (caught) {
      const isTimeout = caught instanceof Error && caught.name === "AbortError";
      setError(
        isTimeout
          ? "Yêu cầu nộp bài quá thời gian chờ. Bài làm của bạn vẫn được giữ nguyên — hãy thử nộp lại."
          : "Không thể xác nhận kết quả hoặc lưu lượt nộp trong thẻ này. Hãy giữ thẻ và thử nộp lại.",
      );
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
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
        headers: { Accept: "application/json" },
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
      setActiveTab("Lời giải");
    } catch {
      setHistoryError("Không thể mở kết quả bài làm này. Vui lòng thử lại.");
    } finally {
      setLoadingSubmissionId(null);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      {previewMode ? (
        <div className="rounded-2xl bg-warning-soft px-4 py-3 text-sm font-semibold text-warning lg:col-span-2">
          Chế độ xem trước dành cho quản trị — không lưu kết quả.
        </div>
      ) : null}
      <section className="surface rounded-3xl">
        <div className="flex gap-1 overflow-x-auto border-b border-line p-2">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={cn(
                "min-h-11 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-[background-color,color] duration-150",
                activeTab === tab ? "bg-accent text-on-accent" : "text-ink-soft hover:bg-panel-muted hover:text-foreground",
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="p-5 sm:p-6">
          {activeTab === "Đề bài" ? (
            <div className="grid gap-5">
              {problem.instructions ? (
                <div className="rounded-2xl bg-accent-soft/70 px-4 py-3 text-sm leading-6 text-accent-strong">
                  {problem.instructions}
                </div>
              ) : null}
              <QuestionRenderer problem={problem} answers={answers} onChange={handleChange} disabled={isSubmitting || pending} />
            </div>
          ) : null}

          {activeTab === "Gợi ý" ? (
            <div className="rounded-2xl bg-panel-muted p-5 text-sm leading-7 text-ink-soft">
              <p className="font-semibold text-foreground">Gợi ý luyện tập</p>
              <p className="mt-2">
                Xác định dạng bài trước khi chọn đáp án. Với câu có nhiều chỗ trống, đọc toàn đoạn để nắm mạch ý rồi
                mới xử lý từng câu.
              </p>
              {problem.instructions ? <p className="mt-2">{problem.instructions}</p> : null}
            </div>
          ) : null}

          {activeTab === "Lời giải" ? (
            result ? (
              <SubmissionResult result={result} />
            ) : (
              <div className="rounded-2xl bg-panel-muted p-5 text-sm leading-7 text-ink-soft">
                Hãy nộp bài để mở kết quả và lời giải cho từng câu, hoặc chọn một lượt nộp trong mục Lịch sử nộp bài.
              </div>
            )
          ) : null}

          {activeTab === "Thảo luận" ? (
            <div className="rounded-2xl bg-panel-muted p-5 text-sm leading-7 text-ink-soft">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <MessageSquare className="size-4" aria-hidden="true" />
                Thảo luận
              </div>
              <p className="mt-2">Khu vực thảo luận theo bài sẽ được bổ sung ở phase sau.</p>
            </div>
          ) : null}

          {activeTab === "Lịch sử nộp bài" ? (
            <div className="grid gap-2">
              {historyError ? (
                <p role="alert" className="rounded-2xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
                  {historyError}
                </p>
              ) : null}
              {visibleHistory.length > 0 ? (
                visibleHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-panel px-3 py-2 text-sm shadow-[inset_0_0_0_1px_var(--line)]"
                  >
                    <div>
                      <span className="font-semibold">{submissionHistorySummary(item.status, item.mode ?? "SINGLE_PROBLEM", item.score, item.total)}</span>
                      <span className="text-ink-soft">
                        {" "}
                        · {new Date(item.createdAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    {isAuthenticated && !previewMode && !sessionExpired ? (
                      <button
                        type="button"
                        onClick={() => handleOpenSubmission(item.id)}
                        disabled={loadingSubmissionId !== null}
                        className="inline-flex min-h-9 items-center rounded-full bg-panel-muted px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent-soft hover:text-accent-strong disabled:opacity-60"
                      >
                        {loadingSubmissionId === item.id ? "Đang mở..." : "Xem kết quả"}
                      </button>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="rounded-2xl bg-panel-muted p-5 text-sm text-ink-soft">Chưa có submission cho bài này.</p>
              )}
            </div>
          ) : null}
        </div>
      </section>

      <aside className="surface h-fit rounded-2xl p-6 lg:sticky lg:top-24">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-semibold">Tiến độ & nộp bài</h2>
          </div>
          <span className="tabular text-sm font-semibold text-foreground">
            {answeredCount}/{problem.questions.length}
          </span>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-panel-muted"
          role="progressbar"
          aria-label="Tiến độ trả lời"
          aria-valuemin={0}
          aria-valuemax={problem.questions.length}
          aria-valuenow={answeredCount}
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-150"
            style={{
              width: `${problem.questions.length > 0 ? Math.round((answeredCount / problem.questions.length) * 100) : 0}%`,
            }}
          />
        </div>
        <p className="mt-2.5 text-sm leading-6 text-ink-soft">
          Đã trả lời <span className="tabular font-semibold text-foreground">{answeredCount}</span>/
          <span className="tabular">{problem.questions.length}</span> câu.
        </p>

        {error ? <p role="alert" className="mt-4 rounded-xl border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null}
        {pending ? <p className="mt-3 text-sm text-ink-soft">Lượt nộp đang chờ xác nhận. Hãy thử nộp lại để nhận kết quả đã lưu.</p> : null}

        {isAuthenticated && !sessionExpired ? (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="btn btn-primary mt-5 w-full rounded-lg"
          >
            <Send className="size-4" aria-hidden="true" />
            {previewMode ? "Không lưu kết quả ở chế độ xem trước" : isSubmitting ? "Đang nộp..." : pending ? "Thử nộp lại" : "Nộp bài"}
          </button>
        ) : (
          <Link href={authUrl("/auth/sign-in", `/problems/${encodeURIComponent(problem.slug)}`)} className="btn btn-primary mt-5 w-full rounded-lg">
            Đăng nhập để nộp bài
          </Link>
        )}

        {draftUnavailable ? (
          <p role="alert" className="mt-3 text-xs font-medium text-warning">
            Không thể giữ câu trả lời trong thẻ này. Hãy sao chép câu trả lời trước khi rời trang.
          </p>
        ) : draftKey ? (
          <p className="mt-3 text-xs text-ink-soft" aria-live="polite">
            {answeredCount > 0 ? "Đã giữ nháp trong thẻ này cho đến khi nộp bài." : "Câu trả lời được giữ tạm trong thẻ này cho đến khi nộp bài."}
          </p>
        ) : null}

        <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-ink-soft">
          MCQ, cloze, word formation, reading và trios được chấm tự động. Bài viết và câu biến đổi chưa khớp đáp án được lưu để xem lại.
        </p>
      </aside>
    </div>
  );
}
