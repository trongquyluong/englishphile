"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PageIntro } from "@/components/ui/PageIntro";
import { PracticeEntryLink } from "@/components/gym/PracticeEntryLink";
import { practiceDifficulties } from "@/lib/gym/catalog";
import {
  filterWritingRows, writingCatalogHref, writingFormatLabels, writingFormatsByLevel,
  writingPromptHref, writingRowStatus, writingStatusLabels, readWritingFilters, type WritingCatalogRow,
} from "@/lib/gym/writing-catalog";
import { getSafeSessionStorage, loadWritingDraft } from "@/lib/writing-draft";

type Filters = ReturnType<typeof readWritingFilters>;

export function GymWritingCatalog({ rows, initial, signedIn, rewriteCount }: {
  rows: WritingCatalogRow[];
  initial: Filters;
  signedIn: boolean;
  rewriteCount: number;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState(initial);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, number>>(() => new Map());

  useEffect(() => {
    function refreshDrafts() {
      const storage = getSafeSessionStorage(window);
      const drafts = new Map<string, number>();
      for (const row of rows) {
        const draft = loadWritingDraft(storage, row.progress?.draftKey ?? null);
        if (draft) drafts.set(row.slug, draft.timestamp);
      }
      setDrafts(drafts);
    }
    refreshDrafts();
    window.addEventListener("pageshow", refreshDrafts);
    return () => window.removeEventListener("pageshow", refreshDrafts);
  }, [rows]);

  const matches = useMemo(() => filterWritingRows(rows, { ...filters, format: "all" }, drafts), [rows, filters, drafts]);
  const visible = filters.format === "all" ? matches : matches.filter(row => row.format === filters.format);
  const formats = ["all", ...writingFormatsByLevel[filters.level]] as const;
  const rewriteHref = `/gym/writing?level=${filters.level}&format=transformation`;

  function update(next: Filters, replace = false) {
    setFilters(next);
    const href = writingCatalogHref(next);
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }

  useEffect(() => {
    function sync() {
      const params = new URLSearchParams(window.location.search);
      setFilters(readWritingFilters({ level: params.get("level") ?? undefined, format: params.get("format") ?? undefined,
        q: params.get("q") ?? undefined, difficulty: params.get("difficulty") ?? undefined, status: params.get("status") ?? undefined }));
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  return <section className="mx-auto grid w-full min-w-0 max-w-6xl gap-6">
    <PageIntro title="Luyện viết" description="Chọn đề theo cấp học, luyện viết và xem nhận xét cho từng lượt nộp."
      before={<Link href="/gym" className="min-h-11 content-center text-sm font-semibold text-accent-strong hover:underline">Về Gym</Link>}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Cấp học" className="flex gap-2">
          {(["THCS", "THPT"] as const).map(level => <button key={level} type="button" aria-pressed={filters.level === level}
            className={filters.level === level ? "btn btn-primary" : "btn btn-secondary"}
            onClick={() => update({ ...filters, level, format: "all" })}>{level}</button>)}
        </nav>
        {signedIn ? <Link href="/gym/writing/history" prefetch={false}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">Bài viết đã lưu</Link> : null}
      </div>
    </PageIntro>

    <div role="group" aria-label="Dạng bài" className="flex flex-wrap gap-x-1 gap-y-1 border-b border-line">
      {formats.map(format => <button type="button" key={format} aria-pressed={format === filters.format}
        className={`min-h-11 border-b-2 px-3 text-left text-sm transition-colors motion-reduce:transition-none ${format === filters.format
          ? "border-accent font-semibold text-accent-strong" : "border-transparent text-ink-soft hover:text-foreground"}`}
        onClick={() => update({ ...filters, format })}>
        {format === "all" ? "Tất cả" : writingFormatLabels[format]} <span className="tabular-nums">({format === "all" ? matches.length
          : matches.filter(row => row.format === format).length})</span>
      </button>)}
    </div>

    <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto_auto] lg:items-end">
      <label className="col-span-2 grid min-w-0 gap-1 text-sm font-medium lg:col-span-1">Tìm đề
        <input type="search" className="field min-h-11 w-full min-w-0 text-base" value={filters.query} maxLength={120}
          placeholder="Tên đề, chủ đề hoặc nguồn đề" onChange={event => update({ ...filters, query: event.target.value }, true)} />
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">Độ khó
        <select className="field min-h-11 w-full min-w-0 text-base" value={filters.difficulty}
          onChange={event => update({ ...filters, difficulty: event.target.value as Filters["difficulty"] })}>
          <option value="">Tất cả</option>
          {Object.entries(practiceDifficulties).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-medium">Trạng thái
        <select className="field min-h-11 w-full min-w-0 text-base" value={filters.status}
          onChange={event => update({ ...filters, status: event.target.value as Filters["status"] })}>
          <option value="">Tất cả</option>
          {Object.entries(writingStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button type="button" className="btn btn-secondary col-span-2 min-h-11 lg:col-span-1" disabled={!visible.length} onClick={() => {
        const row = visible[Math.floor(Math.random() * visible.length)];
        if (row) router.push(writingPromptHref(row.slug));
      }}><Shuffle className="size-4 shrink-0" aria-hidden="true" /> Chọn ngẫu nhiên 1 đề</button>
    </div>

    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p role="status" className="text-sm tabular-nums text-ink-soft">{visible.length} đề {filters.level}</p>
        {rewriteCount > 0 ? <Link href={rewriteHref} className="min-h-11 content-center text-sm font-semibold text-accent-strong hover:underline">Luyện viết lại câu</Link> : null}
      </div>
      {visible.length ? <ul className="ruled-list min-w-0 bg-panel">
        {visible.map(row => <li key={row.slug} className="grid min-w-0 gap-2 px-3 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="min-w-0 text-base font-semibold wrap-anywhere">
              <PracticeEntryLink href={writingPromptHref(row.slug)} className="text-accent-strong hover:underline">
                {row.title}
              </PracticeEntryLink>
            </h2>
            <span className="text-xs tabular-nums text-ink-soft">Đề {row.level} {row.number}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span>{writingFormatLabels[row.format]}</span>
            <span>{row.target}</span>
            <span>{practiceDifficulties[row.difficulty]}</span>
            {row.format === "essay" && row.essayType !== "Other" ? <span lang="en" className="rounded border border-line px-1.5">{row.essayType}</span> : null}
            {row.examOrigin ? <span className="rounded bg-panel-muted px-1.5 wrap-anywhere">{row.examOrigin}</span> : null}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm tabular-nums text-ink-soft">
            <span>{writingStatusLabels[writingRowStatus(row, drafts.get(row.slug))]}</span>
            {row.progress?.latestScore ? <span>Gần nhất {row.progress.latestScore}</span> : null}
            {row.progress?.bestScore ? <span>Cao nhất {row.progress.bestScore}</span> : null}
            {row.progress?.reviewHref ? <Link href={row.progress.reviewHref} prefetch={false} className="min-h-8 content-center font-semibold text-accent-strong hover:underline">Xem lượt gần nhất</Link> : null}
          </div>
        </li>)}
      </ul> : <div className="empty-note grid gap-2">
        <p>Không có đề phù hợp với bộ lọc.</p>
        <button type="button" className="btn btn-secondary justify-self-start" onClick={() => update({
          level: filters.level, format: "all", query: "", difficulty: "", status: "",
        })}>Xóa bộ lọc</button>
      </div>}
    </div>
  </section>;
}
