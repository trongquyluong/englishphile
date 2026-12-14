"use client";

import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function secondsRemaining(deadline: number, now: number) {
  return Math.max(0, Math.ceil((deadline - now) / 1_000));
}

export function formatPracticeClock(seconds: number, minutesOnly = false) {
  const hours = Math.floor(seconds / 3_600);
  const totalMinutes = Math.floor(seconds / 60);
  const minutes = minutesOnly ? totalMinutes : totalMinutes % 60;
  const rest = seconds % 60;
  const pair = (value: number) => String(value).padStart(2, "0");
  return (hours && !minutesOnly ? pair(hours) + ":" : "") + pair(minutes) + ":" + pair(rest);
}

export function GymTimer({ storageKey, minutes, minutesOnly, onExpire }: { storageKey: string; minutes: number; minutesOnly?: boolean; onExpire?: () => void }) {
  const durationMs = Math.round(minutes * 60_000);
  const deadlineRef = useRef<number | null>(null);
  const onExpireRef = useRef(onExpire);
  useEffect(() => { onExpireRef.current = onExpire; }, [onExpire]);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let deadline = deadlineRef.current ?? Date.now() + durationMs;
    try {
      const stored = Number(window.sessionStorage.getItem(storageKey));
      if (Number.isSafeInteger(stored) && stored > 0 && stored <= deadline) deadline = stored;
      window.sessionStorage.setItem(storageKey, String(deadline));
    } catch { /* Keep the in-memory deadline when storage is unavailable. */ }
    deadlineRef.current = deadline;

    const monotonicDeadline = performance.now() + deadline - Date.now();
    let previous = Number.POSITIVE_INFINITY;
    function sync() {
      const remaining = secondsRemaining(monotonicDeadline, performance.now());
      setSeconds(remaining);
      if (remaining === 0) {
        if (previous !== 0) onExpireRef.current?.();
        setNotice("Hết thời gian.");
        clearInterval(interval);
      } else if (previous > 60 && remaining <= 60) {
        setNotice("Còn một phút.");
      } else if (previous > 300 && remaining <= 300) {
        setNotice("Còn năm phút.");
      }
      previous = remaining;
    }

    const interval = setInterval(sync, 250);
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, [durationMs, storageKey]);

  return <GymClock seconds={seconds ?? Math.ceil(durationMs / 1_000)} notice={notice} minutesOnly={minutesOnly} />;
}

export function GymClock({ seconds, notice, minutesOnly }: { seconds: number; notice?: string; minutesOnly?: boolean }) {
  return <div className="min-w-0 text-center text-xs sm:text-sm">
    <div role="timer" aria-label="Thời gian còn lại" className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
      <Clock className="hidden size-4 sm:block" aria-hidden="true" />
      {formatPracticeClock(seconds, minutesOnly)}
    </div>
    {seconds === 0 ? <p className="text-[0.675rem] font-medium text-warning">Hết thời gian</p> : null}
    <p role="status" className="sr-only">{notice}</p>
  </div>;
}
