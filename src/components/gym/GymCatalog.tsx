import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { catalogGroups, catalogSelection, filterCatalog, sortCatalog, type CatalogParams, type CatalogRow } from "@/lib/gym/catalog";
import { GymRowAction } from "./GymRowAction";

const pageSize = 24;

export function getCatalogPage(rows: CatalogRow[], params: CatalogParams, showGenres = false) {
  const filters = catalogSelection(params);
  const formats = new Set(rows.flatMap(row => row.formats));
  const genres = new Set(rows.flatMap(row => row.genres ?? []));
  if (!showGenres) filters.genre = [];
  const matches = sortCatalog(filterCatalog(rows, filters));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(filters.page, pages);
  return { filters, formats, genres, showGenres, count: matches.length, page, pages, rows: matches.slice((page - 1) * pageSize, page * pageSize) };
}

export function GymCatalog({ title, base, catalog, children }: {
  title: string;
  base: string;
  catalog: ReturnType<typeof getCatalogPage>;
  children?: ReactNode;
}) {
  const { filters, formats, genres, showGenres, count, rows, page, pages } = catalog;
  const groups = catalogGroups.filter(group => group.key !== "genre" || showGenres);
  const activeCount = groups.reduce((total, { key }) => total + filters[key].length, 0);
  function pageHref(target: number) {
    const query = new URLSearchParams();
    for (const { key } of groups) filters[key].forEach(value => query.append(key, value));
    if (filters.query) query.set("q", filters.query);
    if (target > 1) query.set("page", String(target));
    return query.size ? base + "?" + query : base;
  }

  return (
    <div data-seasonal-page className="mx-auto grid w-full max-w-6xl gap-6">
      <header className="border-b border-line pb-4">
        <Link href="/gym" className="inline-flex min-h-11 items-center text-sm font-medium text-accent-strong hover:underline">Gym</Link>
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">{title}</h1>
      </header>
      {children}
      <div className="grid min-w-0 gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="gym-catalog-filters self-start rounded-lg border border-line bg-panel">
        <details className="md:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold">
            <span>Bộ lọc{activeCount ? " (" + activeCount + ")" : ""}</span>
            <span className="text-ink-soft md:hidden" aria-hidden="true">{count} bài <span className="gym-filter-caret inline-block">⌄</span></span>
          </summary>
        </details>
          <Form action={base} autoComplete="off" key={pageHref(1)} className="grid gap-4 border-t border-line px-3 py-4">
            {groups.map(({ key, label, values }) => (
              <fieldset key={key} className="min-w-0">
                <legend className="mb-1 text-sm font-semibold">{label}</legend>
                {Object.entries(values).filter(([value]) => {
                  if (filters[key].includes(value)) return true;
                  if (key === "format") return formats.has(value as CatalogRow["formats"][number]);
                  if (key === "genre") return [...genres].some(genre => genre === value);
                  return true;
                })
                  .map(([value, name]) => (
                    <label key={value} className="flex min-h-8 items-center gap-2 text-sm leading-5">
                      <input type="checkbox" className="size-4 shrink-0 accent-[var(--accent)]" name={key} value={value} defaultChecked={filters[key].includes(value)} />
                      <span>{name}</span>
                    </label>
                  ))}
                {key === "format" && !formats.size ? <p className="text-sm text-ink-soft">Chưa có dạng bài.</p> : null}
              </fieldset>
            ))}
            <label className="grid gap-1 text-sm font-semibold">
              Tìm bài
              <input name="q" type="search" className="field min-w-0" defaultValue={filters.query} maxLength={120} />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className="btn btn-primary min-h-11">Áp dụng</button>
              <Link href={base} className="inline-flex min-h-11 items-center text-sm font-medium text-accent-strong hover:underline">Xóa lọc</Link>
            </div>
          </Form>
        </div>
        <section aria-label="Danh sách bài luyện" className="min-w-0">
          <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
            <p className="font-medium">{count.toLocaleString("vi-VN")} bài</p>
            {activeCount || filters.query ? <Link href={base} className="min-h-11 content-center font-medium text-accent-strong hover:underline md:hidden">Xóa lọc</Link> : null}
          </div>
          {rows.length ? (
            <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
              {rows.map(row => (
                <li key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(9rem,auto)] sm:px-5">
                  <h2 className="min-w-0 break-words text-sm font-semibold">
                    <Link href={row.href} className="hover:underline">{row.title}</Link>
                  </h2>
                  <span className="justify-self-end rounded-full border border-line px-2.5 py-1 text-xs font-medium tabular-nums text-ink-soft" aria-label={row.score ? "Kết quả: " + row.score : "Chưa có điểm"}>
                    {row.score ?? "–"}
                  </span>
                  <div className="col-span-2 flex flex-wrap items-center gap-x-3 sm:col-span-1 sm:justify-end">
                    <GymRowAction href={row.href} attempted={Boolean(row.reviewHref)} draft={row.draft} />
                    {row.reviewHref ? <Link href={row.reviewHref} className="inline-flex min-h-11 items-center text-sm text-ink-soft hover:underline">
                      {row.feedbackOnly ? "Xem phản hồi" : row.score === "Chờ chấm" || !row.score ? "Xem bài đã nộp" : "Xem lại"}
                    </Link> : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-lg border border-line bg-panel p-5 text-sm text-ink-soft">Chưa có bài phù hợp.</p>}
          {pages > 1 ? <nav aria-label="Trang bài luyện" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            {page > 1 ? <Link href={pageHref(page - 1)} className="btn btn-secondary">Trang trước</Link> : <span />}
            <span>Trang {page}/{pages}</span>
            {page < pages ? <Link href={pageHref(page + 1)} className="btn btn-secondary">Trang sau</Link> : <span />}
          </nav> : null}
        </section>
      </div>
    </div>
  );
}
