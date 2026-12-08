import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { formatMockPoints } from "@/lib/timed-mock/paper";
import type { ContestCardScore } from "@/lib/contest-card-score";

type Action = { label: string; href: string };
type Props = {
  title: string;
  privateContest?: boolean;
  status?: string;
  score?: ContestCardScore | null;
  primary: Action;
  secondary?: Action;
};

export function ContestCard({ title, privateContest, status, score, primary, secondary }: Props) {
  const format = (points: number) => formatMockPoints(points, score?.scale ?? 1);
  const total = score?.total ?? null;
  const max = score?.max ?? null;
  const percent = !score?.note && total !== null && max !== null && max > 0
    ? Math.min(100, Math.max(0, total / max * 100))
    : 0;
  return (
    <article className="surface flex min-w-0 flex-col gap-3 rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {privateContest || status ? (
            <p className="mb-1.5 flex flex-wrap gap-x-2 gap-y-1 text-xs font-medium text-ink-soft">
              {privateContest ? <span className="inline-flex items-center gap-1"><Lock className="size-3" aria-hidden="true" />Riêng tư</span> : null}
              {status ? <span>{status}</span> : null}
            </p>
          ) : null}
          <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">{title}</h3>
        </div>
        <div className="relative grid size-[4.25rem] shrink-0 place-content-center text-center tabular-nums">
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r="31" fill="none" stroke="var(--chart-track)" strokeWidth="3" />
            {percent > 0 ? <circle cx="34" cy="34" r="31" fill="none" stroke="var(--chart-fill)" strokeWidth="3"
              pathLength="100" strokeDasharray={`${percent} 100`} strokeLinecap="round" transform="rotate(-90 34 34)" /> : null}
          </svg>
          {total === null ? (
            <><span className="sr-only">{score?.note ? "Chưa công bố tổng điểm" : "Chưa có điểm"}</span><span aria-hidden="true" className="text-ink-soft">—</span></>
          ) : (
            <p className="flex flex-col leading-tight">
              <span className="text-base font-semibold text-accent-strong">{format(total)}</span>
              {max !== null ? <span className="text-xs text-ink-soft">/ {format(max)}</span> : null}
            </p>
          )}
        </div>
      </div>
      {score?.note ? <p className="text-xs font-semibold text-ink-soft">{score.note}</p> : null}
      {score?.sections.length ? (
        <dl className="grid gap-x-4 gap-y-1 border-t border-line pt-2.5 text-xs text-ink-soft tabular-nums sm:grid-cols-2">
          {score.sections.map(section => (
            <div key={section.label} className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <dt className="min-w-0 [overflow-wrap:anywhere]">{section.label}</dt>
              <dd className="font-medium text-foreground">
                {section.points === null ? "—" : `${format(section.points)} / ${format(section.max)}`}
              </dd>
              {section.note ? <dd className="w-full text-ink-soft">{section.note}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <Link href={primary.href} prefetch={false} className="btn btn-sm btn-primary">
          {primary.label}<ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        {secondary ? <Link href={secondary.href} prefetch={false} className="btn btn-sm btn-secondary">{secondary.label}</Link> : null}
      </div>
    </article>
  );
}
