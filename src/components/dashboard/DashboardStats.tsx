type Stat = {
  label: string;
  value: string | number;
  hint?: string;
};

export function DashboardStats({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 border-y border-line bg-paper sm:grid-cols-3 lg:grid-cols-5">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 border-b border-line px-3 py-4 sm:px-4">
          <dt className="text-sm font-medium text-ink-soft">{stat.label}</dt>
          <dd className="mt-1 font-serif text-3xl leading-tight font-semibold tabular-nums wrap-anywhere">{stat.value}</dd>
          {stat.hint ? <dd className="mt-1 text-xs text-ink-soft">{stat.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
