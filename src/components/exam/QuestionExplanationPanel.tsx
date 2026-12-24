"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import type { ExplanationAccess, QuestionExplanation } from "@/lib/explanations/contracts";

export function QuestionExplanationPanel({ access, questionId, signInNext, label = "Giải thích AI", siblingAction }: {
  access: ExplanationAccess;
  questionId: string;
  signInNext: string;
  label?: string;
  siblingAction?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [explanation, setExplanation] = useState<QuestionExplanation>();
  const [error, setError] = useState<{ message: string; login: boolean }>();
  const requesting = useRef(false);
  const hasDistractors = Boolean(explanation?.distractors.length);

  async function toggle() {
    if (requesting.current) return;
    if (open && !error) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (explanation) return;
    requesting.current = true;
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/explanations/question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        referrerPolicy: "strict-origin",
        body: JSON.stringify({ access, questionId }),
      });
      const data = await response.json();
      if (response.ok && data.explanation) setExplanation(data.explanation);
      else setError({ message: data.error ?? "Chưa thể tải giải thích AI. Hãy thử lại.", login: data.code === "login" });
    } catch {
      setError({ message: "Chưa thể tải giải thích AI. Hãy kiểm tra kết nối rồi thử lại.", login: false });
    } finally {
      requesting.current = false;
      setPending(false);
    }
  }

  return <div className="mt-2 min-w-0 border-t border-line pt-1">
    <div className="flex flex-wrap items-start gap-x-2">
      <button type="button" aria-controls={id} aria-expanded={open} aria-disabled={pending || undefined} onClick={toggle}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 text-sm font-semibold text-accent-strong hover:bg-panel-muted sm:min-h-9 sm:text-xs">
        {pending ? "Đang tải giải thích…" : error && !error.login ? "Thử tải lại giải thích AI" : open && explanation ? "Thu gọn giải thích AI" : label}
        <ChevronDown size={14} className={open ? "rotate-180" : undefined} aria-hidden="true" />
      </button>
      {siblingAction}
    </div>
    <div id={id} hidden={!open}>
      <span className="sr-only" role="status">{pending ? "Đang tải giải thích AI." : explanation ? "Đã tải giải thích AI." : ""}</span>
      {error ? <p role="alert" className="px-1.5 pb-1 text-sm text-ink-soft">
        {error.message} {error.login ? <Link className="font-semibold text-accent-strong underline" href={"/auth/sign-in?next=" + encodeURIComponent(signInNext)}>Đăng nhập</Link> : null}
      </p> : null}
      {explanation ? <dl className="mt-1 grid min-w-0 gap-3 rounded-lg bg-panel-muted px-3 py-2.5 text-sm leading-relaxed wrap-anywhere">
        <div>
          <dt className="font-semibold">Vì sao đúng</dt>
          <dd>{explanation.summary}</dd>
          {hasDistractors && explanation.evidenceQuote ? <dd className="mt-1"><q lang="en">{explanation.evidenceQuote}</q></dd> : null}
        </div>
        {hasDistractors ? <div>
          <dt className="font-semibold">Phân tích phương án nhiễu</dt>
          <dd><ul className="space-y-1">
            {explanation.distractors.map(({ choiceId, reason }) => <li key={choiceId}>
              <strong>{choiceId.toUpperCase()}.</strong> {reason}
            </li>)}
          </ul></dd>
        </div> : explanation.evidenceQuote ? <div>
          <dt className="font-semibold">Dẫn chứng</dt>
          <dd><q lang="en">{explanation.evidenceQuote}</q></dd>
        </div> : null}
        <div>
          <dt className="font-semibold">Cấu trúc cần nhớ</dt>
          <dd>{explanation.takeaway}</dd>
        </div>
      </dl> : null}
    </div>
  </div>;
}
