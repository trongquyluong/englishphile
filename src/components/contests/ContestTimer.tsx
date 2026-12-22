"use client";

import { useEffect, useMemo, useState } from "react";

type ContestTimerProps = {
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

export function ContestTimer({ startedAt, durationMinutes, initialNowMs }: ContestTimerProps) {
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

  if (remainingSeconds === null) {
    return <span className="hidden shrink-0 text-xs text-ink-soft lg:inline">Không giới hạn thời gian</span>;
  }

  const time = formatSeconds(remainingSeconds);
  const lowTime = remainingSeconds <= 5 * 60;
  return (
    <span role="timer" aria-label={`Còn lại ${time}`} title={lowTime ? "Còn tối đa 5 phút" : "Thời gian còn lại"}
      className={`shrink-0 rounded-md px-1 py-1 text-xs font-semibold tabular-nums ${lowTime ? "bg-warning-soft text-warning" : "bg-panel-muted text-foreground"}`}>
      <span className="hidden lg:inline">Còn lại </span>{time}
    </span>
  );
}
