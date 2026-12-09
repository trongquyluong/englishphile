"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, Link2 } from "lucide-react";
import { MatchRound, type MatchGroup } from "@/components/vocabulary/MatchRound";
import { Flashcard } from "@/components/vocabulary/Flashcard";
import { VocabularyPicker } from "@/components/vocabulary/VocabularyPicker";
import { countLevelledItems, loadLexicon } from "@/lib/vocabulary/lexicon";
import { PracticeCard } from "@/components/vocabulary/PracticeCard";
import {
  buildSession, kindLabels, matchRoundSize, readProgress, sessionSize, shuffle, vocabularyKinds, vocabularyLevels,
  type KindFilter, type Level, type Mode, type Outcome, type PracticeStep, type StudyItem,
} from "@/lib/vocabulary/model";
import { getProgressSnapshot, getServerProgressSnapshot, saveReview, subscribeProgress } from "@/lib/vocabulary/progress-store";

const modeLabels: Record<Mode, string> = {
  review: "Học & ôn",
  flashcards: "Lật thẻ",
  match: "Ghép nghĩa",
  recall: "Tự gõ",
};

type ReviewStats = { reviewed: number; recalled: number; again: number };
type Run = {
  mode: Mode;
  steps: PracticeStep[];
  groups: MatchGroup[];
  index: number;
  itemCount: number;
  stats: ReviewStats;
};

