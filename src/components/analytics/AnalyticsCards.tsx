import { cn } from "@/lib/utils";

export function MetricCard({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="min-w-0 border-b border-line bg-paper px-3 py-4 sm:px-4">
      <p className="text-sm font-semibold text-ink-soft">{label}</p>
      <p className="mt-1 font-serif text-3xl font-semibold tabular-nums tracking-tight wrap-anywhere">{value}</p>
      {hint ? <p className="mt-2 text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

export function AccuracyBar({ value }: { value: number | null }) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="h-2 rounded-full bg-chart-track">
      <div className="h-full rounded-full bg-chart-fill" style={{ width: `${width}%` }} />
    </div>
  );
}

export function StatusPill({ label }: { label: string }) {
  const tone =
    label === "Mạnh"
      ? "bg-accent-soft text-accent-strong"
      : label === "Ổn"
        ? "bg-info-soft text-info"
        : label === "Cần luyện thêm"
          ? "bg-warning-soft text-warning"
          : label === "Yếu"
            ? "bg-danger-soft text-danger"
            : "bg-panel-muted text-ink-soft";
  return <span className={cn("inline-flex rounded-md px-2 py-1 text-xs font-semibold", tone)}>{label}</span>;
}

export function SimpleDistributionBar({ label, count, max }: { label: string; count: number; max: number }) {
  const width = max > 0 ? Math.round((count / max) * 100) : 0;
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-ink-soft">{count}</span>
      </div>
      <div className="h-2 rounded-full bg-chart-track">
        <div className="h-full rounded-full bg-foreground" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
