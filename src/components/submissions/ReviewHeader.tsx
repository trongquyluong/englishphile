import { Check } from "lucide-react";
import { reviewCounts, reviewStatusLabels, type ReviewFilter, type ReviewRow, type ReviewStatus } from "@/components/exam/review-model";

const breakdownOrder: ReviewStatus[] = ["correct", "wrong", "blank", "ungraded"];
const filterOrder: ReviewStatus[] = ["wrong", "correct", "blank", "ungraded"];

export function ReviewHeader({ rows, filter, onFilter, expanded, canExpand, onExpand }: {
  rows: ReviewRow[];
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  expanded: boolean;
  canExpand: boolean;
  onExpand: () => void;
}) {
  const counts = reviewCounts(rows);
  const perfect = rows.length > 0 && counts.correct === rows.length;
  const categories = filterOrder.filter((status) => (status !== "blank" && status !== "ungraded") || counts[status] > 0);
  const filters = perfect ? [] : categories;

  return (
    <div className="relative z-[2] shrink-0 rounded-xl border border-line bg-panel px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium tabular-nums">
        {breakdownOrder.filter((status) => status !== "ungraded" || counts.ungraded > 0).map((status) => (
          <span key={status} data-review-tone={status} className="review-count">{reviewStatusLabels[status]}: {counts[status]}</span>
        ))}
        {perfect ? <span data-review-tone="correct" className="review-tint inline-flex items-center gap-1 rounded-md px-1.5 py-0.5"><Check size={13} aria-hidden="true" /> Đúng hết</span> : null}
      </div>
      {rows.length > 0 ? (
        <div aria-hidden="true" className="my-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-panel-muted">
          {breakdownOrder.filter((status) => counts[status] > 0).map((status) =>
            <span key={status} data-review-tone={status} className="review-bar" style={{ flexGrow: counts[status] }} />,
          )}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div role="group" aria-label="Lọc câu theo kết quả" className="flex flex-wrap gap-1">
          <FilterButton label="Tất cả" count={rows.length} selected={filter === "all"} onClick={() => onFilter("all")} />
          {filters.map((status) =>
            <FilterButton key={status} label={reviewStatusLabels[status]} count={counts[status]} selected={filter === status} onClick={() => onFilter(status)} />,
          )}
        </div>
        {canExpand ? (
          <button type="button" onClick={onExpand} className="min-h-8 rounded-md px-1 text-xs font-semibold text-accent-strong hover:bg-panel-muted">
            {expanded ? "Thu gọn giải thích" : "Mở hết giải thích"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function FilterButton({ label, count, selected, onClick }: { label: string; count: number; selected: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={selected} onClick={onClick}
    className="min-h-8 rounded-md px-2 text-xs font-medium whitespace-nowrap text-ink-soft tabular-nums hover:bg-panel-muted aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent-strong">
    {label} ({count})
  </button>;
}
