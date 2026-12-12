import Link from "next/link";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import {
  catalogGroups, catalogHref, schoolLevels,
  type CatalogPage, type PracticeFormat, type ListeningGenre, type SchoolLevel,
} from "@/lib/gym/catalog";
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
  const levelFilters = selected?.filters ?? pendingFilters;
  const groups = catalogGroups.filter(group => group.key !== "genre" || showGenres);

  return (
    <div data-seasonal-page className="mx-auto grid w-full min-w-0 max-w-6xl gap-5">
      <header className="border-b border-line pb-5">
        <Link href="/gym" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-accent-strong hover:underline">Gym</Link>
        <h1 className="break-words font-serif text-4xl tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-2 text-sm text-ink-soft">{quantity.format(counts.THCS + counts.THPT)} bài khả dụng</p>
        <nav aria-label="Cấp học" className="mt-4 flex flex-wrap gap-2">
          {(Object.keys(schoolLevels) as SchoolLevel[]).map(level => (
            <Link key={level} prefetch={false} scroll={false} href={catalogHref(base, { ...levelFilters, level, page: selected?.filters.level === level ? selected.page : 1 })}
              aria-current={selected?.filters.level === level ? "true" : undefined}
              className={selected?.filters.level === level ? "btn btn-primary" : "btn btn-secondary"}>
              {level} · {quantity.format(counts[level])} bài
            </Link>
          ))}
        </nav>
        {shortcut ? <div className="mt-2">{shortcut}</div> : null}
      </header>

      {selected ? (
        <>
          <section aria-label="Bộ lọc bài luyện" className="grid min-w-0 gap-4 rounded-lg border border-line bg-panel p-3 sm:p-4">
            {groups.map(({ key, label, values }) => {
              const choices = Object.entries(values).filter(([value]) =>
                selected.filters[key].includes(value) ||
                (key === "format" ? selected.formats.has(value as PracticeFormat) :
                  key === "genre" ? selected.genres.has(value as ListeningGenre) : true),
              );
              return (
                <div key={key} role="group" aria-labelledby={"gym-filter-" + key} className="min-w-0">
                  <h2 id={"gym-filter-" + key} className="mb-2 text-sm font-semibold">{label}</h2>
                  {choices.length ? <div className="flex flex-wrap gap-2">
                    {choices.map(([value, name]) => {
                      const active = selected.filters[key].includes(value);
                      const toggled = active ? selected.filters[key].filter(item => item !== value) : [...selected.filters[key], value];
                      return (
                        <Link key={value} prefetch={false} scroll={false}
                          href={catalogHref(base, { ...selected.filters, [key]: toggled, page: 1 })}
                          className={active
                            ? "inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border border-accent bg-panel-muted px-2.5 py-1 text-sm font-semibold text-accent-strong"
                            : "inline-flex min-h-9 max-w-full items-center rounded-md border border-control-line px-2.5 py-1 text-sm text-ink-soft hover:bg-panel-muted"}>
                          {active ? <Check aria-hidden="true" className="size-3.5 shrink-0" /> : null}
                          <span>{name}</span>
                          <span className="sr-only">{active ? " (đang chọn, bỏ lọc)" : " (thêm bộ lọc)"}</span>
                        </Link>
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
              {groups.some(({ key }) => selected.filters[key].length) ? (
                <Link prefetch={false} scroll={false} href={catalogHref(base, { level: selected.filters.level })}
                  className="inline-flex min-h-11 items-center font-medium text-accent-strong hover:underline">Xóa bộ lọc</Link>
              ) : null}
            </div>
            {selected.rows.length ? (
              <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
                {selected.rows.map(row => (
                  <li key={row.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(9rem,auto)] sm:px-5">
                    <h2 className="min-w-0 break-words text-sm font-semibold">
                      <Link href={row.href} prefetch={false} className="hover:underline">{row.title}</Link>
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
