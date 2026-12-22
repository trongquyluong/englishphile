"use client";

import { useEffect, useState } from "react";

export function WritingTimer({ minutes }: { minutes: number }) {
  const duration = minutes * 60;
  const [remaining, setRemaining] = useState(duration);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const running = deadline !== null && remaining > 0;

  useEffect(() => {
    if (deadline === null) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1_000));
      setRemaining(seconds);
      if (!seconds) setDeadline(null);
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [deadline]);

  function toggle() {
    if (deadline !== null) {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1_000)));
      setDeadline(null);
    } else {
      const next = remaining || duration;
      setStarted(true);
      setRemaining(next);
      setDeadline(Date.now() + next * 1_000);
    }
  }

  function reset() {
    setStarted(false);
    setRemaining(duration);
    setDeadline(null);
  }

  const time = [Math.floor(remaining / 60), remaining % 60].map(value => String(value).padStart(2, "0")).join(":");
  return <div className="flex flex-wrap items-center gap-x-2">
    <span className={`text-sm tabular-nums ${remaining > 0 && remaining <= 300 ? "font-semibold text-warning" : "text-ink-soft"}`}>
      <span className="sr-only">Thời gian còn lại </span>{time}
    </span>
    <button type="button" onClick={toggle} className="min-h-11 rounded-md px-2 text-sm font-medium hover:bg-panel-muted">
      {running ? "Tạm dừng" : started && remaining ? "Tiếp tục" : "Bật đếm giờ"}
    </button>
    {started ? <button type="button" onClick={reset}
      className="min-h-11 rounded-md px-2 text-sm font-medium hover:bg-panel-muted">Đặt lại</button> : null}
    <span role="status" className="text-sm font-semibold text-warning">{remaining === 0 ? "Đã hết giờ" : ""}</span>
  </div>;
}
