import { EyeOff, Search } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { PronunciationButtons } from "@/components/vocab/PronunciationButtons";
import {
  filterLearnedVocabulary, learnedFilters, learnedReviewLabel, learnedVocabularyMeaning,
  type LearnedFilter, type LearnedGroups, type LearnedItem, type LearnedSort,
} from "@/lib/vocabulary/learned";
import { loadVocabularyPronunciations } from "@/lib/vocabulary/lexicon";
import { vocabularyPronunciationForTerm } from "@/lib/vocabulary/lookup";
import {
  kindFilterLabels, sessionSize, vocabularyKinds, vocabularyLevels,
  type KindFilter, type Level, type Mode, type StudyItem,
} from "@/lib/vocabulary/model";

const pageSize = 40;
const reviewModes = ["flashcards", "match", "recall"] as const;
type ReviewMode = (typeof reviewModes)[number];

const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const chipClass = `min-h-11 max-w-full rounded-full border border-control-line bg-panel px-3 py-1.5 text-sm font-medium text-foreground hover:bg-panel-muted aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-strong ${focusClass}`;
const fieldClass = "field min-h-11 w-full min-w-0 text-base focus-visible:outline-accent";

type Props = {
  groups: LearnedGroups;
  filter: LearnedFilter;
  now: number;
  pending: boolean;
  modeLabels: Record<Mode, string>;
  onFilter: (filter: LearnedFilter) => void;
  onStudy: () => void;
  onReview: (mode: ReviewMode, selection: StudyItem[]) => void;
};

