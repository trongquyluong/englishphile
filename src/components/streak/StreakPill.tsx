"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, Snowflake } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { vocabularyReviewUrl } from "@/lib/vocabulary/sync";
import { MIN_ACTIVITY_DAYS, STREAK_ACTIVITY_EVENT, type StreakSummary } from "@/lib/streak/logic";

export function StreakPill({ vocabularyDueCount = 0 }: { vocabularyDueCount?: number } = {}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<StreakSummary | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    void fetch(`/api/streak?days=${MIN_ACTIVITY_DAYS}`, {
      cache: "no-store", signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Streak request failed");
      const data = await response.json() as StreakSummary;
      if (!controller.signal.aborted) {
        setSummary(data);
        setUnavailable(false);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setUnavailable(true);
    });
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(STREAK_ACTIVITY_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      request.current?.abort();
      window.removeEventListener(STREAK_ACTIVITY_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [pathname, refresh]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      if (container.current?.contains(document.activeElement)) trigger.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={container} className="relative" onBlur={(event) => {
      if (event.relatedTarget && !container.current?.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button
        ref={trigger}
        type="button"
        aria-label={summary ? `Chuỗi học ${summary.currentStreak} ngày` : "Chuỗi học"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1.5 text-sm font-semibold text-warning tabular-nums hover:bg-warning-soft"
        onClick={() => {
          setOpen(!open);
          if (!open) refresh();
        }}
      >
        <Flame className="size-[18px] shrink-0" aria-hidden="true" />
        <span aria-hidden="true">{summary?.currentStreak ?? "–"}</span>
      </button>
      {open && (
        <section
          id={panelId}
          aria-label="Chi tiết chuỗi học"
          className="surface fixed inset-x-3 top-(--nav-height) z-50 grid gap-3 rounded-xl border border-line bg-panel p-4 text-sm shadow-(--shadow-float) sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-64"
        >
          <div>
            <p className="font-semibold">Chuỗi học hằng ngày</p>
            <p className="mt-1 text-ink-soft" role="status">
              {unavailable ? "Chưa thể cập nhật chuỗi học." : !summary ? "Đang tải chuỗi học…" : summary.activeToday ? "Bạn đã học hôm nay." : "Bạn chưa học hôm nay."}
            </p>
          </div>
          {unavailable && (
            <button type="button" className="btn btn-sm btn-secondary justify-self-start" onClick={refresh}>Thử lại</button>
          )}
          {summary && (
            <dl className="grid gap-2 border-y border-line py-3">
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-2 text-ink-soft"><Snowflake className="size-4 text-info" aria-hidden="true" /> Lượt giữ chuỗi</dt>
                <dd className="font-semibold tabular-nums">{summary.freezeRemaining}/{summary.freezeCap}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Mốc tiếp theo</dt>
                <dd className="font-semibold tabular-nums">{summary.nextMilestone ? `${summary.nextMilestone} ngày` : "Đã đạt 365 ngày"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Tuần này</dt>
                <dd className="font-semibold tabular-nums">{summary.weeklyGoal.completedDays}/{summary.weeklyGoal.targetDays} ngày</dd>
              </div>
            </dl>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href={vocabularyDueCount > 0 ? vocabularyReviewUrl : "/vocabulary"}
              className="py-1 font-semibold text-accent-strong hover:underline" onClick={() => setOpen(false)}>
              {vocabularyDueCount > 0 ? `Ôn ${vocabularyDueCount.toLocaleString("vi-VN")} từ đến hạn` : "Ôn từ vựng"}
            </Link>
            <Link href="/gym" className="py-1 font-semibold text-accent-strong hover:underline" onClick={() => setOpen(false)}>Vào Gym</Link>
          </div>
        </section>
      )}
    </div>
  );
}
