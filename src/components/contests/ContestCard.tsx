import Link from "next/link";
import { Lock } from "lucide-react";
import { formatMockPoints } from "@/lib/timed-mock/points";
import type { ContestCardScore } from "@/lib/contest-card-score";
import type { ContestStructure, ExamKind } from "@/lib/contest-catalog-filter";

type Action = { label: string; href: string };
export type ContestCardProps = {
  title: string;
  displayTitle?: string;
  examKind?: ExamKind;
  structure?: ContestStructure;
  detailsHref?: string;
  durationMinutes?: number | null;
  privateContest?: boolean;
  status?: string;
  score?: ContestCardScore | null;
  primary: Action;
  secondary?: Action;
  headingLevel?: "h3" | "h4";
  onNavigate?: () => void;
};

export function ContestCard({ title, displayTitle = title, examKind, structure, detailsHref, durationMinutes,
  privateContest, status, score, primary, secondary, headingLevel: Heading = "h3", onNavigate }: ContestCardProps) {
  const format = (points: number) => formatMockPoints(points, score?.scale ?? 1);
  const total = score?.total ?? null;
  const max = score?.max ?? null;
  const badge = examKind === "CHUYEN" ? "Chuyên" : examKind === "HSG" ? "HSG" : null;
  const questionCount = structure?.questionCount ?? 0;
  const hasDuration = (durationMinutes ?? 0) > 0;
  const hasQuestionCount = questionCount > 0;

  return (
    <article className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-3.5 sm:px-5 sm:py-4 lg:grid-cols-[minmax(0,1fr)_auto_14rem] lg:gap-x-6">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <Heading aria-label={title} className="min-w-0 font-serif text-lg leading-snug font-semibold wrap-anywhere sm:text-xl">
            {badge ? <span aria-hidden="true" className={`mr-2 inline-block rounded-full px-2 py-0.5 align-middle font-sans text-xs font-semibold ${
              examKind === "CHUYEN" ? "bg-accent-soft text-accent-strong" : "bg-warning-soft text-warning"
            }`}>{badge}</span> : null}
            {detailsHref ? <Link href={detailsHref} aria-label={title} prefetch={false} onNavigate={onNavigate}
              className="hover:text-accent-strong hover:underline">{displayTitle}</Link> : displayTitle}
          </Heading>
          {privateContest ? <span className="inline-flex items-center gap-1 text-xs text-ink-soft"><Lock className="size-3.5" aria-hidden="true" />Riêng tư</span> : null}
          {status ? <span className="text-xs text-ink-soft">{status}</span> : null}
        </div>
        {hasDuration || hasQuestionCount ? (
          <p className="mt-1 text-xs text-ink-soft tabular-nums sm:text-sm">
            {hasDuration ? <span>{durationMinutes}&nbsp;phút</span> : null}
            {hasDuration && hasQuestionCount ? <span aria-hidden="true">{" · "}</span> : null}
            {hasQuestionCount ? <span>{questionCount}&nbsp;câu</span> : null}
          </p>
        ) : null}
        {score?.sections.length ? (
          <dl className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
            {score.sections.map(section => (
              <div key={section.label} title={section.label} className="flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1.5 rounded-md border border-line/60 bg-panel-muted/60 px-2 py-0.5">
                <dt className="min-w-0 text-ink-soft wrap-anywhere">
                  {section.label === "Từ vựng và ngữ pháp" ? <><span aria-hidden="true">Từ vựng–NP</span><span className="sr-only">{section.label}</span></> : section.label}
                </dt>
                <dd className="font-medium whitespace-nowrap text-foreground">
                  {section.points === null ? <><span className="sr-only">Chưa có điểm</span><span aria-hidden="true">—</span></> : `${format(section.points)}/${format(section.max)}`}
                </dd>
                {section.note ? <dd className="text-ink-soft">{section.note}</dd> : null}
              </div>
            ))}
          </dl>
        ) : null}
        {score?.note ? <p className="mt-1 text-xs text-ink-soft">{score.note}</p> : null}
      </div>

      <p className="text-sm whitespace-nowrap text-ink-soft tabular-nums lg:text-right">
        {total === null ? (
          <><span className="sr-only">{score?.note ? "Chưa công bố tổng điểm" : "Chưa có điểm"}</span><span aria-hidden="true" className="opacity-70">—</span></>
        ) : (
          <><span className="sr-only">Điểm: </span><strong className="text-base text-accent-strong">{format(total)}</strong>
            {max !== null ? <span> / {format(max)}</span> : null}</>
        )}
      </p>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        <Link href={primary.href} prefetch={false} onNavigate={onNavigate} className="btn btn-sm btn-secondary whitespace-nowrap">{primary.label}</Link>
        {secondary ? <Link href={secondary.href} prefetch={false} onNavigate={onNavigate} className="btn btn-sm btn-ghost whitespace-nowrap">{secondary.label}</Link> : null}
      </div>
    </article>
  );
}
