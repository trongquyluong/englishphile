import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { ContestPersonalBestBadge } from "@/components/mastery/ContestPersonalBestBadge";
import type { ContestPersonalBest } from "@/lib/mastery/logic";
import { categoryLabels, formatMockPoints, formatMockWritingPoints, mockListeningCoverageLabel, mockQuestionCoverageLabel, type MockPracticeCoverage } from "@/lib/timed-mock/paper";
import type { MockResult as Result } from "@/lib/timed-mock/scoring";
import type { MockState } from "@/lib/timed-mock/service";
import { pendingNotes } from "./mock-writing-status";
import styles from "./mock-desk.module.css";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function MockResult({ result, personalBest, writing, grading, href, busy, onGrade, onRefresh, onStart, onRegrade, scoreScale, excludedListening, durationMinutes, practice, originalPoints }: {
  result: Result;
  personalBest?: ContestPersonalBest | null;
  writing: MockState["writing"];
  grading: boolean;
  href: string;
  busy: boolean;
  scoreScale: number;
  excludedListening: boolean;
  durationMinutes: number;
  practice?: MockPracticeCoverage;
  originalPoints?: number;
  onGrade: () => void;
  onRefresh: () => void;
  onStart: () => void;
  onRegrade?: () => void;
}) {
  const pointsText = (score: number) => formatMockPoints(score, scoreScale);
  const earned = result.sections.reduce((sum, section) => sum + section.points, 0);
  const final = result.total !== null;
  const countsCorrectAnswers = practice && !practice.hasNoListening && !("omissions" in practice);
  const practiceScoring = practice && "practiceScoring" in practice ? practice.practiceScoring : undefined;
  const writingPoints = (score: number) => formatMockWritingPoints(score, scoreScale);
  const missingPoints = writing.reduce((sum, task) => sum + (task.points === null ? task.max : 0), 0);

  return <section aria-labelledby="mock-result-title" className="grid gap-4">
    <div className={styles.resultHero}>
      <h2 id="mock-result-title" className="section-title mb-3">Kết quả thi thử</h2>
      {practice ? <p className="mb-3 text-sm text-ink-soft">
        {durationMinutes} phút · {mockQuestionCoverageLabel(practice)} · {mockListeningCoverageLabel(practice)}
      </p> : excludedListening ? <p className="mb-3 text-sm text-ink-soft">
        Lược phần Nghe · {durationMinutes} phút · tối đa {pointsText(result.max)} điểm
      </p> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">{practiceScoring ? (final ? "Điểm luyện" : "Điểm luyện sơ bộ")
            : countsCorrectAnswers && final ? "Điểm luyện · Số câu đúng / số câu được chấm" : final ? "Tổng điểm" : "Điểm sơ bộ"}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 tabular-nums">
            <span className="font-serif text-5xl font-semibold tracking-tight text-accent-strong sm:text-6xl">{pointsText(result.total ?? earned)}</span>
            {final ? <>
              <span className="text-xl text-ink-soft">/ {pointsText(result.max)}</span>
              <span className="border-l border-line-strong pl-3 text-xl font-semibold text-accent">{number.format(result.total! / result.max * 100)}%</span>
              <ContestPersonalBestBadge record={personalBest} />
            </> : <span className="text-ink-soft">điểm</span>}
          </p>
          {originalPoints && originalPoints !== result.max / scoreScale
            ? <p className="mt-2 text-sm text-ink-soft">Thang điểm đề gốc /{number.format(originalPoints)}</p> : null}
          {practiceScoring ? <div className="mt-2 text-sm text-ink-soft">
            <p>{practiceScoring.scopeNote}</p>
            <p>{practiceScoring.basis}</p>
          </div> : null}
          {!final && !result.pending ? <p className="mt-2 text-sm text-ink-soft">Phần Nghe đang tạm ẩn.</p> : null}
        </div>
        <Link href={href} prefetch={false} className={styles.primary}>Xem lại bài <ArrowUpRight size={16} /></Link>
      </div>
    </div>

    {result.pending ? <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-warning-soft p-4">
      <div>
        <p className="font-semibold text-warning">Chờ chấm phần Viết</p>
        <p className="mt-1 text-sm text-foreground">
          {grading || busy ? "Đang xử lý bài viết đã nộp." : pendingNotes[result.pending]}
          {missingPoints ? ` Còn chờ phần bài viết có tối đa ${writingPoints(missingPoints)} điểm.` : null}
        </p>
      </div>
      {grading ? <button type="button" className={styles.secondary} disabled={busy} onClick={onRefresh}>Cập nhật kết quả</button>
        : result.pending !== "selection" ? <button type="button" className={styles.secondary} disabled={busy} onClick={onGrade}>
          {busy ? "Đang chấm…" : result.pending === "waiting" ? "Chấm phần Viết" : "Thử chấm lại"}
        </button> : null}
    </div> : null}

    <div className={styles.resultGrid}>
      <section className="min-w-0 border-t border-line bg-panel p-4 sm:p-5">
        <h3 className="font-semibold">Điểm theo phần</h3>
        <ul className="mt-3 divide-y divide-line">
          {result.sections.map(section => <li key={section.category}>
            <Link href={`${href}?group=${section.category}`} prefetch={false}
              className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded px-1 py-3 hover:bg-background">
              <span className="text-sm font-medium">{categoryLabels[section.category]}</span>
              <span className="text-sm font-semibold tabular-nums">{pointsText(section.points)} / {pointsText(section.max)}</span>
              <progress aria-hidden="true" value={section.points} max={section.max}
                className={`${styles.scoreMeter} col-span-2`} />
            </Link>
          </li>)}
        </ul>
      </section>
      {writing.length ? <section className="min-w-0 border-t border-line bg-panel p-4 sm:p-5">
        <h3 className="font-semibold">Chi tiết phần Viết</h3>
        <p className="mt-1 text-sm text-ink-soft">{scoreScale === 10 ? "Bài tự luận được AI chấm theo Rubric Englishphile." : "Hai bài viết được AI chấm theo barem thi thử."}</p>
        {writing.map(task => {
          const description = task.summary ?? (task.status === "graded" ? "Lượt này chưa có nhận xét chi tiết."
            : task.status === "blank" ? "Bỏ trống." : task.status === "selection" ? "Thiếu lựa chọn đề." : "Chờ chấm.");
          return <article key={task.id} className="mt-3 border-t border-line py-3">
            <h4 className="text-sm font-semibold">
              {task.title} · {task.points === null ? "Chưa có điểm" : `${writingPoints(task.points)} / ${writingPoints(task.max)}`}
            </h4>
            {task.status === "graded" ? <p className="mt-1 text-xs text-ink-soft">Đã chấm AI</p> : null}
            <p className="mt-2 break-words text-sm">{description}</p>
            {task.criteria.length ? <details className="mt-2 text-sm">
              <summary className="cursor-pointer">Điểm theo tiêu chí</summary>
              <dl className="mt-2 space-y-2 text-xs text-ink-soft">
                {task.criteria.map(criterion => <div key={criterion.id} className="flex justify-between gap-3">
                  <dt>{criterion.label}</dt><dd className="shrink-0 tabular-nums">{writingPoints(criterion.score)} / {writingPoints(criterion.max)}</dd>
                </div>)}
              </dl>
            </details> : null}
            <Link href={`${href}?task=${encodeURIComponent(task.id)}`} aria-label={`Xem nhận xét bài viết · ${task.title}`}
              prefetch={false} className={`${styles.secondary} mt-3`}>Xem nhận xét bài viết <ArrowUpRight size={16} /></Link>
          </article>;
        })}
      </section> : null}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={styles.secondary} disabled={busy} onClick={onStart}>Bắt đầu lượt mới</button>
      {final && onRegrade && writing.some(task => task.status === "graded") ?
        <button type="button" className={styles.secondary} disabled={busy} onClick={onRegrade}>
          {busy ? "Đang chấm lại…" : "Chấm lại phần Viết"}
        </button> : null}
    </div>
  </section>;
}
