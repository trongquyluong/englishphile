import Link from "next/link";
import { Lock } from "lucide-react";
import { formatMockPoints } from "@/lib/timed-mock/paper";
import type { ContestCardScore } from "@/lib/contest-card-score";

type Action = { label: string; href: string };
type Props = {
  title: string;
  detailsHref?: string;
  durationMinutes?: number | null;
  privateContest?: boolean;
  status?: string;
  score?: ContestCardScore | null;
  primary: Action;
  secondary?: Action;
};

export function ContestCard({ title, detailsHref, durationMinutes, privateContest, status, score, primary, secondary }: Props) {
  const format = (points: number) => formatMockPoints(points, score?.scale ?? 1);
  const total = score?.total ?? null;
  const max = score?.max ?? null;

  return (
    <article className="grid min-w-0 items-start gap-x-6 gap-y-3 px-3 py-4 sm:px-5 sm:py-5 lg:grid-cols-[minmax(0,1fr)_minmax(8rem,auto)_minmax(10rem,auto)]">
      <div className="min-w-0">
        <h3 className="font-serif text-xl leading-snug font-semibold wrap-anywhere sm:text-2xl">
          {detailsHref ? <Link href={detailsHref} className="hover:text-accent-strong hover:underline">{title}</Link> : title}
        </h3>
        {privateContest || status || durationMinutes ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft tabular-nums">
            {durationMinutes ? <span>{durationMinutes}&nbsp;phút</span> : null}
            {privateContest ? <span className="inline-flex items-center gap-1"><Lock className="size-3.5" aria-hidden="true" />Riêng tư</span> : null}
            {status ? <span>{status}</span> : null}
          </p>
        ) : null}
      </div>

      <div className="min-w-0 text-sm text-ink-soft tabular-nums lg:text-right">
        {total === null ? (
          <p>{score?.note ? "Chưa công bố tổng điểm" : "Chưa có điểm"}</p>
        ) : (
          <p><span className="sr-only">Điểm: </span><strong className="text-base text-accent-strong">{format(total)}</strong>
            {max !== null ? <span> / {format(max)}</span> : null}</p>
        )}
        {score?.note ? <p className="mt-1">{score.note}</p> : null}
        {score?.sections.length ? (
          <dl className="mt-2 grid gap-1 text-xs sm:text-sm">
            {score.sections.map(section => (
              <div key={section.label}>
                <dt className="wrap-anywhere">{section.label}</dt>
                <dd className="font-medium text-foreground">
                  {section.points === null ? "—" : format(section.points) + " / " + format(section.max)}
                </dd>
                {section.note ? <dd>{section.note}</dd> : null}
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <Link href={primary.href} prefetch={false} className="btn btn-secondary">{primary.label}</Link>
        {secondary ? <Link href={secondary.href} prefetch={false} className="btn btn-ghost">{secondary.label}</Link> : null}
      </div>
    </article>
  );
}
