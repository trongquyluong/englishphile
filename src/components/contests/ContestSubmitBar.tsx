"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

type ContestSubmitBarProps = {
  returnHref: string;
  startedAt: string;
  durationMinutes: number | null;
  initialNowMs?: number;
};

function formatSeconds(value: number) {
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function computeRemainingContestSeconds(
  startedAtMs: number,
  durationMinutes: number | null,
  nowMs: number,
): number | null {
  if (!durationMinutes) return null;
  return Math.max(0, Math.ceil((startedAtMs + durationMinutes * 60 * 1000 - nowMs) / 1000));
}

export function ContestSubmitBar({ returnHref, startedAt, durationMinutes, initialNowMs }: ContestSubmitBarProps) {
  const { pending } = useFormStatus();
  const startedAtMs = useMemo(() => new Date(startedAt).getTime(), [startedAt]);
  // Never call Date.now() in initial state: server and client must compute the
  // exact same initial value during hydration to avoid React #418 mismatches.
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => {
    if (!durationMinutes) return null;
    if (typeof initialNowMs === "number") {
      return computeRemainingContestSeconds(startedAtMs, durationMinutes, initialNowMs);
    }
    return durationMinutes * 60;
  });

  useEffect(() => {
    if (!durationMinutes) return;
    const syncRemaining = () => {
      setRemainingSeconds(computeRemainingContestSeconds(startedAtMs, durationMinutes, Date.now()));
    };
    syncRemaining();
    const interval = window.setInterval(syncRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [durationMinutes, startedAtMs]);

  return (
    <div className="exam-action-bar">
      <div className="mr-auto text-sm text-ink-soft">
        {remainingSeconds === null ? (
          "Không giới hạn thời gian"
        ) : (
          <>
            <span role="timer" aria-label="Thời gian còn lại" className="exam-clock" data-warning={remainingSeconds < 300 || undefined}>{formatSeconds(remainingSeconds)}</span>
            {remainingSeconds > 0 && remainingSeconds < 300 ? <span className="ml-2 font-medium text-warning">Còn dưới 5 phút</span> : null}
          </>
        )}
      </div>
      <Link href={returnHref} className="inline-flex min-h-11 items-center rounded-lg bg-panel-muted px-4 text-sm font-semibold">
        Rời bài
      </Link>
      <button
        disabled={pending || remainingSeconds === 0}
        onClick={(event) => {
          if (!window.confirm("Bạn chắc chắn muốn nộp contest? Sau khi nộp, lượt làm này sẽ được chấm và lưu kết quả.")) {
            event.preventDefault();
          }
        }}
        className="inline-flex min-h-11 items-center rounded-lg bg-foreground px-5 text-sm font-semibold text-background transition-transform duration-150 ease-out active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Đang nộp..." : "Nộp bài"}
      </button>
    </div>
  );
}
