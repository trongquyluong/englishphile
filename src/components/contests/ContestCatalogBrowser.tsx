"use client";

import Link from "next/link";
import { Search, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  contestCatalogHref, defaultContestCatalogFilters, filterContestCatalog, hasContestCatalogFilters,
  normalizeContestSearch, parseContestCatalogFilters, readContestCatalogUrl, type ContestCatalogEntry, type ContestCatalogFilters,
} from "@/lib/contest-catalog-filter";
import { contestEducation, contestLevelHref, defaultContestLevel, parseContestLevel } from "@/lib/contest-education";
import { contestTabs } from "@/lib/contest-listing";
import { ContestCard, type ContestCardProps } from "./ContestCard";

export type ContestCatalogRow = ContestCatalogEntry & Omit<ContestCardProps, "headingLevel" | "onNavigate">;

type Props = {
  level: keyof typeof contestEducation;
  entries: ContestCatalogRow[];
  initialFilters: ContestCatalogFilters;
  progressAvailable: boolean;
  listeningEnabled?: boolean;
};

const number = new Intl.NumberFormat("vi-VN");
const levelStorageKey = "englishphile-contest-level";
const progressOptions = [
  { value: "", label: "Tất cả" },
  { value: "todo", label: "Chưa làm" },
  { value: "in_progress", label: "Đang làm" },
  { value: "completed", label: "Đã làm" },
] as const;

function CatalogSelect({ label, value, onChange, children, className = "" }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`grid min-w-0 gap-1 text-xs font-semibold text-ink-soft ${className}`}>
      {label}
      <select value={value} onChange={event => onChange(event.target.value)} className="field min-h-11 min-w-0 bg-panel py-2 text-base font-normal text-foreground xl:text-sm">
        {children}
      </select>
    </label>
  );
}

