"use client";

import Link from "next/link";
import { ArrowLeft, Maximize, Minimize } from "lucide-react";
import { useRef, useSyncExternalStore } from "react";
import { exitPracticeFullscreen, requestPracticeFullscreen } from "@/lib/gym/fullscreen";
import { MockDialog } from "@/components/contests/MockDesk";
import { GymClock, GymTimer } from "./GymTimer";

function subscribeFullscreen(callback: () => void) {
  document.addEventListener("fullscreenchange", callback);
  return () => document.removeEventListener("fullscreenchange", callback);
}

const getFullscreen = () => Boolean(document.fullscreenElement);
const getFullscreenEnabled = () => Boolean(document.fullscreenEnabled);
const getServerFullscreen = () => false;

export function PracticeFullscreenButton() {
  const fullscreen = useSyncExternalStore(subscribeFullscreen, getFullscreen, getServerFullscreen);
  const enabled = useSyncExternalStore(subscribeFullscreen, getFullscreenEnabled, getServerFullscreen);
  if (!enabled && !fullscreen) return null;
  const label = fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình";
  return <button type="button" data-practice-fullscreen aria-label={label} title={label} className="inline-grid size-11 shrink-0 place-items-center rounded-md hover:bg-panel-muted focus-visible:outline-2 focus-visible:outline-accent" onClick={() => fullscreen ? exitPracticeFullscreen() : requestPracticeFullscreen()}>
    {fullscreen ? <Minimize className="size-4" aria-hidden="true" /> : <Maximize className="size-4" aria-hidden="true" />}
  </button>;
}

export function GymPracticeToolbar({ backHref, title, answeredCount, total, signInHref, minutes, timerKey, seconds, onGuestExpire, pending, isSubmitting, emptyCount, canSubmit, confirm, onConfirm, onCancel, onSubmit }: {
  backHref: string;
  signInHref?: string;
  minutes: number | null;
  title: string;
  answeredCount: number;
  total: number;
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

  return <div className="sticky top-0 z-30 -mx-(--page-gutter) border-y border-line bg-paper" data-gym-toolbar>
    <div className="mx-auto grid max-w-7xl min-h-15 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-1 px-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] sm:gap-x-3 sm:px-5">
      <Link href={backHref} onClick={exitPracticeFullscreen} aria-label="Quay lại kho bài Gym" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-semibold text-accent-strong hover:underline sm:px-2">
        <ArrowLeft className="size-4" aria-hidden="true" /> <span className="hidden min-[400px]:inline">Quay lại</span>
      </Link>
      <div className="col-start-2 row-start-1 min-w-0 self-center">
        <h1 className="truncate font-serif text-base font-semibold sm:text-xl" title={title}>{title}</h1>
        <p className="text-xs tabular-nums text-ink-soft">Đã làm {answeredCount}/{total}</p>
      </div>
      <div className="col-start-3 row-start-1 flex items-center gap-1">
      {timerKey && minutes && minutes > 0 ? <GymTimer key={timerKey} storageKey={timerKey} minutes={minutes} onExpire={onGuestExpire} /> : seconds !== null && seconds !== undefined ? <GymClock seconds={seconds} /> : null}
      <PracticeFullscreenButton />
      </div>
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
