"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { MessageSquare } from "lucide-react";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { collectPassages, isAnswered } from "@/components/exam/exam-questions";
import { orderedQuestions, practiceQuestionItems, QuestionRenderer } from "@/components/questions/QuestionRenderer";
import { withSubmittedAnswers } from "@/components/exam/review-model";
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
  questionUpdatedAt?: Record<string, string>;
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

export function ProblemClient({ problem, history, isAuthenticated, learnerId, previewMode = false, questionSetVersion, initialResult, questionUpdatedAt }: ProblemClientProps) {
  const [editedAnswers, setAnswers] = useState<AnswerMap | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>(initialResult ? "Lời giải" : "Đề bài");
  const [result, setResult] = useState<SubmissionResultPayload | null>(initialResult ?? null);
  const [visibleHistory, setVisibleHistory] = useState(history);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [pendingInMemory, setPendingInMemory] = useState(false);
  const [loadingSubmissionId, setLoadingSubmissionId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const draftKey = !previewMode && questionSetVersion ? `englishphile:practice-draft:${problem.id}:${questionSetVersion}` : null;
  const pendingKey = draftKey && isAuthenticated ? `${draftKey}:pending:${learnerId ?? "learner"}` : null;

  const storedDraft = useSyncExternalStore(noDraftSubscription, () => {
    try { return draftKey ? window.sessionStorage.getItem(draftKey) : null; } catch { return null; }
  }, () => null);
  const storedPending = useSyncExternalStore(noDraftSubscription, () => {
    try { return pendingKey ? window.sessionStorage.getItem(pendingKey) : null; } catch { return null; }
  }, () => null);
  const pending = pendingInMemory || Boolean(storedPending);
  const answers = editedAnswers ?? parseDraft(storedDraft, problem.questions.map((question) => question.id));

  const questions = useMemo(() => practiceQuestionItems(orderedQuestions(problem.questions)), [problem.questions]);
  const reviewedAt = result?.submittedAt;
  const workspaceQuestions = useMemo(() => {
    if (!reviewedAt || !questionUpdatedAt) return questions;
    const savedAt = Date.parse(reviewedAt);
    return questions.filter((question) => Date.parse(questionUpdatedAt[question.id]) <= savedAt);
  }, [questions, reviewedAt, questionUpdatedAt]);
  const passages = useMemo(() => {
    const items = collectPassages(workspaceQuestions);
    if (items.length === 1) items[0].questionIds = workspaceQuestions.map((question) => question.id);
    return items;
  }, [workspaceQuestions]);
  const answeredCount = questions.filter((question) => isAnswered(answers[question.id])).length;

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
    try {
      if (!pendingKey) throw new Error("Pending submission storage unavailable");
      let payload = window.sessionStorage.getItem(pendingKey);
      if (!payload) {
        payload = JSON.stringify({ problemId: problem.id, questionSetVersion, answers, attemptId: crypto.randomUUID() });
        window.sessionStorage.setItem(pendingKey, payload);
      }
      setPendingInMemory(true);
      const response = await requestProblemSubmission(previewMode, () => fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      }));
      if (!response) return;
      if (!response.ok) {
        if (response.status === 401) setSessionExpired(true);
        setError(response.status === 401 ? "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục." : response.status === 409
          ? "Nội dung bài đã thay đổi. Hãy sao chép câu trả lời trước khi tải lại trang."
          : "Không thể xác nhận kết quả. Hãy tải lại trang và kiểm tra lịch sử trước khi nộp lại.");
        return;
      }
      const saved = parseSubmissionResult(await response.json(), problem.questions.map((question) => question.id));
      if (!saved.submissionId) throw new Error("Missing saved submission");
      const savedId = saved.submissionId;
      setResult(withSubmittedAnswers(saved, JSON.parse(payload).answers));
      setAnswers({});
      setVisibleHistory((current) => [{
        id: savedId, status: submissionStatusLabels[saved.status as SubmissionStatus],
        mode: "SINGLE_PROBLEM", score: saved.score, total: saved.total, createdAt: new Date().toISOString(),
      }, ...current.filter((item) => item.id !== savedId)].slice(0, 8));
      if (draftKey) {
        try { window.sessionStorage.removeItem(draftKey); } catch { /* Result has already been persisted. */ }
      }
      try { window.sessionStorage.removeItem(pendingKey); } catch { /* Retrying the same result remains safe. */ }
      setPendingInMemory(false);
      setActiveTab("Lời giải");
    } catch {
      setError("Không thể xác nhận kết quả hoặc lưu lượt nộp trong thẻ này. Hãy giữ thẻ và thử nộp lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenSubmission = async (submissionId: string) => {
    if (previewMode || !isAuthenticated || loadingSubmissionId || isSubmitting) return;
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

  const retry = () => {
    if (!pending) {
      if (answeredCount > 0 && !window.confirm("Làm lại từ đầu và bỏ câu trả lời trong bản nháp?")) return;
      try {
        if (draftKey) window.sessionStorage.removeItem(draftKey);
        setDraftUnavailable(false);
      } catch {
        setDraftUnavailable(true);
      }
      setAnswers({});
      setError(null);
    }
    const url = new URL(window.location.href);
    if (url.searchParams.has("submission")) {
      url.searchParams.delete("submission");
      window.history.replaceState(null, "", url);
    }
    setResult(null);
    setActiveTab("Đề bài");
  };

  const submitAction = previewMode ? null : result ? (
    <button type="button" onClick={retry} className="exam-submit btn btn-secondary">{pending ? "Về bài làm" : "Làm lại"}</button>
  ) : isAuthenticated && !sessionExpired ? (
    <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="exam-submit btn btn-primary">
      {isSubmitting ? "Đang nộp…" : "Nộp bài"}
    </button>
  ) : (
    <Link href={authUrl("/auth/sign-in", `/problems/${encodeURIComponent(problem.slug)}`)} className="exam-submit btn btn-primary" aria-label="Đăng nhập để nộp bài">
      Đăng nhập
    </Link>
  );

  return (
    <ExamShell title={problem.title} exitHref="/problems" answered={answeredCount} total={questions.length}
      confirmExit={answeredCount > 0 && !result} result={result ?? undefined} action={submitAction}>
      <nav aria-label="Nội dung bài luyện" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-1 sm:px-4">
        {tabs.filter((tab) => !result || tab !== "Đề bài").map((tab) => (
          <button key={tab} type="button" aria-current={activeTab === tab ? "page" : undefined} onClick={() => setActiveTab(tab)}
            className={cn(
              "min-h-8 shrink-0 rounded-md px-2.5 text-xs font-semibold hover:bg-panel-muted focus-visible:outline-offset-[-2px]",
              activeTab === tab ? "bg-accent-soft text-accent-strong" : "text-ink-soft",
            )}>{tab}</button>
        ))}
      </nav>
      {previewMode ? <p className="bg-warning-soft px-3 py-2 text-sm text-warning">Chế độ xem trước dành cho quản trị — không lưu kết quả.</p> : null}
      {error ? <p role="alert" className="bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null}
      {pending ? <p className="px-3 py-2 text-sm text-ink-soft">Lượt nộp đang chờ xác nhận. Hãy thử nộp lại để nhận kết quả đã lưu.</p> : null}
      {draftUnavailable ? (
        <p role="alert" className="bg-warning-soft px-3 py-2 text-xs font-medium text-warning">
          Không thể giữ câu trả lời trong thẻ này. Hãy sao chép câu trả lời trước khi rời trang.
        </p>
      ) : draftKey && activeTab === "Đề bài" && !result ? (
        <p className="sr-only" aria-live="polite">
          {answeredCount > 0 ? "Đã giữ nháp trong thẻ này cho đến khi nộp bài." : "Câu trả lời được giữ tạm trong thẻ này cho đến khi nộp bài."}
        </p>
      ) : null}

      {activeTab === "Đề bài" || (result && activeTab === "Lời giải") ? (
        <QuestionWorkspace questions={workspaceQuestions} answers={answers} passages={passages} review={result} notice={
          problem.statement || problem.instructions ? (
            <div className="space-y-1 rounded-lg border border-line bg-panel px-3 py-2 text-sm leading-6 text-ink-soft">
              {problem.statement ? <p className="whitespace-pre-line">{problem.statement}</p> : null}
              {problem.instructions && problem.instructions !== problem.statement ? <p className="whitespace-pre-line">{problem.instructions}</p> : null}
            </div>
          ) : null
        }>
          <QuestionRenderer questions={questions} questionType={problem.questionType} answers={answers} onChange={handleChange} disabled={isSubmitting || pending} />
          {questions.length === 0 ? <p className="rounded-lg bg-panel px-3 py-4 text-sm text-ink-soft">Bài này chưa có câu hỏi.</p> : null}
        </QuestionWorkspace>
      ) : (
        <div className="exam-fill exam-scroll mx-auto w-full max-w-3xl px-3 py-4">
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
            <div className="rounded-2xl bg-panel-muted p-5 text-sm leading-7 text-ink-soft">
              Hãy nộp bài để mở kết quả và lời giải cho từng câu, hoặc chọn một lượt nộp trong mục Lịch sử nộp bài.
            </div>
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
      )}
    </ExamShell>
  );
}
