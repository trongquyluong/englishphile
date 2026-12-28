"use client";

import { VocabularyKindSelect } from "@/components/vocabulary/VocabularyKindSelect";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { STREAK_ACTIVITY_EVENT } from "@/lib/streak/logic";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, Link2 } from "lucide-react";
import { MatchRound } from "@/components/vocabulary/MatchRound";
import { Flashcard } from "@/components/vocabulary/Flashcard";
import { VocabularyLearned } from "@/components/vocabulary/VocabularyLearned";
import { VocabularyPicker } from "@/components/vocabulary/VocabularyPicker";
import { groupLearnedVocabulary, type LearnedFilter } from "@/lib/vocabulary/learned";
import { loadLexicon } from "@/lib/vocabulary/lexicon";
import { PracticeCard } from "@/components/vocabulary/PracticeCard";
import {
  buildMatchGroups, buildSession, kindFilterLabels, partitionStudyDeck, readProgress, sessionSize, vocabularyLevels,
  type KindFilter, type Level, type MatchGroup, type Mode, type Outcome, type PracticeStep, type StudyItem,
} from "@/lib/vocabulary/model";
import { getProgressSnapshot, getServerProgressSnapshot, saveReview, subscribeProgress } from "@/lib/vocabulary/progress-store";
import { createVocabularyProgressSync } from "@/lib/vocabulary/progress-sync";

const modeLabels: Record<Mode, string> = {
  review: "Học & ôn",
  flashcards: "Lật thẻ",
  match: "Ghép nghĩa",
  recall: "Tự gõ",
};

const formatCount = new Intl.NumberFormat("vi-VN");
const countSkeleton = <span aria-hidden="true" className="block h-4 w-9 rounded-sm bg-line" />;

const otherModes = ["flashcards", "match", "recall"] as const;
const studyTabs = ["study", "custom", "learned"] as const;
type StudyTab = (typeof studyTabs)[number];
const tabLabels: Record<StudyTab, string> = { study: "Học & ôn", custom: "Tự chọn từ", learned: "Từ đã học" };
const statButtonClass = "flex min-h-11 min-w-0 flex-col items-start rounded text-left hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-wait";

type ReviewStats = { reviewed: number; recalled: number };
type Run = {
  mode: Mode;
  steps: PracticeStep[];
  groups: MatchGroup[];
  index: number;
  itemCount: number;
  stats: ReviewStats;
  missed: StudyItem[];
};

type BankState = { items: StudyItem[] } | { error: true } | null;

