"use client";

import { PronunciationButtons } from "@/components/vocab/PronunciationButtons";

import { useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { lexiconSize, loadLexicon, loadVocabularyPronunciations } from "@/lib/vocabulary/lexicon";
import { vocabularyPronunciationForTerm } from "@/lib/vocabulary/lookup";
import { kindFilterLabels, kindLabels, meaningLanguage, sessionSize, vocabularyKinds, vocabularyLevels, vocabularyMeaning, type KindFilter, type Level, type Mode, type StudyItem } from "@/lib/vocabulary/model";

const pageSize = 20;
const modeOptions: { mode: Mode; label: string }[] = [
  { mode: "flashcards", label: "Lật thẻ" },
  { mode: "review", label: "Học & ôn" },
  { mode: "match", label: "Ghép nghĩa" },
  { mode: "recall", label: "Tự gõ" },
];

type LevelFilter = Level | "all" | "ungraded";
type BankState = { items: StudyItem[]; error: false } | { error: true };

function searchText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/đ/g, "d").trim();
}

export function VocabularyPicker({ curated, initialLevel, initialKind, selected, onSelect, onClear, onBegin }: {
  curated: readonly StudyItem[];
  initialLevel: Level;
  initialKind: KindFilter;
  selected: readonly StudyItem[];
  onSelect: (item: StudyItem) => void;
  onClear: () => void;
  onBegin: (mode: Mode) => void;
}) {
  const [level, setLevel] = useState<LevelFilter>(initialLevel);
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [levelled, setLevelled] = useState<BankState | null>(null);
  const [reference, setReference] = useState<BankState | null>(null);
  const [pronunciations, setPronunciations] = useState<Readonly<Record<string, string>> | null>(null);
  const [revision, setRevision] = useState(0);
  const selectionId = useId();
  const deferredQuery = useDeferredValue(query);
  const wantsReference = level === "all" || level === "ungraded";

  useEffect(() => {
    let active = true;
    void loadVocabularyPronunciations().then(
      (data) => { if (active) setPronunciations(data); },
      () => { if (active) setPronunciations(null); },
    );
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (levelled) return;
    let active = true;
    void loadLexicon("levelled").then(
      (items) => { if (active) setLevelled({ items, error: false }); },
      () => { if (active) setLevelled({ error: true }); },
    );
    return () => { active = false; };
  }, [levelled, revision]);

  useEffect(() => {
    if (!wantsReference || reference) return;
    let active = true;
    void loadLexicon("reference").then(
      (items) => { if (active) setReference({ items, error: false }); },
      () => { if (active) setReference({ error: true }); },
    );
    return () => { active = false; };
  }, [reference, revision, wantsReference]);

  const bank = useMemo(() => [
    ...curated,
    ...(levelled && !levelled.error ? levelled.items : []),
    ...(wantsReference && reference && !reference.error ? reference.items : []),
  ].map((item) => ({
    item,
    searchable: searchText(`${item.term} ${item.topic} ${item.meaning} ${item.meaningVi ?? ""}`),
  })), [curated, levelled, reference, wantsReference]);

  const results = useMemo(() => {
    const queryTerms = searchText(deferredQuery).split(/\s+/).filter(Boolean);
    return bank.filter(({ item, searchable }) =>
      (level === "all" || (level === "ungraded" ? item.level === null : item.level === level))
      && (kind === "all" || kind === item.kind)
      && queryTerms.every((word) => searchable.includes(word)),
    );
  }, [bank, deferredQuery, kind, level]);

  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const busy = !levelled || (wantsReference && !reference);
  const failed = levelled?.error || (wantsReference && reference?.error);
  const selectedIds = new Set(selected.map((item) => item.id));

  function retry() {
    if (levelled?.error) setLevelled(null);
    if (reference?.error) setReference(null);
    setRevision((value) => value + 1);
  }

  return (
    <div className="space-y-5">
      <div className="space-y-4 border-b border-line pb-5">
        <label className="block text-sm font-semibold">
          Tìm trong {lexiconSize.toLocaleString("vi-VN")} từ và cụm
          <span className="relative mt-2 block">
            <Search className="pointer-events-none absolute left-3 top-3.5 size-5 text-ink-soft" aria-hidden="true" />
            <input type="search" className="field min-h-12 w-full pl-10" placeholder="Ví dụ: deadline, học thuật, travel" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
          </span>
        </label>
        <div className="grid gap-3 min-[420px]:grid-cols-2">
          <label className="grid min-w-0 gap-2 text-sm font-semibold">
            Trình độ
            <select className="field min-h-[44px] w-full min-w-0 border border-control-line focus-visible:outline-accent" value={level} onChange={(event) => { setLevel(event.target.value as LevelFilter); setPage(0); }}>
              <option value="all">Tất cả trình độ</option>
              {vocabularyLevels.map((value) => <option value={value} key={value}>{value}</option>)}
              <option value="ungraded">Chưa gắn mức</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">
            Loại từ và cụm
            <select className="field min-h-[44px] w-full min-w-0 border border-control-line focus-visible:outline-accent" value={kind} onChange={(event) => { setKind(event.target.value as KindFilter); setPage(0); }}>
              {(["all", ...vocabularyKinds] as const).map((value) => <option value={value} key={value}>{kindFilterLabels[value]}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.55fr)]">
      <aside aria-label="Bộ từ tự chọn" id={selectionId} tabIndex={-1} className="order-1 scroll-mt-24 index-filter lg:order-2 lg:sticky lg:top-[calc(var(--nav-height)+1rem)]">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p className="text-sm font-semibold" role="status">Đã chọn {selected.length}/{sessionSize} mục</p>
          {selected.length ? <button type="button" className="btn btn-ghost min-h-11" onClick={onClear}>Bỏ chọn tất cả</button> : null}
        </div>
        {selected.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {selected.map((item) => (
              <li key={item.id}>
                <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm" onClick={() => onSelect(item)} aria-label={`Bỏ chọn ${item.term}`}>
                  <span lang="en" className="min-w-0 break-words">{item.term}</span><X className="size-4 shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1.5 text-sm text-ink-soft">Chọn từ nhiều trình độ hoặc loại từ cho cùng một buổi.</p>}
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Cách học bộ tự chọn" role="group">
          {modeOptions.map(({ mode, label }, index) => (
            <button key={mode} type="button" disabled={!selected.length} className={`btn ${index ? "btn-secondary" : "btn-primary"} rounded-lg`} onClick={() => onBegin(mode)}>{label}</button>
          ))}
        </div>
      </aside>
      <div className="order-2 min-w-0 lg:order-1">
        <p className="mb-2 text-sm text-ink-soft" role="status">
          {busy ? "Đang tải thêm từ và cụm…" : `${results.length.toLocaleString("vi-VN")} kết quả`}
        </p>
        {failed ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <p>Chưa tải được một phần kho từ.</p>
            <button type="button" className="btn btn-secondary rounded-lg" onClick={retry}>Thử tải lại</button>
          </div>
        ) : null}
        {!busy && !results.length ? <p className="py-3 text-sm">Không tìm thấy mục phù hợp. Thử bỏ bớt bộ lọc.</p> : null}
        <ul className="ruled-list bg-panel">
          {results.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(({ item }) => {
            const active = selectedIds.has(item.id);
            const ipa = pronunciations ? vocabularyPronunciationForTerm(pronunciations, item.term) : null;
            return (
              <li key={item.id} className="flex flex-wrap items-center sm:flex-nowrap">
                <button type="button" disabled={!active && selected.length >= sessionSize} className="flex min-h-[44px] min-w-0 flex-[1_1_15rem] items-center justify-between gap-3 px-3 py-3.5 text-left enabled:hover:bg-panel-muted disabled:opacity-70" onClick={() => onSelect(item)} aria-pressed={active}>
                  <span className="min-w-0">
                    <span className="block wrap-anywhere font-serif text-xl leading-tight font-semibold" lang="en">{item.term}</span>
                    {ipa ? <span className="block wrap-anywhere text-sm text-ink-soft">Anh–Mỹ {ipa}</span> : null}
                    <span className="block break-words text-sm text-ink-soft" lang={meaningLanguage(item)}>{vocabularyMeaning(item)}</span>
                    <span className="block text-xs text-ink-soft">
                      {item.level ?? "Chưa gắn mức"} · {kindLabels[item.kind]}{item.topic ? ` · ${item.topic}` : ""}
                    </span>
                  </span>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full ${active ? "bg-accent-soft text-accent-strong" : "border border-line"}`}>
                    {active ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
                  </span>
                </button>
                <PronunciationButtons term={item.term} className="px-3 pb-3 sm:pb-0" />
              </li>
            );
          })}
        </ul>
        {pageCount > 1 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn btn-secondary rounded-lg" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Trang trước</button>
            <span className="text-sm text-ink-soft" aria-live="polite">Trang {currentPage + 1}/{pageCount}</span>
            <button type="button" className="btn btn-secondary rounded-lg" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Trang sau</button>
          </div>
        ) : null}
      </div>
      </div>
      <p className="text-sm leading-6 text-ink-soft">
        <a className="inline-flex min-h-[44px] items-center font-semibold underline underline-offset-2" href="/vocabulary/sources.html">Nguồn dữ liệu và giấy phép</a>
      </p>
      {selected.length ? (
        <a href={`#${selectionId}`} className="sticky bottom-2 flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-accent bg-paper px-3 py-2 text-sm text-accent-strong shadow-md sm:hidden">
          <span className="font-semibold">Đã chọn {selected.length}/{sessionSize}</span>
          <span>Xem bộ tự chọn</span>
        </a>
      ) : null}
    </div>
  );
}
