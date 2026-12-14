"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { type ReactNode, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  catalogGroups, catalogHref, schoolLevels,
  type CatalogFilter, type CatalogPage, type CatalogSelection, type PracticeFormat, type ListeningGenre, type SchoolLevel,
} from "@/lib/gym/catalog";
import { PracticeEntryLink } from "./PracticeEntryLink";
import { GymRowAction } from "./GymRowAction";

const quantity = new Intl.NumberFormat("vi-VN");

export function GymCatalog({ title, base, catalog, shortcut, showGenres = false }: {
  title: string;
  base: string;
  catalog: CatalogPage;
  shortcut?: ReactNode;
  showGenres?: boolean;
}) {
  const { counts, selected, pendingFilters } = catalog;
  const router = useRouter();
  const committed = selected?.filters ?? pendingFilters;
  const [selection, showSelection] = useOptimistic(committed);
  const [filtering, startFiltering] = useTransition();
  const latestSelection = useRef(committed);
  const [focusedFilter, setFocusedFilter] = useState<string | null>(null);

  useEffect(() => {
    if (!filtering) latestSelection.current = committed;
  }, [committed, filtering]);

  function updateFilters(next: CatalogSelection) {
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

  return (
    <div data-seasonal-page className="mx-auto grid w-full min-w-0 max-w-6xl gap-5">
      <header className="border-b border-line pb-5">
        <Link href="/gym" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-accent-strong hover:underline">Gym</Link>
        <h1 className="break-words font-serif text-4xl tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">{quantity.format(counts.THCS + counts.THPT)} bài khả dụng</p>
        <nav aria-label="Cấp học" className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(schoolLevels) as SchoolLevel[]).map(level => (
            <Link key={level} prefetch={false} scroll={false} href={catalogHref(base, { ...selection, level, page: selected?.filters.level === level ? selected.page : 1 })}
              aria-current={selected?.filters.level === level ? "true" : undefined}
              className={selected?.filters.level === level ? "btn btn-primary" : "btn btn-secondary"}>
              {level} · {quantity.format(counts[level])} bài
            </Link>
          ))}
        </nav>
        {shortcut ? <div className="mt-2">{shortcut}</div> : null}
      </header>

      {selected && selection ? (
        <>
          <section aria-label="Bộ lọc bài luyện" className="grid min-w-0 gap-4 rounded-lg border border-line bg-panel p-3 sm:p-4">
            {groups.map(({ key, label, values }) => {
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
              <p className="font-medium tabular-nums text-ink-soft" aria-live="polite">
                {quantity.format(selected.count)} / {quantity.format(counts[selected.filters.level])} bài {selected.filters.level}
              </p>
              <span role="status" className="text-ink-soft">{filtering ? "Đang lọc…" : ""}</span>
              {groups.some(({ key }) => selection[key].length) || focusedFilter === "clear" ? (
                <button type="button" onClick={() => updateFilters({ level: selection.level, difficulty: [], format: [], genre: [], page: 1 })}
                  onFocus={() => setFocusedFilter("clear")} onBlur={() => setFocusedFilter(null)}
                  className="inline-flex min-h-11 items-center rounded-sm font-medium text-accent-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Xóa bộ lọc</button>
              ) : null}
            </div>
            {selected.rows.length ? (
              <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
                {selected.rows.map(row => (
                  <li key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(9rem,auto)] sm:px-5">
                    <h2 className="min-w-0 break-words text-sm font-semibold">
                      <PracticeEntryLink href={row.href} className="hover:underline">{row.title}</PracticeEntryLink>
                    </h2>
                    <span className="justify-self-end rounded-full border border-line px-2.5 py-1 text-xs font-medium tabular-nums text-ink-soft" aria-label={row.score ? "Kết quả: " + row.score : "Chưa có điểm"}>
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
            ) : <p className="rounded-lg border border-line bg-panel p-5 text-sm text-ink-soft">Chưa có bài phù hợp.</p>}
            {selected.pages > 1 ? <nav aria-label="Trang bài luyện" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              {selected.page > 1 ? <Link prefetch={false} href={catalogHref(base, { ...selected.filters, page: selected.page - 1 })} className="btn btn-secondary">Trang trước</Link> : <span />}
              <span>Trang {selected.page}/{selected.pages}</span>
              {selected.page < selected.pages ? <Link prefetch={false} href={catalogHref(base, { ...selected.filters, page: selected.page + 1 })} className="btn btn-secondary">Trang sau</Link> : <span />}
            </nav> : null}
          </section>
        </>
      ) : <p className="rounded-lg border border-line bg-panel p-5 text-sm text-ink-soft">Vui lòng chọn cấp học</p>}
    </div>
  );
}