export function ContestCatalogBrowser({ level, entries, initialFilters, progressAvailable, listeningEnabled = false }: Props) {
  const router = useRouter();
  const urlParams = useSearchParams();
  const [filters, setFilters] = useState(() => urlParams
    ? readContestCatalogUrl(urlParams, { progressAvailable, listeningEnabled })
    : initialFilters);
  const latest = useRef(filters);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const composing = useRef(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const explicitLevel = parseContestLevel(query.get("level"));
    try {
      if (explicitLevel) {
        localStorage.setItem(levelStorageKey, explicitLevel);
      } else if (!query.has("level")) {
        const savedLevel = parseContestLevel(localStorage.getItem(levelStorageKey));
        if (savedLevel && savedLevel !== level) {
          query.set("level", savedLevel);
          router.replace("/contests?" + query.toString(), { scroll: false });
        }
      }
    } catch {
      // The server-rendered level remains usable when storage is unavailable.
    }
  }, [level, router, urlParams]);

  useEffect(() => {
    function restoreFilters() {
      clearTimeout(timeout.current);
      const query = new URLSearchParams(window.location.search);
      if ((parseContestLevel(query.get("level")) ?? defaultContestLevel) !== level) return;
      const restored = readContestCatalogUrl(query, { progressAvailable, listeningEnabled });
      latest.current = restored;
      setFilters(restored);
    }

    function focusSearch(event: KeyboardEvent) {
      if (event.key !== "/" || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [role='textbox'], dialog, [role='dialog']"))) return;
      event.preventDefault();
      searchInput.current?.focus();
    }

    window.addEventListener("popstate", restoreFilters);
    window.addEventListener("keydown", focusSearch);
    return () => {
      clearTimeout(timeout.current);
      window.removeEventListener("popstate", restoreFilters);
      window.removeEventListener("keydown", focusSearch);
    };
  }, [level, progressAvailable, listeningEnabled]);

  function updateFilters(next: ContestCatalogFilters, delay = 0) {
    latest.current = next;
    setFilters(next);
    clearTimeout(timeout.current);
    if (composing.current) return;

    function replaceUrl() {
      const href = contestCatalogHref(level, next);
      if (window.location.pathname + window.location.search !== href) router.replace(href, { scroll: false });
    }

    if (delay) timeout.current = setTimeout(replaceUrl, delay);
    else replaceUrl();
  }

  function selectFilter(key: keyof ContestCatalogFilters, value: string) {
    updateFilters(parseContestCatalogFilters({ ...latest.current, [key]: value }, { progressAvailable, listeningEnabled }));
  }

  function clearSearch() {
    updateFilters({ ...latest.current, q: "" });
    searchInput.current?.focus();
  }

  function reset() {
    updateFilters(defaultContestCatalogFilters);
    searchInput.current?.focus();
  }

  function preserveFiltersOnDeparture() {
    // Keep Back accurate even when a learner opens a paper before replace settles.
    clearTimeout(timeout.current);
    const href = contestCatalogHref(level, latest.current);
    if (window.location.pathname + window.location.search !== href) window.history.replaceState(null, "", href);
  }

  const sessions = useMemo(() => [...new Set(entries.flatMap(entry => entry.session ? [entry.session] : []))].sort().reverse(), [entries]);
  const visible = useMemo(() => filterContestCatalog(entries, filters), [entries, filters]);
  const tracked = progressAvailable ? entries.filter(entry => entry.progress !== null) : [];
  const completed = tracked.filter(entry => entry.progress === "completed").length;
  const quickPick = progressAvailable
    ? visible.find(entry => entry.progress === "todo" && !entry.privateContest && entry.primary.intent === "start")
    : undefined;
  const filtered = hasContestCatalogFilters(filters);
  const canReset = filtered || filters.sort !== "latest";
  const otherLevel = level === "thcs" ? "thpt" : "thcs";
  const grouped = filters.sort === "session" && normalizeContestSearch(filters.q).split(" ").length < 3;
  const groups = new Map<string | null, ContestCatalogRow[]>();
  for (const entry of visible) {
    const session = grouped ? entry.session : null;
    const group = groups.get(session);
    if (group) group.push(entry);
    else groups.set(session, [entry]);
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div role="search" aria-label="Tìm và lọc đề" className="grid min-w-0 gap-3 rounded-xl border border-line bg-panel-muted p-3 sm:p-4">
        <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,0.3fr)]">
          <div className="grid min-w-0 gap-1 text-xs font-semibold text-ink-soft">
            <label htmlFor={searchId}>Tìm đề</label>
            <div className="relative min-w-0">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden="true" />
              <input id={searchId} ref={searchInput} value={filters.q} inputMode="search" maxLength={160} autoComplete="off"
                className="field min-h-11 w-full bg-panel py-2 pr-12 pl-9 text-base font-normal text-foreground xl:text-sm"
                aria-keyshortcuts="/" placeholder="Tỉnh, trường, năm học…"
                onCompositionStart={() => { composing.current = true; clearTimeout(timeout.current); }}
                onCompositionEnd={event => { composing.current = false; updateFilters({ ...latest.current, q: event.currentTarget.value }, 150); }}
                onChange={event => updateFilters({ ...latest.current, q: event.target.value }, 150)} />
              {filters.q ? (
                <button type="button" aria-label="Xóa từ khóa" onClick={clearSearch}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-ink-soft hover:bg-panel-muted">
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded border border-line bg-panel-muted px-1.5 py-0.5 font-mono lg:block">/</kbd>}
            </div>
          </div>
          <CatalogSelect label="Trạng thái kỳ thi" value={filters.tab} onChange={value => selectFilter("tab", value)}>
            {contestTabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          </CatalogSelect>
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
          <CatalogSelect label="Loại đề" value={filters.kind} onChange={value => selectFilter("kind", value)}>
            <option value="">Tất cả</option>
            <option value="CHUYEN">Chuyên Anh</option>
            <option value="HSG">HSG</option>
          </CatalogSelect>
          <CatalogSelect label="Năm học" value={filters.session} onChange={value => selectFilter("session", value)}>
            <option value="">Tất cả</option>
            {filters.session && !sessions.includes(filters.session) ? <option hidden value={filters.session}>{filters.session.replace("-", "–")}</option> : null}
            {sessions.map(session => <option key={session} value={session}>{session.replace("-", "–")}</option>)}
          </CatalogSelect>
          <CatalogSelect label="Cấu trúc đề" value={filters.format} onChange={value => selectFilter("format", value)} className="col-span-2 lg:col-span-1">
            <option value="">Mọi cấu trúc</option>
            <option value="auto">100% chấm tự động</option>
            <option value="writing">Có Writing</option>
            {listeningEnabled ? <option value="full">Đủ kỹ năng (có Nghe)</option> : null}
            {listeningEnabled ? <option value="no_listening">Lược Nghe</option> : null}
          </CatalogSelect>
          <CatalogSelect label="Sắp xếp" value={filters.sort} onChange={value => selectFilter("sort", value)} className="col-span-2 lg:col-span-1">
            <option value="latest">Mới nhất</option>
            <option value="session">Năm học (mới → cũ)</option>
            <option value="title">Tên A → Z</option>
            <option value="duration">Thời lượng (ngắn → dài)</option>
          </CatalogSelect>
        </div>
        {progressAvailable ? (
          <div role="group" aria-labelledby={`${searchId}-progress`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2">
            <span id={`${searchId}-progress`} className="text-xs font-semibold text-ink-soft">Trạng thái của tôi</span>
            <div className="flex flex-wrap gap-1.5">
              {progressOptions.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={filters.progress === value}
                  className="btn btn-sm btn-secondary min-h-11 rounded-full px-3 text-xs aria-pressed:bg-accent aria-pressed:text-on-accent aria-pressed:shadow-none"
                  onClick={() => selectFilter("progress", value)}>{label}</button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="status" className="text-sm text-ink-soft tabular-nums">
            {filtered ? `Hiển thị ${number.format(visible.length)} / ${number.format(entries.length)} đề` : `Hiển thị ${number.format(visible.length)} đề`}
          </p>
          {progressAvailable ? (
            <p className="text-sm text-ink-soft tabular-nums">
              Đã hoàn thành {number.format(completed)}/{number.format(tracked.length)} đề{tracked.length < entries.length ? " có theo dõi tiến độ" : ""}
            </p>
          ) : null}
        </div>
        {canReset || quickPick ? (
          <div className="flex max-w-full flex-wrap items-center gap-2">
            {canReset && visible.length > 0 ? <button type="button" onClick={reset} className="btn btn-sm btn-ghost min-h-11 text-accent-strong">Đặt lại bộ lọc</button> : null}
            {quickPick ? <Link href={quickPick.primary.href} prefetch={false} onNavigate={preserveFiltersOnDeparture}
              className="btn btn-sm btn-secondary min-h-11">Chọn nhanh 1 đề chưa làm</Link> : null}
          </div>
        ) : null}
      </div>

      {visible.length ? (
        <div className="grid min-w-0 gap-4">
          {[...groups].map(([session, group]) => (
            <div key={session ?? "unspecified"} className="ruled-list bg-panel">
              {grouped ? (
                <h3 className="bg-paper px-3 py-2 text-sm font-semibold text-ink-soft tabular-nums sm:px-5">
                  {session ? `Năm học ${session.replace("-", " – ")}` : "Chưa ghi năm học"} · {number.format(group.length)} đề
                </h3>
              ) : null}
              {group.map(row => <ContestCard key={row.slug} {...row} headingLevel={grouped ? "h4" : "h3"} onNavigate={preserveFiltersOnDeparture} />)}
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-note">
          <h3 className="font-semibold text-foreground">{filtered ? "Không tìm thấy đề phù hợp" : "Chưa có đề trong mục này"}</h3>
          <p className="mt-1 text-sm leading-6">Hãy đặt lại bộ lọc hoặc xem đề ở cấp học khác.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={reset} className="btn btn-sm btn-secondary">Đặt lại bộ lọc</button>
            <Link href={contestLevelHref(otherLevel, "all")} className="btn btn-sm btn-ghost text-accent-strong">
              Xem đề {contestEducation[otherLevel].label}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
