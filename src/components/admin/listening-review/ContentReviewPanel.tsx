"use client";

import { useId, useState } from "react";

import type { ReviewSubmissionActionResult } from "@/app/admin/listening-review/actions";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import { SubmittedEvidenceList, type ReviewDraft } from "@/components/admin/listening-review/EvidencePanel";
import { CONTENT_CHECKLIST_KEYS } from "@/lib/listening-review/checklists";
import type { CanonicalReviewQuestionDto } from "@/lib/listening-review/snapshot";
import type { CurrentReviewRevisionDto } from "@/lib/listening-review/view";
import type { ListeningPresentationDTO } from "@/lib/questions/listening-contract";
import type { ReviewResult } from "@/lib/listening-review/types";

type ReviewSubmissionAction = (formData: FormData) => Promise<ReviewSubmissionActionResult>;

type ContentReviewPanelProps = {
  sessionId: string;
  question: CanonicalReviewQuestionDto;
  draft: ReviewDraft;
  expectedVersion: number;
  revisions: readonly CurrentReviewRevisionDto[];
  mutable: boolean;
  updateDraft: (updater: (current: ReviewDraft) => ReviewDraft) => void;
  submitAction: ReviewSubmissionAction;
};

const RESULT_LABELS: Readonly<Record<ReviewResult, string>> = {
  PASS: "Đạt",
  NEEDS_CHANGES: "Cần chỉnh sửa",
  BLOCKED: "Bị chặn",
};

const CHECKLIST_LABELS = {
  LINGUISTICALLY_CORRECT: "Ngôn ngữ chính xác và tự nhiên",
  ANSWER_UNIQUELY_DEFENSIBLE: "Đáp án duy nhất có thể bảo vệ được",
  DISTRACTORS_OR_VARIANTS_BOUNDED: "Phương án nhiễu hoặc biến thể có giới hạn rõ",
  EXPLANATION_SUPPORTED_BY_AUDIO: "Giải thích được âm thanh hỗ trợ",
  DIFFICULTY_AND_NATURALNESS_REVIEWED: "Độ khó và độ tự nhiên đã được xem xét",
} as const;

function reviewPresentation(question: CanonicalReviewQuestionDto): ListeningPresentationDTO {
  return {
    state: "READY",
    src: question.assetRef,
    mimeType: "audio/mpeg",
    durationMs: 5_000,
    partLabel: `Âm thanh chuẩn · ${question.questionId}`,
    attributionText: "Tệp âm thanh chuẩn của gói duyệt Listening.",
    transcriptPolicy: "AFTER_SUBMISSION",
    transcript: null,
  };
}

function completeChecklist(draft: ReviewDraft): boolean {
  return CONTENT_CHECKLIST_KEYS.every((key) => draft.checklist[key] === true);
}

function canSubmit(draft: ReviewDraft): boolean {
  if (!draft.result) return false;
  if (draft.result === "PASS") return completeChecklist(draft) && draft.verifiedUploadIds.length > 0;
  return draft.note.trim().length > 0 && draft.note.length <= 2_000;
}

function formatSubmittedAt(value: string): string {
  return `${new Date(value).toLocaleString("vi-VN", { timeZone: "UTC" })} UTC`;
}

