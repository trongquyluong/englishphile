"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { SavedReviewAccess } from "@/lib/explanations/contracts";

export function MistakeSaveButton({ access, questionId, signInNext, initiallySaved = false }: {
  access?: SavedReviewAccess;
  questionId: string;
  signInNext: string;
  initiallySaved?: boolean;
}) {
  const [override, setOverride] = useState<boolean>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const saved = override ?? initiallySaved;

  async function toggle() {
    if (!access) {
      setMessage("Đăng nhập để lưu câu này vào Sổ lỗi sai.");
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/mistakes/toggle", {
        method: "POST", headers: { "Content-Type": "application/json" }, referrerPolicy: "strict-origin",
        body: JSON.stringify({ access, questionId, saved: !saved }),
      });
      const result = await response.json();
      if (!response.ok) setMessage(result.error ?? "Chưa thể lưu câu này. Hãy thử lại.");
      else setOverride(result.saved);
    } catch {
      setMessage("Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return <div className="min-w-0">
    <button type="button" aria-pressed={saved} disabled={pending} onClick={toggle}
      title={saved ? "Bỏ lưu câu này" : undefined}
      className="inline-flex min-h-11 items-center rounded-md px-1.5 text-sm font-semibold text-accent-strong hover:bg-panel-muted sm:min-h-9 sm:text-xs">
      {pending ? "Đang cập nhật…" : saved ? "Đã lưu trong Sổ lỗi sai" : "Lưu vào Sổ lỗi sai"}
    </button>
    {message ? <p role="status" className="px-1.5 text-sm text-ink-soft">
      {message} {!access ? <Link className="font-semibold text-accent-strong underline" href={"/auth/sign-in?next=" + encodeURIComponent(signInNext)}>Đăng nhập</Link> : null}
    </p> : null}
  </div>;
}
