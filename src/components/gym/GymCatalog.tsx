"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { type ReactNode, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  catalogGroups, catalogHref, catalogStatuses, schoolLevels,
  type CatalogFilter, type CatalogPage, type CatalogSelection, type CatalogStatus, type PracticeFormat, type ListeningGenre, type SchoolLevel,
} from "@/lib/gym/catalog";
import { PageIntro } from "@/components/ui/PageIntro";
import { PracticeEntryLink } from "./PracticeEntryLink";
import { GymRowAction } from "./GymRowAction";

const quantity = new Intl.NumberFormat("vi-VN");

export function GymCatalog({ title, base, catalog, shortcut, showGenres = false, showProgress = false, embedded = false }: {
  title: string;
  base: string;
  catalog: CatalogPage;
  shortcut?: ReactNode;
  showGenres?: boolean;
  showProgress?: boolean;
  embedded?: boolean;
}) {
  const { counts, selected, pendingFilters } = catalog;
  const router = useRouter();
  const committed = selected?.filters ?? pendingFilters;
  const [selection, showSelection] = useOptimistic(committed);
  const [filtering, startFiltering] = useTransition();
  const latestSelection = useRef(committed);
  const resultsStatus = useRef<HTMLParagraphElement>(null);
  const [focusedFilter, setFocusedFilter] = useState<string | null>(null);

  useEffect(() => {
    if (!filtering) latestSelection.current = committed;
  }, [committed, filtering]);

  function updateFilters(next: CatalogSelection) {
    if (embedded) next = { ...next, format: ["transformation"] };
    latestSelection.current = next;
    startFiltering(() => {
      showSelection(next);
      router.push(catalogHref(base, next), { scroll: false });
    });
  }

  function toggleFilter(key: CatalogFilter, value: string) {
    const current = latestSelection.current;
    if (!current) return;
    const values = current[key].includes(value) ? current[key].filter(item => item !== value) : [...current[key], value];
    updateFilters({ ...current, [key]: values, page: 1 });
  }
  const groups = catalogGroups.filter(group => group.key !== "genre" || showGenres);
  const visibleGroups = embedded ? groups.filter(group => group.key !== "format") : groups;
  const canClear = selection && (selection.query || selection.status || visibleGroups.some(({ key }) => selection[key].length));
  const randomHref = selected && catalogHref(base, { ...selected.filters, page: 1 }) + "&random=1";

  return (
    <div data-seasonal-page className="mx-auto grid w-full min-w-0 max-w-6xl gap-5">
      {!embedded ? <PageIntro title={title} description={<span className="tabular-nums">{quantity.format(counts.THCS + counts.THPT)} bài khả dụng</span>}
        before={<Link href="/gym" prefetch={false} className="min-h-11 content-center text-sm font-semibold text-accent-strong hover:underline">Về Gym</Link>}>
        <nav aria-label="Cấp học" className="flex flex-wrap gap-2">
          {(Object.keys(schoolLevels) as SchoolLevel[]).map(level => (
            <Link key={level} prefetch={false} scroll={false} href={catalogHref(base, { ...selection, level, page: selected?.filters.level === level ? selected.page : 1 })}
              aria-current={selected?.filters.level === level ? "true" : undefined}
              className={selected?.filters.level === level ? "btn btn-primary" : "btn btn-secondary"}>
              {level} · {quantity.format(counts[level])} bài
            </Link>
          ))}
        </nav>
        {shortcut ? <div className="mt-2">{shortcut}</div> : null}
      </PageIntro> : null}

      {selected && selection ? (
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(13rem,0.3fr)_minmax(0,1fr)] lg:gap-7">
          <section aria-label="Bộ lọc bài luyện" className="index-filter grid gap-4">
            {showProgress ? <div className="grid gap-4">
              <form role="search" className="grid gap-2" onSubmit={event => {
                event.preventDefault();
                const current = latestSelection.current;
                if (!current) return;
                const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
                updateFilters({ ...current, query, page: 1 });
              }}>
                <label htmlFor="gym-search" className="text-sm font-semibold">Tìm bài luyện</label>
                <input key={selection.query} id="gym-search" name="q" type="search" maxLength={120} defaultValue={selection.query}
                  className="field min-h-11 w-full min-w-0 px-3 text-base" />
                <button type="submit" className="btn btn-secondary justify-self-start">Tìm bài</button>
              </form>
              <label className="grid gap-2 text-sm font-semibold">Trạng thái
                <select className="field min-h-11 w-full min-w-0 px-3 text-base font-normal" value={selection.status ?? ""}
                  onChange={event => {
                    const current = latestSelection.current;
                    if (current) updateFilters({ ...current, status: (event.target.value || undefined) as CatalogStatus | undefined, page: 1 });
                  }}>
                  <option value="">Tất cả trạng thái</option>
                  {Object.entries(catalogStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div> : null}
            {visibleGroups.map(({ key, label, values }) => {
              const choices = Object.entries(values).filter(([value]) =>
                selection[key].includes(value) || focusedFilter === key + ":" + value ||
                (key === "format" ? selected.formats.has(value as PracticeFormat) :
                  key === "genre" ? selected.genres.has(value as ListeningGenre) : true),
              );
              return (
                <div key={key} role="group" aria-labelledby={"gym-filter-" + key} className="min-w-0">
                  <h2 id={"gym-filter-" + key} className="mb-2 text-sm font-semibold">{label}</h2>
                  {choices.length ? <div className="flex flex-wrap gap-2">
                    {choices.map(([value, name]) => {
                      const active = selection[key].includes(value);
                      return (
                        <button key={value} type="button" role="checkbox" aria-checked={active}
                          onClick={() => toggleFilter(key, value)}
                          onFocus={() => setFocusedFilter(key + ":" + value)}
                          onBlur={() => setFocusedFilter(null)}
                          className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${active
                            ? "border-accent bg-panel-muted font-semibold text-accent-strong"
                            : "border-control-line text-ink-soft hover:bg-panel-muted"}`}>
                          <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center rounded-[3px] border border-current">
                            {active ? <Check className="size-3" /> : null}
                          </span>
                          {name}
                        </button>
                      );
                    })}
                  </div> : <p className="text-sm text-ink-soft">{key === "genre" ? "Chưa có thể loại nghe." : "Chưa có dạng bài."}</p>}
                </div>
              );
            })}
          </section>
          <section aria-label="Danh sách bài luyện" className="min-w-0">
            <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-sm">
              <p ref={resultsStatus} tabIndex={-1} className="font-medium tabular-nums text-ink-soft" aria-live="polite">
                {quantity.format(selected.count)} / {quantity.format(counts[selected.filters.level])} bài {selected.filters.level}
              </p>
              <span role="status" className="text-ink-soft">{filtering ? "Đang lọc…" : ""}</span>
              {showProgress && selected.count > 0 && randomHref ? <button type="button" className="btn btn-secondary" disabled={filtering}
                onClick={() => startFiltering(() => router.push(randomHref + "&pick=" + crypto.randomUUID()))}>Bài ngẫu nhiên</button> : null}
              {canClear ? (
                <button type="button" onClick={() => {
                  resultsStatus.current?.focus({ preventScroll: true });
                  updateFilters({ level: selection.level, difficulty: [], format: [], genre: [], page: 1 });
                }}
                  className="inline-flex min-h-11 items-center rounded-sm font-medium text-accent-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Xóa bộ lọc</button>
              ) : null}
            </div>
            {selected.rows.length ? (
              <ul className="ruled-list bg-panel">
                {selected.rows.map(row => (
                  <li key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(3.75rem,auto)_minmax(9rem,auto)] sm:px-5">
                    <h2 className="min-w-0 wrap-anywhere text-base font-semibold leading-snug">
                      <PracticeEntryLink href={row.href} className="hover:underline">{row.title}</PracticeEntryLink>
                    </h2>
                    <span className="justify-self-end pr-1 text-right text-sm font-semibold tabular-nums text-ink-soft" aria-label={row.score ? "Kết quả: " + row.score : "Chưa có điểm"}>
                      {row.score ?? "–"}
                    </span>
                    <div className="col-span-2 flex flex-wrap items-center gap-x-3 sm:col-span-1 sm:justify-end">
                      <GymRowAction href={row.href} attempted={Boolean(row.reviewHref)} timed={row.timed} draft={row.draft} />
                      {row.reviewHref ? <Link href={row.reviewHref} prefetch={false} className="inline-flex min-h-11 items-center text-sm text-ink-soft hover:underline">
                        {row.feedbackOnly ? "Xem phản hồi" : row.score === "Chờ chấm" || !row.score ? "Xem bài đã nộp" : "Xem lại"}
                      </Link> : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="empty-note text-sm">Chưa có bài phù hợp. Thử đổi cấp học hoặc bỏ bớt bộ lọc.</p>}
            {selected.pages > 1 ? <nav aria-label="Trang bài luyện" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              {selected.page > 1 ? <Link prefetch={false} href={catalogHref(base, { ...selected.filters, page: selected.page - 1 })} className="btn btn-secondary">Trang trước</Link> : <span />}
              <span>Trang {selected.page}/{selected.pages}</span>
              {selected.page < selected.pages ? <Link prefetch={false} href={catalogHref(base, { ...selected.filters, page: selected.page + 1 })} className="btn btn-secondary">Trang sau</Link> : <span />}
            </nav> : null}
          </section>
        </div>
      ) : <p className="empty-note text-sm">Vui lòng chọn cấp học để xem bài luyện và bộ lọc.</p>}
    </div>
  );
}
