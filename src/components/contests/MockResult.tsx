import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { categoryLabels, formatMockPoints } from "@/lib/timed-mock/paper";
import type { MockResult as Result, PendingReason } from "@/lib/timed-mock/scoring";
import styles from "./mock-desk.module.css";

const pendingNotes: Record<PendingReason, string> = {
  waiting: "Bài viết đã lưu và đang chờ gửi chấm.",
  provider: "Dịch vụ chấm tạm thời gián đoạn. Bài viết đã được lưu.",
  quota: "Đã hết lượt chấm khả dụng. Bạn có thể thử lại sau.",
  unconfigured: "Dịch vụ chấm hiện chưa mở. Bài viết đã được lưu.",
  selection: "Bài tự luận có nội dung nhưng thiếu lựa chọn đề.",
};

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function MockResult({ result, href, busy, onGrade, onStart, scoreScale, excludedListening, durationMinutes }: {
  result: Result;
  href: string;
  busy: boolean;
  scoreScale: number;
  excludedListening: boolean;
  durationMinutes: number;
  onGrade: () => void;
  onStart: () => void;
}) {
  const pointsText = (score: number) => formatMockPoints(score, scoreScale);
  const earned = result.sections.reduce((sum, section) => sum + section.points, 0);
  const final = result.total !== null;

  return <section aria-labelledby="mock-result-title" className="grid gap-4">
    <div className={styles.resultHero}>
      <h2 id="mock-result-title" className="mb-3 text-lg font-semibold">Kết quả thi thử</h2>
      {excludedListening ? <p className="mb-3 text-sm text-ink-soft">
        Lược phần Nghe · {durationMinutes} phút · tối đa {pointsText(result.max)} điểm
      </p> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">{final ? "Tổng điểm" : "Điểm đã có"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 tabular-nums">
            <span className="text-4xl font-semibold tracking-tight text-accent-strong sm:text-6xl">{pointsText(result.total ?? earned)}</span>
            {final ? <>
              <span className="text-xl text-ink-soft">/ {pointsText(result.max)}</span>
              <span className="border-l border-line-strong pl-3 text-xl font-semibold text-accent">{number.format(result.total! / result.max * 100)}%</span>
            </> : <span className="text-ink-soft">điểm</span>}
          </p>
          {!final && !result.pending ? <p className="mt-2 text-sm text-ink-soft">Phần Nghe đang tạm ẩn.</p> : null}
        </div>
        <Link href={href} prefetch={false} className={styles.primary}>Xem lại bài <ArrowUpRight size={16} /></Link>
      </div>
    </div>

    {result.pending ? <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-warning-soft p-4">
      <div>
        <p className="font-semibold text-warning">Chờ chấm phần Viết</p>
        <p className="mt-1 text-sm text-foreground">{pendingNotes[result.pending]}</p>
      </div>
      {result.pending !== "selection" ? <button type="button" className={styles.secondary} disabled={busy} onClick={onGrade}>
        {busy ? "Đang chấm…" : "Chấm phần Viết"}
      </button> : null}
    </div> : null}

    <div className={styles.resultGrid}>
      <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
        <h3 className="font-semibold">Điểm theo phần</h3>
        <ul className="mt-3 divide-y divide-line">
          {result.sections.map(section => <li key={section.category}>
            <Link href={`${href}?group=${section.category}`} prefetch={false}
              aria-label={`Xem lại phần ${categoryLabels[section.category]}`}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded px-1 py-3 hover:bg-background">
              <span className="text-sm font-medium">{categoryLabels[section.category]}</span>
              <span className="text-sm font-semibold tabular-nums">{pointsText(section.points)} / {pointsText(section.max)}</span>
              <progress aria-label={categoryLabels[section.category]} value={section.points} max={section.max}
                className="col-span-2 h-1.5 w-full overflow-hidden rounded-full accent-accent" />
            </Link>
          </li>)}
        </ul>
      </section>
      <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
        <h3 className="font-semibold">Chi tiết phần Viết</h3>
        <p className="mt-1 text-sm text-ink-soft">{scoreScale === 10 ? "Bài tự luận được AI chấm theo Rubric Englishphile." : "Hai bài viết được AI chấm theo barem thi thử."}</p>
        {result.writing.length ? result.writing.map(grade => {
          const max = grade.criteria.reduce((sum, criterion) => sum + criterion.max, 0);
          const points = grade.criteria.reduce((sum, criterion) => sum + criterion.score, 0);
          return <details key={grade.id} open className="mt-3 rounded-lg border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              {max === 20 ? "Lá thư" : "Bài tự luận"} · {pointsText(points)} / {pointsText(max)}
            </summary>
            <dl className="mt-2 space-y-2 text-xs text-ink-soft">
              {grade.criteria.map(criterion => <div key={criterion.id} className="flex justify-between gap-3">
                <dt>{criterion.label}</dt><dd className="shrink-0 tabular-nums">{pointsText(criterion.score)} / {pointsText(criterion.max)}</dd>
              </div>)}
            </dl>
          </details>;
        }) : <p className="mt-3 text-sm text-ink-soft">{result.pending ? "Điểm từng bài sẽ hiện sau khi chấm." : "Lượt thi này chưa có điểm AI cho bài viết."}</p>}
      </section>
    </div>
    <button type="button" className={`${styles.secondary} justify-self-start`} disabled={busy} onClick={onStart}>Bắt đầu lượt mới</button>
  </section>;
}
