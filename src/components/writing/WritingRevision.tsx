"use client";

import { useMemo, useState } from "react";
import { computeRevisionDelta, computeWordDiff, type RevisionScore } from "@/lib/writing/text-diff";
import type { WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

export function PreviousWritingFeedback({ issues, upgrades }: { issues: string[]; upgrades?: WritingUpgrades }) {
  const terms = upgrades?.suggestions.flatMap(item => item.items).slice(0, 5) ?? [];
  return <details className="min-w-0 rounded-xl border border-line bg-panel p-3 sm:p-4">
    <summary className="min-h-11 cursor-pointer content-center font-semibold">Cần cải thiện từ bản trước</summary>
    {issues.length ? <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft wrap-anywhere">
      {issues.slice(0, 3).map((issue, index) => <li key={index}>{issue}</li>)}
    </ul> : <p className="text-sm text-ink-soft">Bạn có thể đối chiếu nhận xét trong bản trước.</p>}
    {terms.length ? <p className="mt-2 text-sm text-ink-soft">Cụm từ gợi ý{" "}
      <span lang="en" className="font-medium text-foreground">{terms.map(term => term.term).join(", ")}</span>
    </p> : null}
  </details>;
}

export function WritingRevisionComparison({ before, after }: { before: RevisionScore; after: RevisionScore }) {
  const [showDiff, setShowDiff] = useState(true);
  const delta = computeRevisionDelta(before, after);
  const diff = useMemo(() => computeWordDiff(before.essayText, after.essayText), [before.essayText, after.essayText]);
  return <section aria-label="So sánh trước và sau" className="grid min-w-0 gap-4 rounded-xl border border-line bg-panel p-3 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="section-title">So sánh trước và sau</h2>
      {delta.totalScoreDelta !== null ? <p className={"rounded-md px-2 py-1 text-sm font-semibold tabular-nums " +
        (delta.totalScoreDelta > 0 ? "bg-success-soft text-success" : delta.totalScoreDelta < 0 ? "bg-danger-soft text-danger" : "bg-panel-muted text-ink-soft")}>
        {signed.format(delta.totalScoreDelta)} điểm
      </p> : null}
    </div>
    {delta.totalScoreDelta === null ? <p className="text-sm text-ink-soft">Hai lượt dùng thang điểm khác nhau.</p> : null}
    <table className="w-full table-fixed text-sm">
      <thead className="border-b border-line text-ink-soft">
        <tr><th scope="col" className="w-2/5 py-2 text-left">Tiêu chí</th><th scope="col" className="text-right">Trước</th>
          <th scope="col" className="pr-2 text-right">Sau</th><th scope="col" className="text-right">Thay đổi</th></tr>
      </thead>
      <tbody className="divide-y divide-line tabular-nums">
        <tr><th scope="row" className="py-2 text-left font-semibold">Điểm tổng</th>
          <td className="text-right">{number.format(before.totalScore)}</td>
          <td className="pr-2 text-right">{number.format(after.totalScore)}</td>
          <td className="text-right">{delta.totalScoreDelta === null ? "—" : signed.format(delta.totalScoreDelta)}</td></tr>
        {delta.criteria.map(row => <tr key={row.id}>
          <th scope="row" className="py-2 pr-1 text-left font-medium wrap-anywhere">{row.label}</th>
          <td className="text-right">{number.format(row.before)}</td>
          <td className="pr-2 text-right">{number.format(row.after)}</td>
          <td className="text-right">{signed.format(row.delta)}</td>
        </tr>)}
        <tr><th scope="row" className="py-2 text-left font-medium">Số từ</th>
          <td className="text-right">{number.format(delta.beforeWords)}</td><td className="pr-2 text-right">{number.format(delta.afterWords)}</td>
          <td className="text-right">{signed.format(delta.wordCountDelta)}</td></tr>
      </tbody>
    </table>
    <div role="group" aria-label="Cách xem bài viết" className="flex flex-wrap gap-2">
      <button type="button" className={showDiff ? "btn btn-primary" : "btn btn-secondary"}
        aria-pressed={showDiff} onClick={() => setShowDiff(true)}>Xem đối chiếu</button>
      <button type="button" className={!showDiff ? "btn btn-primary" : "btn btn-secondary"}
        aria-pressed={!showDiff} onClick={() => setShowDiff(false)}>Xem bản mới</button>
    </div>
    {showDiff ? <p className="flex flex-wrap gap-3 text-sm">
      <span className="text-danger line-through">Đã bỏ</span><span className="text-success underline">Đã thêm</span>
    </p> : null}
    <div lang="en" className="min-w-0 rounded-lg bg-panel-muted p-3 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere sm:p-4">
      {showDiff ? diff.map((token, index) => token.type === "added"
        ? <ins key={index} className="bg-success-soft text-success"><span className="sr-only" lang="vi">Đã thêm </span>{token.text}</ins>
        : token.type === "removed" ? <del key={index} className="bg-danger-soft text-danger"><span className="sr-only" lang="vi">Đã bỏ </span>{token.text}</del>
          : <span key={index}>{token.text}</span>) : after.essayText}
    </div>
  </section>;
}
