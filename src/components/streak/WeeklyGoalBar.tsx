"use client";

import { Check, Snowflake } from "lucide-react";
import { useId, useRef, useState } from "react";
import { STREAK_ACTIVITY_EVENT, WEEKLY_GOAL_OPTIONS, type WeeklyGoal } from "@/lib/streak/logic";

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
const descriptions = {
  active: "Đã học", frozen: "Đã dùng lượt giữ chuỗi", empty: "Chưa học", future: "Chưa đến ngày",
} satisfies Record<WeeklyGoal["days"][number]["status"], string>;

export function WeeklyGoalBar({ goal }: { goal: WeeklyGoal }) {
  const headingId = useId();
  const [saved, setSaved] = useState<{ base: WeeklyGoal; value: WeeklyGoal }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const current = saved?.base === goal ? saved.value : goal;

  async function selectGoal(days: number) {
    if (saving.current || current.targetDays === days) return;
    saving.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/streak/goal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weeklyGoalDays: days }),
      });
      if (!response.ok) throw new Error("Weekly goal request failed");
      const { weeklyGoal } = await response.json() as { weeklyGoal: WeeklyGoal };
      setSaved({ base: goal, value: weeklyGoal });
      window.dispatchEvent(new Event(STREAK_ACTIVITY_EVENT));
    } catch {
      setError("Chưa thể lưu mục tiêu. Hãy chọn lại để thử lại.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-3 border-b border-line pb-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={headingId} className="text-sm font-semibold">Mục tiêu tuần</h3>
        <p role="status" className="text-sm text-ink-soft tabular-nums">
          <span className="font-semibold text-foreground">{current.completedDays}/{current.targetDays} ngày</span>
          {current.achievedThisWeek ? " · Đã đạt mục tiêu" : ""}
        </p>
      </div>
      <ul className="grid max-w-md grid-cols-7 gap-1.5 sm:gap-2" aria-label="Các ngày học trong tuần">
        {current.days.map(({ activityDate, status }, index) => (
          <li key={activityDate} title={descriptions[status]} className={`grid min-w-0 justify-items-center gap-0.5 rounded-md border px-0.5 py-1.5 text-xs leading-4 sm:py-2 ${
            status === "active" ? "border-success/30 bg-success-soft text-success"
              : status === "frozen" ? "border-info/30 bg-info-soft text-info"
                : status === "future" ? "border-dashed border-control-line text-ink-soft"
                  : "border-line bg-panel-muted/60 text-ink-soft"
          }`}>
            <span className="font-semibold">{weekdays[index]}</span>
            <span className="sr-only">{descriptions[status]}</span>
            {status === "active" ? <Check className="size-3.5" aria-hidden="true" />
              : status === "frozen" ? <Snowflake className="size-3.5" aria-hidden="true" />
                : <span className="h-3.5" aria-hidden="true">·</span>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-soft tabular-nums">{current.weeklyGoalsHit} tuần đạt mục tiêu</p>
      <fieldset className="min-w-0" aria-busy={pending}>
        <legend className="mb-1 text-xs font-medium text-ink-soft">Ngày học mỗi tuần</legend>
        <div className="flex flex-wrap gap-1">
          {WEEKLY_GOAL_OPTIONS.map((days) => (
            <button key={days} type="button" aria-label={`${days} ngày mỗi tuần`} aria-pressed={current.targetDays === days}
              aria-disabled={pending} onClick={() => void selectGoal(days)}
              className={`min-h-11 min-w-11 rounded-md border px-2 text-sm font-semibold tabular-nums aria-disabled:opacity-60 ${
                current.targetDays === days ? "border-accent bg-accent-soft text-accent-strong" : "border-line hover:bg-panel-muted"
              }`}>
              {days}
            </button>
          ))}
        </div>
      </fieldset>
      {error && <p className="text-xs leading-5 text-danger" role="alert">{error}</p>}
    </section>
  );
}
