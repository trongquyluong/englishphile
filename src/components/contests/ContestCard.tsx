import Link from "next/link";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { formatMockPoints } from "@/lib/timed-mock/points";
import type { ContestCardScore } from "@/lib/contest-card-score";
import type { ContestStructure, ExamKind } from "@/lib/contest-catalog-filter";

type Action = { label: string; href: string };
export type ContestCardProps = {
  title: string;
  displayTitle?: string;
  examKind?: ExamKind;
  session?: string | null;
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

export function ContestCard({ title, displayTitle = title, examKind, session, structure, detailsHref, durationMinutes,
  privateContest, status, score, primary, secondary, headingLevel: Heading = "h3", onNavigate }: ContestCardProps) {
  const format = (points: number) => formatMockPoints(points, score?.scale ?? 1);
  const total = score?.total ?? null;
  const max = score?.max ?? null;
  const badge = examKind === "CHUYEN" ? "Chuyên" : examKind === "HSG" ? "HSG" : null;
  const metadata: { key: string; label: ReactNode }[] = [];
  if (session) metadata.push({ key: "session", label: session.replace("-", "–") });
  if (durationMinutes) metadata.push({ key: "duration", label: <>{durationMinutes}&nbsp;phút</> });
  if (structure?.questionCount) metadata.push({ key: "count", label: <>{structure.questionCount}&nbsp;câu</> });
  if (structure?.excludedListening) metadata.push({ key: "listening", label: "Lược Nghe" });
  if (structure?.hasWriting) metadata.push({ key: "scoring", label: "Có Writing" });
  if (structure?.autoScored) metadata.push({ key: "scoring", label: "100% tự động" });
  if (privateContest) metadata.push({ key: "private", label: <><Lock className="size-3.5" aria-hidden="true" />Riêng tư</> });
  if (status) metadata.push({ key: "status", label: status });

  return (
    <article className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-3 py-3.5 sm:px-5 sm:py-4 lg:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)_minmax(10rem,auto)] lg:gap-x-6">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <Heading aria-label={title} className="font-serif text-lg leading-snug font-semibold wrap-anywhere sm:text-xl">
          {badge ? <span aria-hidden="true" className={`mr-2 inline-block rounded-full px-2 py-0.5 align-middle font-sans text-xs font-semibold ${
            examKind === "CHUYEN" ? "bg-accent-soft text-accent-strong" : "bg-warning-soft text-warning"
          }`}>{badge}</span> : null}
          {detailsHref ? <Link href={detailsHref} aria-label={title} prefetch={false} onNavigate={onNavigate}
            className="hover:text-accent-strong hover:underline">{displayTitle}</Link> : displayTitle}
        </Heading>
        {metadata.length ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-soft tabular-nums sm:text-sm">
            {metadata.map(({ key, label }, index) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                {index > 0 ? <span aria-hidden="true">·</span> : null}
                {label}
              </span>
            ))}
          </p>
        ) : null}
      </div>

      <div className={`min-w-0 text-sm text-ink-soft tabular-nums lg:col-span-1 lg:text-right ${
        score?.note || score?.sections.length ? "col-span-2" : "self-center lg:self-start"
      }`}>
        {total === null ? (
          <p>{score?.note ? "Chưa công bố tổng điểm" : <><span className="sr-only">Chưa có điểm</span><span aria-hidden="true" className="opacity-70">—</span></>}</p>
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
      <div className={`flex min-w-0 flex-wrap items-center gap-2 lg:col-span-1 lg:justify-end ${score?.note || score?.sections.length ? "col-span-2" : ""}`}>
        <Link href={primary.href} prefetch={false} onNavigate={onNavigate} className="btn btn-sm btn-secondary whitespace-nowrap">{primary.label}</Link>
        {secondary ? <Link href={secondary.href} prefetch={false} onNavigate={onNavigate} className="btn btn-sm btn-ghost whitespace-nowrap">{secondary.label}</Link> : null}
      </div>
    </article>
  );
}
