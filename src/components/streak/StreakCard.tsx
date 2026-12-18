import Link from "next/link";
import { Flame, Snowflake } from "lucide-react";
import { ActivityHeatmap } from "@/components/streak/ActivityHeatmap";
import { WeeklyGoalBar } from "@/components/streak/WeeklyGoalBar";
import type { StreakSummary } from "@/lib/streak/logic";

export function StreakCard({ summary, weeks }: { summary: StreakSummary | null; weeks: 16 | 52 }) {
  const showStats = weeks === 52;
  return (
    <section className="surface grid min-w-0 gap-4 p-4 sm:p-5" aria-label="Chuỗi học và lịch hoạt động">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="section-title">Chuỗi học và lịch hoạt động</h2>
          <p className="mt-1 text-xs leading-5 text-ink-soft">{weeks} tuần gần đây theo giờ Việt Nam</p>
        </div>
        {summary && !showStats && (
          <div className="flex shrink-0 items-center gap-1.5 rounded-lg bg-warning-soft px-2.5 py-1.5 text-sm font-semibold text-warning tabular-nums">
            <Flame className="size-4" aria-hidden="true" />
            <span>{summary.currentStreak} ngày</span>
          </div>
        )}
      </header>
      {summary ? (
        <>
          {showStats ? (
            <dl className="grid grid-cols-3 gap-x-2 border-y border-line py-3 sm:gap-x-6">
              {([
                ["Chuỗi hiện tại", summary.currentStreak],
                ["Kỷ lục dài nhất", summary.longestStreak],
                ["Tổng ngày học", summary.totalActiveDays],
              ] as const).map(([label, value]) => (
                <div key={label} className="grid content-start gap-1">
                  <dt className="text-xs leading-5 text-ink-soft sm:text-sm">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums sm:text-2xl">{value} <span className="text-xs font-normal text-ink-soft">ngày</span></dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3 text-sm">
              <p className="text-ink-soft">{summary.activeToday ? "Bạn đã học hôm nay." : "Bạn chưa học hôm nay."}</p>
              <span className="inline-flex items-center gap-1.5 text-ink-soft tabular-nums">
                <Snowflake className="size-4 text-info" aria-hidden="true" />
                {summary.freezeRemaining}/{summary.freezeCap} lượt giữ chuỗi
              </span>
            </div>
          )}
          {!showStats && <WeeklyGoalBar goal={summary.weeklyGoal} />}
          <ActivityHeatmap days={summary.days} weeks={weeks} />
          {summary.totalActiveDays === 0 && (
            <Link href="/gym" className="justify-self-start py-1 text-sm font-semibold text-accent-strong hover:underline">Bắt đầu luyện ở Gym</Link>
          )}
        </>
      ) : (
        <p className="text-sm leading-6 text-ink-soft">Tạm thời chưa tải được lịch học. Hãy tải lại trang để thử lại.</p>
      )}
    </section>
  );
}
