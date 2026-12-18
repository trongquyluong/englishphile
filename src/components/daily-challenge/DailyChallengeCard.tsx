"use client";

import { CalendarDays, Check, Clock3 } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { PracticeEntryLink } from "@/components/gym/PracticeEntryLink";
import { DifficultyBadge, SkillBadge } from "@/components/ui/Badges";
import type { DailyChallengeSummary } from "@/lib/daily-challenge/types";

function countdown(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1_000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, "0")).join(":");
}

export function DailyChallengeCard({ initial, compact = false }: {
  initial: DailyChallengeSummary | null;
  compact?: boolean;
}) {
  const headingId = useId();
  const [data, setData] = useState(initial);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(!initial);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/daily-challenge", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Daily challenge request failed");
      const summary = await response.json() as DailyChallengeSummary;
      if (!controller.signal.aborted) {
        setElapsed(0);
        setData(summary);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }, []);

  const availableFor = data ? Date.parse(data.nextResetAt) - Date.parse(data.serverNow) : 0;
  useEffect(() => {
    if (!data) return;
    const startedAt = performance.now();
    const clock = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setElapsed(elapsed);
      if (elapsed >= availableFor) {
        window.clearInterval(clock);
        void refresh();
      }
    }, 1_000);
    return () => window.clearInterval(clock);
  }, [data, availableFor, refresh]);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  const remaining = availableFor - elapsed;
  const challenge = remaining > 0 ? data?.challenge : null;
  const completion = data?.completion;

  return (
    <section aria-labelledby={headingId} className={`surface flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 ${compact ? "px-4 py-3 sm:px-5" : "p-4 sm:p-5"}`}>
      <div className="grid min-w-0 flex-1 basis-56 gap-2">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold text-accent-strong">
          <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
          Thử thách hôm nay
        </h2>
        {challenge ? (
          <>
            <p className={`break-words font-serif font-semibold leading-tight text-balance ${compact ? "text-xl" : "text-xl sm:text-2xl"}`}>{challenge.title}</p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs leading-5 text-ink-soft">
              <SkillBadge skill={challenge.skillType} />
              <DifficultyBadge difficulty={challenge.difficulty} />
              {challenge.estimatedMinutes ? <span className="px-1 tabular-nums">{challenge.estimatedMinutes} phút</span> : null}
            </div>
          </>
        ) : (
          <p className="text-sm leading-6 text-ink-soft" role="status">
            {failed ? "Chưa thể tải thử thách. Hãy thử lại."
              : pending || !data || remaining <= 0 ? "Đang tải thử thách mới…"
                : "Hôm nay chưa có bài phù hợp trong kho Gym."}
          </p>
        )}
      </div>
      {challenge ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-soft sm:justify-end">
          <div className="grid gap-1">
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Clock3 className="size-4 shrink-0" aria-hidden="true" />
              <span>Đổi bài sau</span>
              <time role="timer" aria-live="off" className="font-semibold text-foreground tabular-nums">{countdown(remaining)}</time>
            </div>
            {data && data.completedCount > 0 && <p className="tabular-nums">{data.completedCount.toLocaleString("vi-VN")} người đã hoàn thành</p>}
          </div>
          {completion ? (
            <p className="flex min-h-11 items-center gap-1.5 font-semibold text-success">
              <Check className="size-4 shrink-0" aria-hidden="true" />
              Đã hoàn thành
              {completion.score !== null && completion.total !== null && completion.total > 0 && (
                <span className="whitespace-nowrap tabular-nums">· {completion.score}/{completion.total} điểm</span>
              )}
            </p>
          ) : (
            <PracticeEntryLink className="btn btn-sm btn-primary min-h-11 whitespace-nowrap" href={`/problems/${encodeURIComponent(challenge.slug)}?daily=1`}>
              Làm ngay
            </PracticeEntryLink>
          )}
        </div>
      ) : failed ? (
        <button type="button" className="btn btn-sm btn-secondary min-h-11" onClick={() => void refresh()}>Thử lại</button>
      ) : null}
    </section>
  );
}
