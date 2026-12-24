"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  countWords, DEFAULT_TARGET_WORD_COUNT, WRITING_GRADER_MAX_ESSAY_CHARS, WRITING_GRADER_MAX_WORDS,
} from "@/lib/writing-grader-shared";
import { clearWritingDraft, getSafeSessionStorage, loadWritingDraft, saveWritingDraft } from "@/lib/writing-draft";
import { isWritingSubmissionId, mockWritingReviewHref } from "@/lib/writing/revision";
import type { WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";
import { PreviousWritingFeedback } from "./WritingRevision";

export function MockWritingRevisionForm({ source, revisedFromId, originalText, issues, upgrades, draftKey, minimum, enabled }: {
  source: { slug: string; attemptId: string; questionId: string };
  revisedFromId?: string;
  originalText: string;
  issues: string[];
  upgrades: WritingUpgrades;
  draftKey: string;
  minimum: number;
  enabled: boolean;
}) {
  const [essayText, setEssayText] = useState(originalText);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [draftFailed, setDraftFailed] = useState(false);
  const sending = useRef(false);
  const router = useRouter();
  const wordCount = countWords(essayText);

  useEffect(() => {
    const draft = loadWritingDraft(getSafeSessionStorage(window), draftKey);
    if (draft) queueMicrotask(() => setEssayText(draft.essayText));
  }, [draftKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !enabled) return;
    if (wordCount < minimum || wordCount > WRITING_GRADER_MAX_WORDS) {
      setError(`Hãy viết từ ${minimum} đến ${WRITING_GRADER_MAX_WORDS} từ trước khi nộp.`);
      return;
    }
    sending.current = true;
    setPending(true);
    setError("");
    let saved = false;
    try {
      const response = await fetch("/api/writing/grade", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mockRevision: source, revisedFromId, targetWordCount: DEFAULT_TARGET_WORD_COUNT, essayText }),
      });
      const data = await response.json().catch(() => null) as { submissionId?: string; error?: string } | null;
      if (!response.ok || !isWritingSubmissionId(data?.submissionId)) {
        setError(data?.error ?? "Chưa chấm được bản viết lại. Hãy thử lại.");
        return;
      }
      clearWritingDraft(getSafeSessionStorage(window), draftKey);
      const resultUrl = mockWritingReviewHref(source.slug, source.attemptId, { revise: source.questionId, writingSubmission: data.submissionId });
      router.replace(resultUrl);
      saved = true;
    } catch {
      setError("Chưa gửi được bài. Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      if (!saved) {
        sending.current = false;
        setPending(false);
      }
    }
  }

  return <form className="grid min-w-0 gap-4" onSubmit={submit}>
    <PreviousWritingFeedback issues={issues} upgrades={upgrades} />
    <label htmlFor="mock-revision-essay" className="font-semibold">Bản viết lại của bạn</label>
    <textarea id="mock-revision-essay" className="field w-full min-w-0 rounded-xl p-3 text-base"
      aria-describedby="mock-revision-word-count" aria-invalid={Boolean(error) || undefined}
      lang="en" rows={12} value={essayText} disabled={!enabled || pending} maxLength={WRITING_GRADER_MAX_ESSAY_CHARS}
      onKeyDown={event => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.form?.requestSubmit();
        }
      }}
      onChange={event => {
        const next = event.target.value;
        const storage = getSafeSessionStorage(window);
        const saved = next.trim() ? saveWritingDraft(storage, draftKey, { essayText: next, targetWordCount: DEFAULT_TARGET_WORD_COUNT })
          : clearWritingDraft(storage, draftKey);
        setEssayText(next);
        setDraftFailed(!saved);
        setError("");
      }} />
    <p id="mock-revision-word-count" className="text-sm tabular-nums text-ink-soft">{wordCount} từ</p>
    {draftFailed ? <p role="status" className="text-sm text-warning">Chưa thể tự lưu nháp trong thẻ này.</p> : null}
    {error ? <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
    {!enabled ? <p role="status" className="text-sm text-ink-soft">Tính năng chấm bản viết lại chưa sẵn sàng.</p> : null}
    <button type="submit" disabled={!enabled || pending} className="btn btn-primary justify-self-start">
      {pending ? "Đang chấm bài…" : "Nộp bản viết lại"}
    </button>
  </form>;
}
