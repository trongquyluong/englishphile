"use client";

import { Snowflake } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { weekday, type ActivityDay } from "@/lib/streak/logic";

const intensityLevels = [0, 1, 2, 3, 4] as const;
const weekdays = ["T2", "", "T4", "", "T6", "", "CN"];
const dateLabel = new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeZone: "UTC" });

function intensity(day: ActivityDay) {
  if (day.freezeUsed) return "freeze";
  const total = day.totalUnits;
  if (total >= 7) return 4;
  if (total >= 4) return 3;
  if (total >= 2) return 2;
  return total;
}

function describe(day: ActivityDay) {
  if (day.freezeUsed) return "Đã dùng một lượt giữ chuỗi.";
  if (!day.totalUnits) return "Chưa có hoạt động.";
  return [
    day.gymCount ? `${day.gymCount} bài Gym` : null,
    day.vocabSessions ? `${day.vocabSessions} buổi từ vựng` : null,
    day.contestCount ? `${day.contestCount} lượt thi` : null,
    day.writingCount ? `${day.writingCount} bài viết` : null,
  ].filter(Boolean).join(", ");
}

function dateText(day: ActivityDay) {
  return dateLabel.format(new Date(`${day.activityDate}T00:00:00Z`));
}

export function ActivityHeatmap({ days, weeks }: { days: ActivityDay[]; weeks: 16 | 52 }) {
  const gridId = useId();
  const [selected, setSelected] = useState(days.length - 1);
  const [hovered, setHovered] = useState<number | null>(null);
  const focusIndex = Math.min(selected, days.length - 1);
  const visible = days[hovered ?? focusIndex] ?? days[focusIndex];
  const offset = weekday(days[0].activityDate);
  const columns = Math.ceil((offset + days.length) / 7);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const indexByKey: Record<string, number> = {
      ArrowUp: index - 1, ArrowDown: index + 1, ArrowLeft: index - 7, ArrowRight: index + 7,
      Home: 0, End: days.length - 1,
    };
    const target = indexByKey[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setHovered(null);
    const next = Math.min(days.length - 1, Math.max(0, target));
    document.getElementById(`${gridId}-${next}`)?.focus();
  }

  return (
    <figure className="grid min-w-0 gap-2" aria-label={`Lịch học ${weeks} tuần gần đây`}>
      <p id={gridId} className="sr-only">Dùng phím mũi tên để xem từng ngày hoặc từng tuần.</p>
      <div className="activity-calendar-plot flex min-w-0 gap-1.5" data-weeks={weeks}>
        <div className="activity-calendar-days shrink-0 text-[10px] text-ink-soft" aria-hidden="true">
          <span />
          {weekdays.map((day, index) => <span key={index}>{day}</span>)}
        </div>
        <div className="activity-calendar-scroll min-w-0 max-w-full" dir="rtl">
          <div className="activity-calendar-grid" dir="ltr" role="group" aria-describedby={gridId} onPointerLeave={() => setHovered(null)}>
            {Array.from({ length: columns }, (_, column) => {
              const indexes = Array.from({ length: 7 }, (_, row) => column * 7 + row - offset);
              const firstOfMonth = indexes.map((index) => days[index]).find((day) => day?.activityDate.endsWith("-01"));
              const month = firstOfMonth ?? (column === 0 && Number(days[0].activityDate.slice(-2)) < 22 ? days[0] : undefined);
              return (
                <div className="activity-calendar-column" key={column}>
                  <div className="relative min-w-0" aria-hidden="true">
                    {month && <span className={`absolute whitespace-nowrap text-[10px] leading-4 text-ink-soft ${column >= columns - 2 ? "right-0" : "left-0"}`}>T{Number(month.activityDate.slice(5, 7))}</span>}
                  </div>
                  {indexes.map((index) => {
                    const day = days[index];
                    if (!day) return <span key={index} aria-hidden="true" />;
                    return (
                      <button
                        key={day.activityDate}
                        id={`${gridId}-${index}`}
                        type="button"
                        className="activity-calendar-cell"
                        data-level={intensity(day)}
                        aria-current={index === days.length - 1 ? "date" : undefined}
                        aria-label={`${dateText(day)}. ${describe(day)}`}
                        tabIndex={index === focusIndex ? 0 : -1}
                        onFocus={() => setSelected(index)}
                        onPointerEnter={(event) => { if (event.pointerType !== "touch") setHovered(index); }}
                        onClick={() => { setHovered(null); setSelected(index); }}
                        onKeyDown={(event) => navigate(event, index)}
                      >
                        {day.freezeUsed && <Snowflake className="size-full p-px" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="grid gap-2 text-xs text-ink-soft">
        <p className="min-h-10 rounded-lg bg-panel-muted/55 px-3 py-2 leading-5">
          <span className="font-semibold text-foreground">{dateText(visible)}</span>
          <span> · {describe(visible)}</span>
        </p>
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="flex items-center gap-1.5">
            Ít
            {intensityLevels.map((level) => <span className="activity-calendar-cell" data-level={level} key={level} aria-hidden="true" />)}
            Nhiều
          </span>
          <span className="flex items-center gap-1.5">
            <span className="activity-calendar-cell" data-level="freeze" aria-hidden="true"><Snowflake className="size-full p-px" /></span>
            Giữ chuỗi
          </span>
        </figcaption>
      </div>
    </figure>
  );
}
