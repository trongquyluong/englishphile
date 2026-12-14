"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRef } from "react";
import { MockDialog } from "@/components/contests/MockDesk";
import { GymClock, GymTimer } from "./GymTimer";

export function GymPracticeToolbar({ backHref, signInHref, minutes, minutesOnly, timerKey, seconds, onGuestExpire, pending, isSubmitting, emptyCount, canSubmit, confirm, onConfirm, onCancel, onSubmit }: {
  backHref: string;
  signInHref?: string;
  minutes: number | null;
  minutesOnly?: boolean;
  timerKey: string | null;
  seconds?: number | null;
  onGuestExpire: () => void;
  pending: boolean;
  isSubmitting: boolean;
  emptyCount: number;
  canSubmit: boolean;
  confirm: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const submit = useRef<HTMLButtonElement>(null);

  function dismiss() {
    onCancel();
    requestAnimationFrame(() => submit.current?.focus());
  }

  return <div className="sticky top-16 z-20 -mx-2 sm:mx-0" data-gym-toolbar>
    <div className="flex min-h-14 items-center justify-between gap-1.5 rounded-lg border border-line bg-panel px-2 py-1.5 sm:gap-4 sm:px-3">
      <Link href={backHref} aria-label="Quay lại kho bài Gym" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-semibold text-accent-strong hover:underline sm:px-2">
        <ArrowLeft className="size-4" aria-hidden="true" /> <span className="hidden min-[400px]:inline">Quay lại</span>
      </Link>
      {timerKey && minutes && minutes > 0 ? <GymTimer key={timerKey} storageKey={timerKey} minutes={minutes} minutesOnly={minutesOnly} onExpire={onGuestExpire} /> : seconds !== null && seconds !== undefined ? <GymClock seconds={seconds} minutesOnly={minutesOnly} /> : null}
      {signInHref
        ? <Link href={signInHref} className="btn btn-primary min-w-0 px-2 text-center text-xs sm:px-4 sm:text-sm">Đăng nhập để nộp bài</Link>
        : <button ref={submit} type="button" onClick={pending ? onSubmit : onConfirm} disabled={isSubmitting || !canSubmit} className="btn btn-primary shrink-0 px-2.5 text-xs sm:px-4 sm:text-sm">
          {isSubmitting ? "Đang nộp…" : pending ? "Thử nộp lại" : "Nộp bài"}
        </button>}
    </div>
    {confirm ? <MockDialog title="Rà soát trước khi nộp" onClose={dismiss}>
      <p className="mt-3 text-sm leading-6 text-ink-soft">
        {emptyCount ? "Bạn còn " + emptyCount + " câu chưa trả lời." : "Bạn đã trả lời tất cả câu hỏi."}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={dismiss}>Quay lại làm bài</button>
        <button type="button" className="btn btn-primary" disabled={isSubmitting} onClick={() => { dismiss(); onSubmit(); }}>Xác nhận nộp bài</button>
      </div>
    </MockDialog> : null}
  </div>;
}
