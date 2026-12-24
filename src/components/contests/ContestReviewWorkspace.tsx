"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ContestReviewSection } from "@/lib/contest-review-presentation";
import type { LearnerContestResult } from "@/lib/dto/contest-attempt";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function ContestReviewWorkspace({
  title, slug, attemptId, score, total, timeSpent, submittedAt, status, sections, breakdown, canRetry, leaderboard, badge,
}: {
  title: string;
  slug: string;
  attemptId: string;
  score: number;
  total: number;
  timeSpent?: number | null;
  submittedAt?: string;
  status: string;
  sections: ContestReviewSection[];
  breakdown: LearnerContestResult["sectionBreakdown"];
  canRetry: boolean;
  leaderboard: boolean;
  badge?: ReactNode;
}) {
  const [selected, setSelected] = useState(sections[0]?.id);
  const section = sections.find((item) => item.id === selected) ?? sections[0];
  const basePath = `/contests/${encodeURIComponent(slug)}`;

  return (
    <ExamShell title={title} exitHref="/contests" exitLabel="Về Contests" answered={0} total={total} confirmExit={false}
      result={{ score, total }}
      timer={timeSpent != null ? (
        <span title="Thời gian làm bài" className="shrink-0 rounded-md bg-panel-muted px-1 py-0.5 text-xs font-semibold text-ink-soft tabular-nums">
          <span className="sr-only">Thời gian làm bài </span>{formatElapsed(timeSpent)}
        </span>
      ) : null}
      action={canRetry ? <Link href={basePath} className="exam-submit btn btn-secondary">Làm lại</Link> : null}>
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-line px-3 py-1.5 text-xs sm:px-4">
        {sections.length > 1 ? (
          <label className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
            <span className="shrink-0">Phần thi</span>
            <select value={section?.id ?? ""} onChange={(event) => setSelected(event.target.value)} className="field min-h-9 min-w-0 max-w-full">
              {sections.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.result.score}/{item.result.total}</option>)}
            </select>
          </label>
        ) : <span className="min-w-0 truncate font-semibold text-ink-soft">{section?.title ?? status}</span>}
        <div className="flex shrink-0 items-center gap-2">
          {breakdown.length > 0 || submittedAt ? (
            <details className="relative">
              <summary className="flex min-h-9 cursor-pointer items-center rounded-md px-1 font-semibold text-accent-strong hover:bg-panel-muted">{breakdown.length ? "Điểm từng phần" : "Thông tin lượt làm"}</summary>
              <div className="absolute top-full right-0 z-20 w-52 max-w-[80vw] rounded-lg border border-line bg-panel p-2 shadow-(--shadow-float)">
                <p className="mb-1 font-semibold text-ink-soft">{status}</p>
                {submittedAt ? <p className="mb-2 text-ink-soft">Nộp lúc {submittedAt}</p> : null}
                <ul aria-label="Điểm từng phần" className="max-h-48 space-y-1 overflow-y-auto">
                  {breakdown.map((item) => (
                    <li key={item.section} className="flex items-baseline justify-between gap-2 border-t border-line pt-1">
                      <span>{item.section}{item.needsReview ? ` · ${item.needsReview} câu chưa tính điểm` : ""}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{item.score}/{item.total}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          ) : <span>{status}</span>}
          {badge}
          {leaderboard ? <Link href={`${basePath}/leaderboard`} className="rounded-md px-1 py-2 font-semibold text-accent-strong hover:bg-panel-muted">Bảng xếp hạng</Link> : null}
        </div>
      </div>
      {section ? (
        <QuestionWorkspace key={section.id} questions={section.questions} answers={{}} passages={section.passages} review={section.result}
          highlightScope={`contest-${attemptId}-${section.id}`} />
      ) : <p className="p-4 text-sm text-ink-soft">Lượt làm này chưa có dữ liệu câu hỏi.</p>}
    </ExamShell>
  );
}