function LearnedRow({ row, now, reviewedToday, ipa, hideMeanings, revealed, onToggle }: {
  row: LearnedItem;
  now: number;
  reviewedToday: boolean;
  ipa?: string | null;
  hideMeanings: boolean;
  revealed: boolean;
  onToggle: () => void;
}) {
  const { item, dueAt } = row;
  const meaningId = useId();
  const meaning = learnedVocabularyMeaning(item);
  const concealable = hideMeanings && Boolean(meaning.text);
  return (
    <li className="grid min-w-0 gap-2 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-x-5 sm:px-5">
      <div className="min-w-0">
        <h2 lang="en" className="wrap-anywhere font-serif text-xl font-semibold leading-tight">{item.term}</h2>
        {ipa ? <p className="mt-1 wrap-anywhere text-sm text-ink-soft">Anh–Mỹ {ipa}</p> : null}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs font-medium text-ink-soft">
          {item.level ? <span className="rounded bg-panel-muted px-1.5 py-0.5 text-foreground">{item.level}</span> : null}
          <span>{kindFilterLabels[item.kind]}</span>
          <span className={dueAt <= now ? "font-semibold text-warning" : ""}>{learnedReviewLabel(row, now, reviewedToday)}</span>
        </div>
      </div>
      <PronunciationButtons term={item.term} size="md" className="sm:justify-end" />
      <div className="min-w-0 sm:col-span-2">
        <p id={meaningId} lang={meaning.text ? meaning.language : undefined} hidden={concealable && !revealed}
          className="wrap-anywhere leading-relaxed text-ink-soft">{meaning.text || "Chưa có nghĩa hoặc ví dụ."}</p>
        {concealable ? (
          <button type="button" aria-expanded={revealed} aria-controls={meaningId} onClick={onToggle}
            aria-label={`${revealed ? "Ẩn lại" : "Hiện"} nghĩa của ${item.term}`}
            className={`min-h-11 rounded px-1 text-sm font-semibold text-accent-strong hover:underline ${focusClass}`}>
            {revealed ? "Ẩn lại" : "Hiện nghĩa"}
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function VocabularyLearned({ groups, filter, now, pending, modeLabels, onFilter, onStudy, onReview }: Props) {
  const fieldsId = useId();
  const [level, setLevel] = useState<Level | "all">("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [sort, setSort] = useState<LearnedSort>("recent");
  const [query, setQuery] = useState("");
  const [settledQuery, setSettledQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [hideMeanings, setHideMeanings] = useState(false);
  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [pronunciations, setPronunciations] = useState<Readonly<Record<string, string>>>();

  const hasHistory = Boolean(groups.all.length || groups.due.length);
  const isSearching = query !== settledQuery;
  const hasNarrowed = level !== "all" || kind !== "all" || Boolean(query.trim());
  const rows = useMemo(() => filterLearnedVocabulary(groups[filter], {
    level, kind, sort, query: settledQuery,
  }), [groups, filter, level, kind, sort, settledQuery]);
  const today = useMemo(() => new Set(groups.today.map(({ item }) => item.id)), [groups.today]);

  useEffect(() => {
    if (query === settledQuery) return;
    const timeout = window.setTimeout(() => setSettledQuery(query), 180);
    return () => window.clearTimeout(timeout);
  }, [query, settledQuery]);

  useEffect(() => {
    if (!hasHistory) return;
    let active = true;
    void loadVocabularyPronunciations().then(
      (data) => { if (active) setPronunciations(data); },
      () => { /* IPA is optional. */ },
    );
    return () => { active = false; };
  }, [hasHistory]);

  function selectFilter(value: LearnedFilter) {
    setLimit(pageSize);
    onFilter(value);
  }

  function clearFilters() {
    setLevel("all");
    setKind("all");
    setQuery("");
    setSettledQuery("");
    setLimit(pageSize);
  }

  function toggleMeaning(id: string) {
    setRevealedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="min-w-0 space-y-4">
      <fieldset className="min-w-0">
        <legend className="sr-only">Lọc theo lịch học</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(learnedFilters) as LearnedFilter[]).map((value) => (
            <button key={value} type="button" className={chipClass} aria-pressed={filter === value}
              onClick={() => selectFilter(value)}>
              {learnedFilters[value]} <span className="ml-1 tabular-nums">{groups[value].length.toLocaleString("vi-VN")}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {hasHistory ? (
        <div className="min-w-0 space-y-4 border-y border-line bg-paper px-3 py-4 sm:px-5">
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,.65fr)_minmax(0,1fr)_minmax(0,1.15fr)]">
            <label className="grid min-w-0 gap-1 text-sm font-medium sm:col-span-2 lg:col-span-1">
              Tìm từ hoặc nghĩa
              <span className="relative block min-w-0">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 size-5 text-ink-soft" />
                <input type="search" className={`${fieldClass} pl-10`} value={query}
                  onChange={(event) => { setQuery(event.target.value); setLimit(pageSize); }} />
              </span>
            </label>
            <div className="grid min-w-0 gap-1 text-sm font-medium">
              <label htmlFor={fieldsId + "-level"}>Trình độ</label>
              <select id={fieldsId + "-level"} className={fieldClass} value={level}
                onChange={(event) => { setLevel(event.target.value as Level | "all"); setLimit(pageSize); }}>
                <option value="all">Tất cả</option>
                {vocabularyLevels.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </div>
            <div className="grid min-w-0 gap-1 text-sm font-medium">
              <label htmlFor={fieldsId + "-sort"}>Sắp xếp</label>
              <select id={fieldsId + "-sort"} className={fieldClass} value={sort}
                onChange={(event) => { setSort(event.target.value as LearnedSort); setLimit(pageSize); }}>
                <option value="recent">Mới học gần nhất</option>
                <option value="due">Sắp đến hạn</option>
                <option value="alphabetical">A → Z</option>
              </select>
            </div>
            <div className="grid min-w-0 gap-1 text-sm font-medium sm:col-span-2 lg:col-span-1">
              <label htmlFor={fieldsId + "-kind"}>Loại từ và cụm</label>
              <select id={fieldsId + "-kind"} className={fieldClass} value={kind}
                onChange={(event) => { setKind(event.target.value as KindFilter); setLimit(pageSize); }}>
                {(["all", ...vocabularyKinds] as const).map((value) => (
                  <option key={value} value={value}>{kindFilterLabels[value]}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
            <fieldset className="min-w-0">
              <legend className="mb-1 text-sm font-semibold">Ôn lại nhóm này ({rows.length.toLocaleString("vi-VN")} từ)</legend>
              <div className="flex flex-wrap gap-2">
                {reviewModes.map((mode) => (
                  <button key={mode} type="button" disabled={pending || isSearching || !rows.length}
                    className={`btn btn-secondary min-h-11 rounded-lg px-3 ${focusClass}`}
                    onClick={() => onReview(mode, rows.slice(0, sessionSize).map(({ item }) => item))}>
                    {modeLabels[mode]}
                  </button>
                ))}
              </div>
              {rows.length > sessionSize ? <p className="mt-1 text-sm text-ink-soft">Mỗi lượt ôn {sessionSize} từ đầu danh sách.</p> : null}
            </fieldset>
            <button type="button" aria-pressed={hideMeanings} disabled={!rows.length} onClick={() => {
              setHideMeanings(!hideMeanings);
              setRevealedIds(new Set());
            }} className={`${chipClass} inline-flex items-center gap-2 rounded-lg disabled:opacity-50`}>
              <EyeOff aria-hidden="true" className="size-4 shrink-0" /> Ẩn nghĩa
            </button>
          </div>
        </div>
      ) : null}

      {pending ? <p className="px-3 py-4 text-sm text-ink-soft sm:px-5" role="status">Đang tải lịch học…</p> :
        rows.length ? (
          <div className="space-y-3" aria-busy={isSearching}>
            <p className="px-3 text-sm tabular-nums text-ink-soft sm:px-5" role="status">
              Hiển thị {Math.min(limit, rows.length).toLocaleString("vi-VN")}/{rows.length.toLocaleString("vi-VN")} từ
            </p>
            <ul className="min-w-0 divide-y divide-line border-y border-line bg-panel">
              {rows.slice(0, limit).map((row) => (
                <LearnedRow key={row.item.id} row={row} now={now} reviewedToday={today.has(row.item.id)}
                  ipa={pronunciations && vocabularyPronunciationForTerm(pronunciations, row.item.term)}
                  hideMeanings={hideMeanings} revealed={revealedIds.has(row.item.id)} onToggle={() => toggleMeaning(row.item.id)} />
              ))}
            </ul>
            {rows.length > limit ? (
              <button type="button" className={`btn btn-secondary min-h-11 rounded-lg ${focusClass}`}
                onClick={() => setLimit((previous) => previous + pageSize)}>Xem thêm</button>
            ) : null}
          </div>
        ) : isSearching ? (
          <p className="px-3 py-4 text-sm text-ink-soft sm:px-5" role="status">Đang tìm từ…</p>
        ) : (
          <div className="space-y-3 border-y border-line bg-paper px-3 py-6 sm:px-5">
            <h2 className="font-serif text-xl font-semibold">
              {hasNarrowed ? "Không tìm thấy từ phù hợp" :
                filter === "due" ? "Chưa có từ đến hạn ôn" :
                !groups.all.length ? "Bạn chưa học từ nào" :
                filter === "today" ? "Hôm nay bạn chưa học hoặc ôn từ nào" : "Chưa có lượt học trong 7 ngày qua"}
            </h2>
            <div className="flex flex-wrap gap-2">
              {hasNarrowed ? <button type="button" className="btn btn-secondary min-h-11 rounded-lg" onClick={clearFilters}>Xóa bộ lọc</button> : null}
              {!groups.all.length ? (
                <button type="button" className="btn btn-primary min-h-11 rounded-lg" onClick={onStudy}>Sang Học &amp; ôn</button>
              ) : filter !== "all" ? (
                <button type="button" className="btn btn-secondary min-h-11 rounded-lg" onClick={() => {
                  clearFilters();
                  selectFilter("all");
                }}>Xem tất cả từ đã học</button>
              ) : null}
            </div>
          </div>
        )}
    </div>
  );
}