export function VocabularyStudy({ items, initialLevel, initialKind }: {
  items: readonly StudyItem[];
  initialLevel: Level;
  initialKind: KindFilter;
}) {
  const [level, setLevel] = useState<Level>(initialLevel);
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [now, setNow] = useState(() => Date.now());
  const [run, setRun] = useState<Run | null>(null);
  const [tab, setTab] = useState<"study" | "custom">("study");
  const [mode, setMode] = useState<Mode>("review");
  const [expansion, setExpansion] = useState<StudyItem[]>([]);
  const tabId = useId();
  const [picked, setPicked] = useState<StudyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<Mode | null>(null);
  const loadingGuard = useRef(false);
  const [share, setShare] = useState<{ type: "copied" } | { type: "manual"; url: string } | null>(null);
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const rawProgress = useSyncExternalStore(subscribeProgress, getProgressSnapshot, getServerProgressSnapshot);
  const progress = useMemo(() => readProgress(rawProgress), [rawProgress]);
  const studyBank = useMemo(() => [...items, ...expansion], [items, expansion]);
  const deck = useMemo(() => studyBank.filter((item) => item.level === level && (kind === "all" || item.kind === kind)), [studyBank, level, kind]);
  const availableCount = items.filter((item) => item.level === level && (kind === "all" || item.kind === kind)).length + countLevelledItems(level, kind);
  const dueCount = deck.filter((item) => progress[item.id] && progress[item.id].dueAt <= now).length;
  const learnedCount = deck.filter((item) => progress[item.id]).length;
  const freshCount = Math.max(0, availableCount - learnedCount);
  const hasExpansionProgress = useMemo(() => {
    const curatedIds = new Set(items.map((item) => item.id));
    return Object.keys(progress).some((id) => !curatedIds.has(id));
  }, [items, progress]);

  useEffect(() => {
    if (!hasExpansionProgress) return;
    let active = true;
    void loadLexicon("levelled").then((data) => {
      if (active) setExpansion(data);
    }).catch(() => { /* Starting a session can retry the bank request. */ });
    return () => { active = false; };
  }, [hasExpansionProgress]);
  const sharePath = `/vocabulary?level=${level}` + (kind === "all" ? "" : `&kind=${kind}`);
  const total = run?.mode === "match" ? run.groups.length : run?.steps.length ?? 0;
  const finished = run !== null && run.index >= total;

  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (finished) summaryHeading.current?.focus();
  }, [finished]);

  function startRun(mode: Mode, selection: readonly StudyItem[]) {
    const steps = buildSession(selection, progress, mode, Date.now());
    const groups: MatchGroup[] = [];
    if (mode === "match") {
      for (let index = 0; index < steps.length; index += matchRoundSize) {
        const terms = steps.slice(index, index + matchRoundSize).map((step) => step.item);
        groups.push({ terms, meanings: shuffle(terms) });
      }
    }
    if (steps.length) {
      const itemCount = new Set(steps.map((step) => step.item.id)).size;
      setRun({ mode, steps, groups, index: 0, itemCount, stats: { reviewed: 0, recalled: 0, again: 0 } });
    }
  }

  function startRecommended(mode: Mode, selection: readonly StudyItem[]) {
    const time = Date.now();
    const due = selection.filter((item) => progress[item.id]?.dueAt <= time);
    const fresh = selection.filter((item) => !progress[item.id]);
    startRun(mode, due.length ? due : fresh.length ? fresh : selection);
  }

  async function begin(mode: Mode) {
    if (loadingGuard.current) return;
    setLoadError(null);
    if (expansion.length || (!hasExpansionProgress && (dueCount || deck.filter((item) => !progress[item.id]).length >= sessionSize))) {
      startRecommended(mode, deck);
      return;
    }
    loadingGuard.current = true;
    setLoading(true);
    try {
      const data = await loadLexicon("levelled");
      setExpansion(data);
      const selection = [...items, ...data].filter((item) => item.level === level && (kind === "all" || item.kind === kind));
      startRecommended(mode, selection);
    } catch {
      setLoadError(mode);
    } finally {
      loadingGuard.current = false;
      setLoading(false);
    }
  }

  function togglePick(item: StudyItem) {
    setPicked((previous) => {
      if (previous.some((candidate) => candidate.id === item.id)) return previous.filter((candidate) => candidate.id !== item.id);
      return previous.length >= sessionSize ? previous : [...previous, item];
    });
  }

  function review(item: StudyItem, outcome: Outcome) {
    saveReview(item.id, outcome);
    setNow(Date.now());
    setRun((previous) => previous && ({
      ...previous,
      stats: {
        reviewed: previous.stats.reviewed + 1,
        recalled: previous.stats.recalled + Number(outcome === "recalled"),
        again: previous.stats.again + Number(outcome === "again"),
      },
    }));
  }

  function advance() {
    setRun((previous) => previous && ({ ...previous, index: previous.index + 1 }));
  }

  async function copyLink() {
    const url = new URL(sharePath, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setShare({ type: "copied" });
    } catch {
      setShare({ type: "manual", url });
    }
  }

  if (run && run.index < total) {
    const step = run.steps[run.index];
    return (
      <div data-seasonal-page className="mx-auto grid w-full max-w-3xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-soft" onClick={() => setRun(null)}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Về bộ từ
          </button>
          <span className="text-sm font-medium tabular-nums text-ink-soft">{modeLabels[run.mode]} · {run.itemCount} mục · {run.index + 1}/{total}</span>
        </div>
        <progress aria-label="Tiến độ buổi luyện" value={run.index + 1} max={total} className="h-1.5 w-full overflow-hidden rounded bg-panel-muted text-accent [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-panel-muted [&::-webkit-progress-value]:bg-accent" />
        {run.mode === "match" ? (
          <MatchRound key={run.index} group={run.groups[run.index]} onReview={review} onNext={advance} />
        ) : step.activity === "flashcard" ? (
          <Flashcard key={run.index} step={step} onGrade={(outcome) => { review(step.item, outcome); advance(); }} />
        ) : (
          <PracticeCard key={run.index} step={step} onReview={(outcome) => review(step.item, outcome)} onNext={advance} />
        )}
      </div>
    );
  }

  if (run) {
    return (
      <section data-seasonal-page className="mx-auto w-full max-w-2xl rounded-xl border border-line bg-panel p-5 sm:p-9" aria-labelledby="vocab-finished">
        <p className="text-sm font-semibold text-accent">{modeLabels[run.mode]} · {run.itemCount} mục</p>
        <h2 id="vocab-finished" ref={summaryHeading} tabIndex={-1} className="mt-2 font-serif text-4xl tracking-tight outline-none">Xong buổi học</h2>
        <dl className="my-6 grid gap-2 border-y border-line py-4 text-sm sm:grid-cols-3">
          <div><dt>Lượt đã luyện</dt><dd className="mt-1 text-2xl font-semibold">{run.stats.reviewed}</dd></div>
          {run.mode === "recall" || run.mode === "review" ? <div><dt>Tự gõ đúng</dt><dd className="mt-1 text-2xl font-semibold">{run.stats.recalled}</dd></div> : null}
          <div><dt>Lượt cần ôn lại</dt><dd className="mt-1 text-2xl font-semibold">{run.stats.again}</dd></div>
        </dl>
        <p className="text-sm leading-6 text-ink-soft">Lịch ôn đã cập nhật trên trình duyệt này.</p>
        <button type="button" className="btn btn-primary mt-5 rounded-lg" onClick={() => setRun(null)}>Về bộ từ</button>
      </section>
    );
  }

  return (
    <div data-seasonal-page className="mx-auto w-full max-w-5xl space-y-6">
      <header className="border-b border-line pb-5">
        <h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Từ vựng B1–C2</h1>
      </header>
      <div role="tablist" aria-label="Cách học từ vựng" className="flex gap-4 border-b border-line" onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? "study" : event.key === "End" ? "custom" : tab === "study" ? "custom" : "study";
        setTab(next);
        document.getElementById(tabId + "-" + next)?.focus();
      }}>
        {(["study", "custom"] as const).map((value) => (
          <button key={value} id={tabId + "-" + value} type="button" role="tab"
            aria-selected={tab === value} aria-controls={tabId + "-" + value + "-panel"}
            tabIndex={tab === value ? 0 : -1}
            className="min-h-11 border-b-2 border-transparent px-1 text-sm font-semibold text-ink-soft aria-selected:border-accent aria-selected:text-accent-strong"
            onClick={() => setTab(value)}>
            {value === "study" ? "Học & ôn" : "Tự chọn từ"}
          </button>
        ))}
      </div>

      <section role="tabpanel" id={tabId + "-study-panel"} aria-labelledby={tabId + "-study"} hidden={tab !== "study"}>
        <div className="grid gap-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="seasonal-paper rounded-xl border border-line bg-paper p-5 sm:p-7">
            <p className="text-sm font-medium text-accent-strong">{level} · {kindLabels[kind]}</p>
            <h2 className="mt-2 font-serif text-3xl tracking-tight">
              {dueCount ? "Ôn " + Math.min(dueCount, sessionSize) + " mục đến hạn" :
                freshCount ? "Học " + Math.min(freshCount, sessionSize) + " mục mới" : learnedCount ? "Ôn lại bộ từ" : "Chưa có mục phù hợp"}
            </h2>
            <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-3 border-y border-line py-4 text-sm">
              <div><dt className="text-ink-soft">Đã học</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{learnedCount}</dd></div>
              <div><dt className="text-ink-soft">Đến hạn ôn</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{dueCount}</dd></div>
              <div><dt className="text-ink-soft">Chưa học</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{freshCount}</dd></div>
            </dl>
            <button type="button" className="btn btn-primary mt-5" disabled={loading || !availableCount} onClick={() => void begin(mode)}>
              {loading ? "Đang chuẩn bị…" : dueCount || !freshCount ? "Ôn ngay" : "Bắt đầu học"}
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <fieldset className="min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5">
            <legend className="px-1 text-sm font-semibold">Chọn nội dung</legend>
            <div className="grid gap-3">
              <label className="grid gap-1.5 text-sm font-medium">
                Trình độ
                <select className="field min-w-0" value={level} disabled={loading}
                  onChange={(event) => { setLevel(event.target.value as Level); setShare(null); setLoadError(null); }}>
                  {vocabularyLevels.map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">
                Loại từ và cụm
                <select className="field min-w-0" value={kind} disabled={loading}
                  onChange={(event) => { setKind(event.target.value as KindFilter); setShare(null); setLoadError(null); }}>
                  {(["all", ...vocabularyKinds] as const).map((value) => <option key={value} value={value}>{kindLabels[value]}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-ink-soft">
                Cách luyện
                <select className="field min-w-0" value={mode} disabled={loading} onChange={(event) => setMode(event.target.value as Mode)}>
                  {(Object.keys(modeLabels) as Mode[]).map((value) => <option key={value} value={value}>{modeLabels[value]}</option>)}
                </select>
              </label>
            </div>
          </fieldset>
        </div>
        {loadError ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm" role="status">
            <p>Chưa tải được mục bổ sung.</p>
            <button type="button" className="btn btn-secondary" onClick={() => void begin(loadError)}>Thử lại</button>
            {deck.length ? <button type="button" className="btn btn-ghost" onClick={() => startRecommended(loadError, deck)}>Học mục có sẵn</button> : null}
          </div>
        ) : null}
        <button type="button" onClick={copyLink} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent-strong">
          <Link2 className="size-4" aria-hidden="true" /> Chia sẻ bộ từ
        </button>
      </section>
      <section role="tabpanel" id={tabId + "-custom-panel"} aria-labelledby={tabId + "-custom"} hidden={tab !== "custom"} className="rounded-xl border border-line bg-panel p-4 sm:p-6">
        {tab === "custom" ? <VocabularyPicker curated={items} initialLevel={level} initialKind={kind}
          selected={picked} onSelect={togglePick} onClear={() => setPicked([])} onBegin={(selectionMode) => startRun(selectionMode, picked)} /> : null}
      </section>
      {share ? (
        <div className="space-y-2">
          <p role="status" className="text-sm text-ink-soft">{share.type === "copied" ? "Đã sao chép link bộ này." : "Chọn và sao chép đường dẫn bên dưới."}</p>
          {share.type === "manual" ? (
            <input aria-label="Đường dẫn bộ từ" readOnly value={share.url} className="field min-h-11 w-full max-w-lg" onFocus={(event) => event.currentTarget.select()} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
