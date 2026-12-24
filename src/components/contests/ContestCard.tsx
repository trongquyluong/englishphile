import Link from "next/link";
import { Clock3, ListChecks, Lock } from "lucide-react";
import { formatMockPoints } from "@/lib/timed-mock/points";
import type { ContestCardScore } from "@/lib/contest-card-score";
import type { ContestCatalogEntry, ContestStructure, ExamKind } from "@/lib/contest-catalog-filter";
import styles from "./contest-catalog.module.css";

type Action = { label: string; href: string; intent?: "start" | "resume" };

export type ContestCardProps = {
  title: string;
  displayTitle?: string;
  examKind?: ExamKind;
  structure?: ContestStructure;
  detailsHref?: string;
  durationMinutes?: number | null;
  privateContest?: boolean;
  status?: string;
  progress?: ContestCatalogEntry["progress"];
  score?: ContestCardScore | null;
  primary: Action;
  secondary?: Action;
  headingLevel?: "h3" | "h4";
  onNavigate?: () => void;
};

export function ContestCard({ title, displayTitle = title, examKind, structure, detailsHref, durationMinutes,
  privateContest, status, progress, score, primary, secondary, headingLevel: Heading = "h3", onNavigate }: ContestCardProps) {
  const format = (points: number) => formatMockPoints(points, score?.scale ?? 1);
  const total = score?.total ?? null;
  const max = score?.max ?? null;
  const badge = examKind === "CHUYEN" ? "Chuyên" : examKind === "HSG" ? "HSG" : null;
  const listening = structure?.excludedListening ? "Không có Nghe" : structure?.hasListening ? "Có Nghe" : null;
  const questionCount = structure?.questionCount ?? 0;
  const hasDuration = (durationMinutes ?? 0) > 0;
  const hasQuestionCount = questionCount > 0;

  return (
    <article data-progress={progress ?? undefined} className={styles.row}>
      <div className={styles.details}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <Heading className="min-w-0 font-serif text-lg leading-snug font-semibold wrap-anywhere sm:text-xl">
            {badge ? <span aria-hidden="true" className={`mr-2 inline-block rounded-full px-2 py-0.5 align-middle font-sans text-xs font-semibold ${
              examKind === "CHUYEN" ? "bg-accent-soft text-accent-strong" : "bg-warning-soft text-warning"
            }`}>{badge}</span> : null}
            {detailsHref ? <Link href={detailsHref} aria-label={title} prefetch={false} onNavigate={onNavigate}
              className={styles.title}>{displayTitle}</Link> : displayTitle}
          </Heading>
          {privateContest ? <span className="inline-flex items-center gap-1 text-xs text-ink-soft"><Lock className="size-3.5" aria-hidden="true" />Riêng tư</span> : null}
          {status ? <span className="text-xs text-ink-soft">{status}</span> : null}
        </div>
        {hasDuration || hasQuestionCount || listening ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft tabular-nums sm:text-sm">
            {hasDuration ? <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{durationMinutes}&nbsp;phút</span> : null}
            {hasQuestionCount ? <span className="inline-flex items-center gap-1"><ListChecks className="size-3.5" aria-hidden="true" />{questionCount}&nbsp;câu</span> : null}
            {listening ? <span className="rounded-full bg-panel-muted px-2 py-0.5 text-xs">{listening}</span> : null}
          </p>
        ) : null}
      </div>

      {progress || score ? (
        <div className={styles.outcome}>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs font-medium">
            {progress === "completed" ? <span className="text-success">Đã làm</span> : null}
            {progress === "in_progress" ? <span className="text-warning">Đang làm</span> : null}
            {progress === "todo" ? <span className="hidden text-ink-soft md:inline">Chưa làm</span> : null}
            {total !== null ? (
              <p className="text-xs whitespace-nowrap text-ink-soft tabular-nums">
                <span className="sr-only">Điểm: </span><strong className="text-lg text-foreground">{format(total)}</strong>
                {max !== null ? <span> / {format(max)}</span> : null}
              </p>
            ) : score ? <span className="text-ink-soft">Chưa công bố tổng điểm</span> : null}
          </div>
          {total !== null && max !== null && max > 0 ? (
            <meter aria-hidden="true" className={styles.meter} min={0} max={max} value={Math.min(max, Math.max(0, total))} />
          ) : null}
          {score?.sections.length ? (
            <dl className="mt-2 flex flex-wrap items-start gap-1 text-xs tabular-nums">
              {score.sections.map(section => {
                const earned = section.points !== null && section.points > 0;
                return (
                  <div key={section.label} className={`flex max-w-full flex-wrap items-baseline gap-x-1 rounded-md px-1.5 py-0.5 ${earned ? "bg-accent-soft text-accent-strong" : "bg-panel-muted text-ink-soft"}`}>
                    <dt className="min-w-0 wrap-anywhere">
                      {section.label === "Từ vựng và ngữ pháp" ? <><span aria-hidden="true">Từ vựng–NP</span><span className="sr-only">{section.label}</span></> : section.label}
                    </dt>
                    <dd className={`whitespace-nowrap ${earned ? "font-semibold" : ""}`}>
                      {section.points === null ? <><span className="sr-only">Chưa có điểm</span><span aria-hidden="true">—</span></> : `${format(section.points)}/${format(section.max)}`}
                    </dd>
                    {section.note ? <dd className="basis-full wrap-anywhere">{section.note}</dd> : null}
                  </div>
                );
              })}
            </dl>
          ) : null}
          {score?.note ? <p className="mt-1 text-xs text-ink-soft">{score.note}</p> : null}
        </div>
      ) : null}
      <div className={styles.actions}>
        <Link href={primary.href} prefetch={false} onNavigate={onNavigate} data-intent={primary.intent}
          className={`btn btn-sm ${primary.intent === "resume" ? "btn-primary" : "btn-secondary"} ${styles.action}`}>{primary.label}</Link>
        {secondary ? <Link href={secondary.href} prefetch={false} onNavigate={onNavigate} className={`btn btn-sm btn-ghost ${styles.action}`}>{secondary.label}</Link> : null}
      </div>
    </article>
  );
}