export function ContentReviewPanel({
  sessionId,
  question,
  draft,
  expectedVersion,
  revisions,
  mutable,
  updateDraft,
  submitAction,
}: ContentReviewPanelProps) {
  const instanceId = useId();
  const resultDescriptionId = `${instanceId}-content-result-help`;
  const noteId = `${instanceId}-content-note`;
  const noteDescriptionId = `${instanceId}-content-note-help`;
  const [sampleAnswer, setSampleAnswer] = useState("");
  const [submissionFailure, setSubmissionFailure] = useState<Awaited<ReturnType<ReviewSubmissionAction>> | null>(null);
  const history = revisions.filter((revision) => revision.targetKind === "QUESTION" && revision.targetKey === question.questionId);
  const stale = history.at(-1)?.stale === true;
  const payload = JSON.stringify({
    sessionId,
    questionId: question.questionId,
    result: draft.result,
    checklist: draft.checklist,
    note: draft.note.trim() || null,
    verifiedUploadIds: draft.verifiedUploadIds,
    expectedVersion,
    idempotencyKey: draft.reviewIdempotencyKey,
  });

  const setResult = (result: ReviewResult) => {
    updateDraft((current) => ({ ...current, result, dirty: true }));
  };

  const setChecklist = (key: string, checked: boolean) => {
    updateDraft((current) => ({
      ...current,
      checklist: { ...current.checklist, [key]: checked },
      dirty: true,
    }));
  };

  const handleSubmit = async (formData: FormData): Promise<void> => {
    const result = await submitAction(formData);
    setSubmissionFailure(result);
  };

  return (
    <article aria-labelledby={`${instanceId}-question-heading`} className="surface rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Bằng chứng nội dung</p>
          <h2 id={`${instanceId}-question-heading`} className="mt-2 break-all text-xl font-semibold">{question.questionId}</h2>
          <p className="mt-1 font-mono text-xs text-ink-soft">SHA-256 {question.questionHash.slice(0, 10)}…</p>
        </div>
        <span role="status" className="rounded-md bg-panel-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">
          {question.type === "LISTENING_MCQ" ? "Trắc nghiệm nghe" : "Trả lời ngắn nghe"}
        </span>
      </div>

      {stale ? (
        <p role="alert" className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          Bản duyệt cũ không còn khớp với mã băm hiện tại. Cần nộp một bản duyệt mới.
        </p>
      ) : null}

      <section className="mt-5 grid gap-4" aria-labelledby={`${instanceId}-canonical-heading`}>
        <h3 id={`${instanceId}-canonical-heading`} className="text-sm font-semibold">Nội dung chuẩn chỉ đọc</h3>
        <p className="whitespace-pre-wrap text-sm leading-7">{question.prompt}</p>
        <ListeningMediaPlayer presentation={reviewPresentation(question)}>
          {mutable && question.type === "LISTENING_MCQ" ? (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Điều khiển trả lời thử trong trình phát</legend>
              {question.options.map((option) => (
                <label key={option.id} className="flex items-start gap-2 rounded-lg bg-panel-muted px-3 py-2 text-sm">
                  <input
                    data-playback-answer
                    type="radio"
                    name={`${instanceId}-sample-answer`}
                    value={option.id}
                    checked={sampleAnswer === option.id}
                    onChange={() => setSampleAnswer(option.id)}
                  />
                  <span><strong>{option.id}.</strong> {option.text}</span>
                </label>
              ))}
            </fieldset>
          ) : mutable ? (
            <label htmlFor={`${instanceId}-sample-answer`} className="grid gap-2 text-sm font-medium">
              Điều khiển trả lời thử trong trình phát
              <input
                id={`${instanceId}-sample-answer`}
                data-playback-answer
                value={sampleAnswer}
                maxLength={120}
                onChange={(event) => setSampleAnswer(event.target.value)}
                className="field min-h-11 w-full"
              />
            </label>
          ) : null}
        </ListeningMediaPlayer>
        <details className="rounded-xl bg-panel-muted p-4">
          <summary className="cursor-pointer text-sm font-semibold">Bản chép lời dành cho người duyệt</summary>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-7">{question.transcript}</p>
        </details>
        <div className="grid gap-3 rounded-xl bg-panel-muted p-4 text-sm leading-6">
          <p><strong>Đáp án chuẩn:</strong>{" "}{question.answer.kind === "MCQ" ? question.answer.correctOptionId : question.answer.acceptedAnswers.join(" / ")}</p>
          <p><strong>Giải thích:</strong>{" "}{question.explanation}</p>
        </div>
      </section>

      {submissionFailure ? (
        <p data-submission-failure={submissionFailure.code} role="alert" className="mt-5 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {submissionFailure.message}
        </p>
      ) : null}

      {mutable ? <form data-review-form="QUESTION" action={handleSubmit} className="mt-6 grid gap-5 border-t border-line pt-5">
        <input type="hidden" name="payload" value={payload} />
        <fieldset aria-describedby={resultDescriptionId} className="grid gap-3">
          <legend className="text-sm font-semibold">Kết quả duyệt câu hỏi</legend>
          <p id={resultDescriptionId} className="text-xs leading-5 text-ink-soft">Chọn một quyết định cho đúng mã băm đang hiển thị.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(RESULT_LABELS) as ReviewResult[]).map((result) => (
              <label key={result} className="flex min-h-11 items-center gap-2 rounded-lg bg-panel-muted px-3 text-sm font-medium">
                <input
                  type="radio"
                  name={`${instanceId}-content-result`}
                  data-result-value={result}
                  checked={draft.result === result}
                  onChange={() => setResult(result)}
                />
                {RESULT_LABELS[result]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-3">
          <legend className="text-sm font-semibold">Danh sách kiểm tra nội dung</legend>
          {CONTENT_CHECKLIST_KEYS.map((key) => (
            <label key={key} className="flex items-start gap-3 text-sm leading-6">
              <input
                type="checkbox"
                data-checklist-key={key}
                checked={draft.checklist[key] === true}
                onChange={(event) => setChecklist(key, event.target.checked)}
                className="mt-1 size-4 accent-[var(--accent)]"
              />
              <span>{CHECKLIST_LABELS[key]}</span>
            </label>
          ))}
        </fieldset>

        <label htmlFor={noteId} className="grid gap-2 text-sm font-medium">
          Ghi chú quyết định
          <textarea
            id={noteId}
            data-review-note={question.questionId}
            value={draft.note}
            maxLength={2_000}
            rows={4}
            aria-describedby={noteDescriptionId}
            onChange={(event) => updateDraft((current) => ({ ...current, note: event.target.value, dirty: true }))}
            className="field min-h-28 w-full resize-y"
          />
          <span id={noteDescriptionId} className="text-xs font-normal text-ink-soft">
            Bắt buộc khi chọn Cần chỉnh sửa hoặc Bị chặn; tối đa 2.000 ký tự.
          </span>
        </label>

        <button
          type="submit"
          data-submit-review
          disabled={!canSubmit(draft)}
          className="min-h-11 rounded-lg bg-foreground px-4 text-sm font-semibold text-background disabled:cursor-not-allowed disabled:opacity-45"
        >
          Nộp quyết định nội dung
        </button>
      </form> : null}

      <section className="mt-6 border-t border-line pt-5" aria-labelledby={`${instanceId}-history-heading`}>
        <h3 id={`${instanceId}-history-heading`} className="text-sm font-semibold">Lịch sử đã nộp · chỉ đọc</h3>
        <p className="mt-1 text-xs text-ink-soft">Danh sách kiểm tra đã nộp và bằng chứng liên kết được khóa trong bản ghi bất biến.</p>
        <div className="mt-3 grid gap-2">
          {history.length > 0 ? history.map((revision) => (
            <div key={revision.id} data-submitted-revision className="rounded-lg bg-panel-muted p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{RESULT_LABELS[revision.result]}</span>
                <span className="text-xs text-ink-soft">{formatSubmittedAt(revision.submittedAt)}</span>
              </div>
              {revision.stale ? <span className="mt-1 block text-warning">Bản duyệt cũ</span> : null}
              <dl className="mt-3 grid gap-2 border-t border-line pt-3 text-xs">
                {CONTENT_CHECKLIST_KEYS.map((key) => (
                  <div key={key} className="flex items-start justify-between gap-3">
                    <dt className="leading-5 text-ink-soft">{CHECKLIST_LABELS[key]}</dt>
                    <dd className="shrink-0 font-semibold">{revision.checklist[key] === true ? "Đã xác nhận" : "Chưa xác nhận"}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-xs font-semibold">Ghi chú đã nộp</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-ink-soft">{revision.note ?? "Không có ghi chú."}</p>
              </div>
              <SubmittedEvidenceList evidence={revision.evidence} />
            </div>
          )) : <p className="text-sm text-ink-soft">Câu hỏi này chưa có quyết định đã nộp.</p>}
        </div>
      </section>
    </article>
  );
}