export function VocabularyStudy({ items, initialLevel, initialKind, ownerId, reviewDue = false }: {
  items: readonly StudyItem[];
  initialLevel: Level;
  initialKind: KindFilter;
  ownerId?: string;
  reviewDue?: boolean;
}) {
  const [level, setLevel] = useState<Level>(initialLevel);
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [now, setNow] = useState(() => Date.now());
  const [run, setRun] = useState<Run | null>(null);
  const [tab, setTab] = useState<StudyTab>("study");
  const [learnedFilter, setLearnedFilter] = useState<LearnedFilter>("all");
  const [bank, setBank] = useState<BankState>(null);
  const [referenceBank, setReferenceBank] = useState<BankState>(null);
  const [settledOwner, setSettledOwner] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const tabId = useId();
  const [picked, setPicked] = useState<StudyItem[]>([]);
  const [share, setShare] = useState<{ type: "copied" } | { type: "manual"; url: string } | null>(null);
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const activitySent = useRef(false);
  const handledDueLink = useRef(false);
  const sync = useRef<ReturnType<typeof createVocabularyProgressSync> | null>(null);
  const syncCatalog = useRef<ReadonlyMap<string, StudyItem>>(new Map());
  const subscribe = useCallback((onChange: () => void) => subscribeProgress(onChange, ownerId), [ownerId]);
  const snapshot = useCallback(() => getProgressSnapshot(ownerId), [ownerId]);
  const rawProgress = useSyncExternalStore(subscribe, snapshot, getServerProgressSnapshot);
  const progress = useMemo(() => readProgress(rawProgress), [rawProgress]);
  const studyBank = useMemo(() => bank && "items" in bank ? [...items, ...bank.items] : items, [bank, items]);
  const deck = useMemo(() => studyBank.filter((item) =>
    item.level === level && (kind === "all" || item.kind === kind),
  ), [studyBank, level, kind]);
  const { due, fresh } = partitionStudyDeck(deck, progress, now);
  const loading = bank === null;
  const loadError = bank && "error" in bank;
  const progressReady = !ownerId || settledOwner === ownerId;
  const reviewCatalog = useMemo(() => {
    const catalog = new Map(studyBank.map((item) => [item.id, item]));
    if (referenceBank && "items" in referenceBank) {
      for (const item of referenceBank.items) if (!catalog.has(item.id)) catalog.set(item.id, item);
    }
    return catalog;
  }, [studyBank, referenceBank]);
  const { groups: learnedGroups, hasUnloadedItems, hasUnloadedDue } = useMemo(
    () => groupLearnedVocabulary(reviewCatalog, progress, now), [reviewCatalog, progress, now],
  );
  const dueItems = useMemo(() => learnedGroups.due.map(({ item }) => item), [learnedGroups.due]);
  const loadReference = !loading && progressReady && hasUnloadedItems && referenceBank === null;
  const awaitingDue = loading || !progressReady || (loadReference && hasUnloadedDue && dueItems.length < sessionSize);
  const awaitingLearned = loading || !progressReady || loadReference;

  useEffect(() => {
    let active = true;
    void loadLexicon("levelled").then(
      (data) => { if (active) setBank({ items: data }); },
      () => { if (active) setBank({ error: true }); },
    );
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!loadReference) return;
    let active = true;
    void loadLexicon("reference").then(
      (data) => { if (active) setReferenceBank({ items: data }); },
      () => { if (active) setReferenceBank({ error: true }); },
    );
    return () => { active = false; };
  }, [loadReference]);

  useEffect(() => {
    if (!ownerId) return;
    const client = createVocabularyProgressSync(ownerId, (id) => syncCatalog.current.has(id));
    sync.current = client;
    let active = true;
    const reconcile = () => {
      void client.reconcile().finally(() => { if (active) setSettledOwner(ownerId); });
    };
    reconcile();
    window.addEventListener("online", reconcile);
    window.addEventListener("focus", reconcile);
    window.addEventListener("pagehide", client.flushOnExit);
    return () => {
      active = false;
      window.removeEventListener("online", reconcile);
      window.removeEventListener("focus", reconcile);
      window.removeEventListener("pagehide", client.flushOnExit);
      client.flushOnExit();
      client.dispose();
      sync.current = null;
    };
  }, [ownerId]);
  useEffect(() => {
    syncCatalog.current = reviewCatalog;
    void sync.current?.reconcile();
  }, [reviewCatalog]);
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

  useEffect(() => {
    if (!ownerId || !finished || activitySent.current) return;
    activitySent.current = true;
    void sync.current?.flush(true);
    void fetch("/api/streak/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "vocabulary" }),
      keepalive: true,
    }).then((response) => {
      if (response.ok) window.dispatchEvent(new Event(STREAK_ACTIVITY_EVENT));
    }).catch(() => {
      // The vocabulary progress already lives on this device.
    });
  }, [finished, ownerId]);

  const startRun = useCallback((mode: Mode, selection: readonly StudyItem[]) => {
    const steps = buildSession(selection, progress, mode, Date.now());
    if (steps.length) {
      handledDueLink.current = true;
      activitySent.current = false;
      const itemCount = new Set(steps.map((step) => step.item.id)).size;
      setRun({ mode, steps, groups: mode === "match" ? buildMatchGroups(steps) : [], index: 0, itemCount,
        stats: { reviewed: 0, recalled: 0 }, missed: [] });
    }
  }, [progress]);

  useEffect(() => {
    if (!reviewDue || awaitingDue || !dueItems.length || handledDueLink.current) return;
    const timer = window.setTimeout(() => startRun("review", dueItems), 0);
    return () => window.clearTimeout(timer);
  }, [reviewDue, awaitingDue, dueItems, startRun]);

  function startRecommended(mode: Mode) {
    const { due, fresh } = partitionStudyDeck(deck, progress, Date.now());
    startRun(mode, due.length ? due : fresh.length ? fresh : deck);
  }

  function retryBank() {
    setBank(null);
    if (referenceBank && "error" in referenceBank) setReferenceBank(null);
    setLoadAttempt((attempt) => attempt + 1);
  }

  function togglePick(item: StudyItem) {
    setPicked((previous) => {
      if (previous.some((candidate) => candidate.id === item.id)) return previous.filter((candidate) => candidate.id !== item.id);
      return previous.length >= sessionSize ? previous : [...previous, item];
    });
  }

  function review(item: StudyItem, outcome: Outcome) {
    const entry = saveReview(item.id, outcome, ownerId);
    sync.current?.enqueue(entry);
    setNow(Date.now());
    setRun((previous) => previous && ({
      ...previous,
      stats: {
        reviewed: previous.stats.reviewed + 1,
        recalled: previous.stats.recalled + Number(outcome === "recalled"),
      },
      missed: outcome === "again" && !previous.missed.some(({ id }) => id === item.id)
        ? [...previous.missed, item] : previous.missed,
    }));
  }

  function focusTab(next: StudyTab) {
    setTab(next);
    document.getElementById(tabId + "-" + next)?.focus();
  }

  function openLearned(filter: LearnedFilter) {
    setLearnedFilter(filter);
    focusTab("learned");
  }

  function returnToDeck() {
    setRun(null);
    requestAnimationFrame(() => document.getElementById(tabId + "-" + tab)?.focus());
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

  let session = null;
  if (run && run.index < total) {
    const step = run.steps[run.index];
    session = (
      <div data-seasonal-page className="mx-auto grid w-full min-w-0 max-w-3xl gap-4">
        <h1 className="sr-only">{modeLabels[run.mode]}</h1>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-soft" onClick={returnToDeck}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Về bộ từ
          </button>
          <span className="text-sm font-medium tabular-nums text-ink-soft">{formatCount.format(run.itemCount)} mục · {run.mode === "match" ? "Vòng" : "Bước"} {run.index + 1}/{total}</span>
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
  } else if (run) {
    session = (
      <section data-seasonal-page className="mx-auto w-full max-w-2xl border-y border-line bg-paper p-5 sm:p-9" aria-labelledby="vocab-finished">
        <p className="text-sm font-semibold text-accent">{modeLabels[run.mode]} · {formatCount.format(run.itemCount)} mục</p>
        <h1 id="vocab-finished" ref={summaryHeading} tabIndex={-1} className="mt-2 font-serif text-4xl tracking-tight outline-none">Xong buổi học</h1>
        <dl className="my-6 grid gap-2 border-y border-line py-4 text-sm sm:grid-cols-3">
          <div><dt>Lượt đã luyện</dt><dd className="mt-1 font-serif text-3xl font-semibold tabular-nums">{run.stats.reviewed}</dd></div>
          {run.mode === "recall" || run.mode === "review" ? <div><dt>Tự gõ đúng</dt><dd className="mt-1 font-serif text-3xl font-semibold tabular-nums">{run.stats.recalled}</dd></div> : null}
          <div><dt>Mục cần ôn lại</dt><dd className="mt-1 font-serif text-3xl font-semibold tabular-nums">{formatCount.format(run.missed.length)}</dd></div>
        </dl>
        <p className="text-sm leading-6 text-ink-soft">Lịch ôn đã cập nhật trên trình duyệt này.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {run.missed.length ? (
            <button type="button" className="btn btn-primary rounded-lg"
              onClick={() => startRun(run.mode === "review" ? "recall" : run.mode, run.missed)}>Ôn lại mục vừa sai</button>
          ) : null}
          <button type="button" className={`btn ${run.missed.length ? "btn-secondary" : "btn-primary"} rounded-lg`} onClick={returnToDeck}>Về bộ từ</button>
        </div>
      </section>
    );
  }

  const actionLabel = due.length ? `Ôn ${Math.min(due.length, sessionSize)} mục đến hạn`
    : fresh.length ? `Học ${Math.min(fresh.length, sessionSize)} mục mới` : "Ôn lại";
  const optionsId = `${tabId}-options`;

  const browse = (
    <div data-seasonal-page hidden={run !== null} className="mx-auto w-full min-w-0 max-w-5xl space-y-6">
      <header className="page-intro">
        <div>
          <h1 className="page-title">Từ vựng B1–C2</h1>
          <p className="page-description">Ôn từ đến hạn, học từ mới hoặc chọn bộ từ để luyện.</p>
        </div>
      </header>
      <div role="tablist" aria-label="Cách học từ vựng" className="flex gap-2 border-b border-line sm:gap-4" onKeyDown={(event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const offset = event.key === "ArrowLeft" ? -1 : 1;
        const next = event.key === "Home" ? "study" : event.key === "End" ? "learned" :
          studyTabs[(studyTabs.indexOf(tab) + offset + studyTabs.length) % studyTabs.length];
        focusTab(next);
      }}>
        {studyTabs.map((value) => (
          <button key={value} id={tabId + "-" + value} type="button" role="tab"
            aria-selected={tab === value} aria-controls={tabId + "-" + value + "-panel"}
            tabIndex={tab === value ? 0 : -1}
            className="min-h-11 min-w-0 border-b-2 border-transparent px-1 text-sm font-semibold text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-selected:border-accent aria-selected:text-accent-strong"
            onClick={() => setTab(value)}>
            {tabLabels[value]}
            {value === "learned" && learnedGroups.all.length > 0 ? (
              <span className="ml-1 rounded bg-panel-muted px-1.5 py-0.5 text-xs tabular-nums text-foreground">
                {formatCount.format(learnedGroups.all.length)}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <section role="tabpanel" id={tabId + "-study-panel"} aria-labelledby={tabId + "-study"} hidden={tab !== "study"} className="space-y-4">
        {!loading && dueItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-line py-3">
            <button type="button" className="btn btn-secondary min-h-11" onClick={() => startRun("review", dueItems)}>
              Ôn {formatCount.format(dueItems.length)} từ đến hạn
            </button>
            <p className="text-sm text-ink-soft">Tối đa {sessionSize} từ mỗi lượt.</p>
          </div>
        )}
        {reviewDue && awaitingDue && <p role="status" className="text-sm text-ink-soft">Đang chuẩn bị lượt ôn đến hạn…</p>}
        {reviewDue && !awaitingDue && dueItems.length === 0 && (
          hasUnloadedDue && (loadError || (referenceBank && "error" in referenceBank)) ? (
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft" role="status">
              Chưa tải được các từ cần ôn.
              <button type="button" className="btn btn-secondary min-h-11" onClick={retryBank}>Thử tải lại</button>
            </div>
          ) : <p className="text-sm text-ink-soft" role="status">Hiện chưa có từ nào đến hạn ôn.</p>
        )}
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:gap-6">
          <section aria-labelledby={`${tabId}-today`} className="study-panel min-h-[17rem] p-4 sm:min-h-[18.5rem] sm:p-7">
            <p className="text-sm font-medium text-accent-strong">{level} · {kindFilterLabels[kind]}</p>
            <h2 id={`${tabId}-today`} className="section-title mt-2">Buổi học hôm nay</h2>
            {loading ? <p className="sr-only" role="status">Đang tải bộ từ…</p> : null}
            {loadError ? (
              <div className="mt-4 flex flex-wrap items-center gap-x-3 text-sm">
                <p role="status">Chưa tải được mục bổ sung{deck.length ? ". Số liệu bên dưới tính theo mục có sẵn." : "."}</p>
                <button type="button" className="btn btn-secondary" onClick={retryBank}>Thử tải lại</button>
              </div>
            ) : null}
            <div className="mt-5 grid grid-cols-3 gap-2 border-y border-line py-3 text-sm sm:gap-4" aria-busy={loading} aria-live="polite">
              <button type="button" className={statButtonClass} disabled={awaitingLearned}
                aria-controls={tabId + "-learned-panel"} onClick={() => openLearned("due")}>
                <span className="text-ink-soft">Đến hạn ôn</span>
                <span className="mt-1 flex h-7 items-center gap-1.5 text-xl font-semibold tabular-nums">
                  {loading ? countSkeleton : <>{formatCount.format(learnedGroups.due.length)} <ArrowUpRight className="size-3 shrink-0 text-ink-soft" aria-hidden="true" /></>}
                </span>
              </button>
              <div className="min-w-0">
                <span className="text-ink-soft">Chưa học trong bộ</span>
                <span className="mt-1 flex h-7 items-center text-xl font-semibold tabular-nums">{loading ? countSkeleton : formatCount.format(fresh.length)}</span>
              </div>
              <button type="button" className={statButtonClass} disabled={awaitingLearned}
                aria-controls={tabId + "-learned-panel"} onClick={() => openLearned(learnedGroups.today.length ? "today" : "all")}>
                <span className="text-ink-soft">Đã học</span>
                <span className="mt-1 flex h-7 items-center gap-1.5 text-xl font-semibold tabular-nums">
                  {loading ? countSkeleton : <>{formatCount.format(learnedGroups.all.length)} <ArrowUpRight className="size-3 shrink-0 text-ink-soft" aria-hidden="true" /></>}
                </span>
              </button>
              <p className="col-span-3 text-xs text-ink-soft">Đến hạn ôn và đã học tính trên tất cả bộ từ.</p>
            </div>
            <div className="mt-5 flex min-h-11 items-center">
              {loading ? (
                <div aria-hidden="true" className="h-11 w-44 max-w-full rounded-full bg-panel-muted" />
              ) : deck.length ? (
                <button type="button" className="btn btn-primary" onClick={() => startRecommended("review")}>
                  {actionLabel}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                </button>
              ) : <p className="text-sm text-ink-soft" role="status">Chưa có mục phù hợp với bộ lọc này.</p>}
            </div>
          </section>
          <div className="study-panel px-4 pt-0 sm:px-5">
            <button type="button" aria-expanded={optionsOpen} aria-controls={optionsId}
              className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm font-semibold md:hidden"
              onClick={() => setOptionsOpen(!optionsOpen)}>
              Tùy chọn buổi học <ChevronDown className={`size-4 shrink-0 ${optionsOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <h2 className="hidden pt-5 font-serif text-xl font-semibold md:block">Tùy chọn buổi học</h2>
            <div id={optionsId} className={`min-w-0 space-y-4 pb-4 pt-3 md:block md:pb-5 ${optionsOpen ? "block" : "hidden"}`}>
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-medium">Trình độ</legend>
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {vocabularyLevels.map((value) => (
                    <label key={value} className="relative min-w-0 cursor-pointer">
                      <input className="peer sr-only" type="radio" name={`${tabId}-level`} value={value} checked={value === level}
                        onChange={() => { setLevel(value); setShare(null); }} />
                      <span className="flex min-h-[44px] items-center justify-center rounded-lg border border-control-line px-1 text-sm font-semibold peer-checked:border-accent peer-checked:bg-accent-soft peer-checked:text-accent-strong peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
                        {value}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="grid min-w-0 gap-2 text-sm font-medium">
                Loại từ và cụm
                <VocabularyKindSelect value={kind} onChange={(value) => { setKind(value); setShare(null); }} />
              </label>
              <fieldset className="min-w-0 border-t border-line pt-3">
                <legend className="pr-2 text-sm font-medium">Cách luyện khác</legend>
                <div className="flex flex-wrap gap-2">
                  {otherModes.map((mode) => (
                    <button key={mode} type="button" className="btn btn-secondary min-h-[44px] whitespace-normal rounded-lg"
                      disabled={loading || !deck.length} onClick={() => startRecommended(mode)}>{modeLabels[mode]}</button>
                  ))}
                </div>
              </fieldset>
            </div>
          </div>
        </div>
        <button type="button" onClick={copyLink} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent-strong">
          <Link2 className="size-4" aria-hidden="true" /> Chia sẻ bộ từ
        </button>
      </section>
      <section role="tabpanel" id={tabId + "-custom-panel"} aria-labelledby={tabId + "-custom"} hidden={tab !== "custom"} className="min-w-0">
        {tab === "custom" && !run ? <VocabularyPicker curated={items} initialLevel={level} initialKind={kind}
          selected={picked} onSelect={togglePick} onClear={() => setPicked([])} onBegin={(selectionMode) => startRun(selectionMode, picked)} /> : null}
      </section>
      <section role="tabpanel" id={tabId + "-learned-panel"} aria-labelledby={tabId + "-learned"} hidden={tab !== "learned"} className="min-w-0">
        {tab === "learned" ? (
          <div className="space-y-4">
            {!awaitingLearned && (loadError || (referenceBank && "error" in referenceBank)) ? (
              <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft" role="status">
                Chưa tải được một phần bộ từ.
                <button type="button" className="btn btn-secondary min-h-11" onClick={retryBank}>Thử tải lại</button>
              </div>
            ) : null}
            <VocabularyLearned groups={learnedGroups} filter={learnedFilter} now={now} pending={awaitingLearned}
              modeLabels={modeLabels} onFilter={setLearnedFilter} onStudy={() => focusTab("study")} onReview={startRun} />
          </div>
        ) : null}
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

  return <>{session}{browse}</>;
}
