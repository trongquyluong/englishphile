"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Keyboard, Layers, Link2, Shuffle } from "lucide-react";
import { MatchRound, type MatchGroup } from "@/components/vocabulary/MatchRound";
import { PracticeCard } from "@/components/vocabulary/PracticeCard";
import {
  buildSession, kindLabels, readProgress, shuffle, vocabularyKinds, vocabularyLevels,
  type KindFilter, type Level, type Mode, type Outcome, type PracticeStep, type VocabularyItem,
} from "@/lib/vocabulary/model";
import { getProgressSnapshot, getServerProgressSnapshot, saveReview, subscribeProgress } from "@/lib/vocabulary/progress-store";

const modeLabels: Record<Mode, string> = {
  review: "Học nhanh 5 phút",
  flashcards: "Lật thẻ",
  match: "Ghép từ với nghĩa",
  recall: "Gõ từ vào câu",
};

const extraModes = [
  { mode: "flashcards", icon: Layers, detail: "Xem câu ví dụ, tự đoán nghĩa rồi lật thẻ." },
  { mode: "match", icon: Shuffle, detail: "Nối từ và cụm với nghĩa tiếng Việt." },
  { mode: "recall", icon: Keyboard, detail: "Tự gõ đáp án, có gợi ý chữ đầu khi cần." },
] as const;

const levelDescriptions: Record<Level, string> = {
  B1: "Cụm quen thuộc về trường học, sinh hoạt và mục tiêu cá nhân.",
  B2: "Ngữ cảnh đa dạng hơn, có những kết hợp từ thường nhầm khi ôn Chuyên.",
  C1: "Cụm học thuật, lý luận và sắc thái nghĩa trong đoạn văn.",
  C2: "Cách diễn đạt tinh tế, thành ngữ và sắc thái lập luận khó.",
};

type ReviewStats = { reviewed: number; recalled: number; again: number };
type Run = {
  mode: Mode;
  steps: PracticeStep[];
  groups: MatchGroup[];
  index: number;
  stats: ReviewStats;
};

function choiceClass(active: boolean) {
  return "min-h-11 rounded-lg border px-2.5 py-2 text-sm font-medium transition-colors " +
    (active ? "border-accent bg-accent-soft text-accent-strong" : "border-line bg-panel text-foreground hover:bg-panel-muted");
}

export function VocabularyStudy({ items, initialLevel, initialKind }: {
  items: readonly VocabularyItem[];
  initialLevel: Level;
  initialKind: KindFilter;
}) {
  const [level, setLevel] = useState<Level>(initialLevel);
  const [kind, setKind] = useState<KindFilter>(initialKind);
  const [now, setNow] = useState(() => Date.now());
  const [run, setRun] = useState<Run | null>(null);
  const [share, setShare] = useState<{ type: "copied" } | { type: "manual"; url: string } | null>(null);
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const rawProgress = useSyncExternalStore(subscribeProgress, getProgressSnapshot, getServerProgressSnapshot);
  const progress = useMemo(() => readProgress(rawProgress), [rawProgress]);
  const deck = items.filter((item) => item.level === level && (kind === "all" || item.kind === kind));
  const dueCount = deck.filter((item) => progress[item.id] && progress[item.id].dueAt <= now).length;
  const learnedCount = deck.filter((item) => progress[item.id]).length;
  const recalledCount = deck.filter((item) => progress[item.id]?.stage >= 3).length;
  const sharePath = `/gym/vocabulary?level=${level}` + (kind === "all" ? "" : `&kind=${kind}`);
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

  function begin(mode: Mode) {
    const steps = buildSession(deck, progress, mode, Date.now());
    const groups: MatchGroup[] = [];
    if (mode === "match") {
      for (let index = 0; index < steps.length; index += 4) {
        const terms = steps.slice(index, index + 4).map((step) => step.item);
        groups.push({ terms, meanings: shuffle(terms) });
      }
    }
    if (steps.length) setRun({ mode, steps, groups, index: 0, stats: { reviewed: 0, recalled: 0, again: 0 } });
  }

  function review(item: VocabularyItem, outcome: Outcome) {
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
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-soft" onClick={() => setRun(null)}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Về bộ từ
          </button>
          <span className="text-sm font-medium tabular-nums text-ink-soft">{modeLabels[run.mode]} · {run.index + 1}/{total}</span>
        </div>
        <progress aria-label="Tiến độ buổi luyện" value={run.index + 1} max={total} className="h-1.5 w-full overflow-hidden rounded bg-panel-muted text-accent [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-panel-muted [&::-webkit-progress-value]:bg-accent" />
        {run.mode === "match" ? (
          <MatchRound key={run.index} group={run.groups[run.index]} onReview={review} onNext={advance} />
        ) : (
          <PracticeCard key={run.index} step={step} onReview={(outcome) => review(step.item, outcome)} onNext={advance} />
        )}
      </div>
    );
  }

  if (run) {
    return (
      <section className="mx-auto w-full max-w-2xl rounded-xl border border-line bg-panel p-5 sm:p-9" aria-labelledby="vocab-finished">
        <p className="text-sm font-semibold text-accent">{modeLabels[run.mode]}</p>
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
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <Link href="/gym" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-soft hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Về Gym
      </Link>
      <section className="grid gap-6 rounded-2xl border border-line bg-paper p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,0.75fr)] lg:items-center lg:p-9">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-accent"><BookOpen className="size-4" aria-hidden="true" /> Ôn Chuyên Anh và Học sinh giỏi</p>
          <h1 className="mt-2 font-serif text-4xl leading-tight tracking-tight text-foreground sm:text-6xl">Học từ vựng B1–C2</h1>
          <p className="mt-3 max-w-lg text-base leading-7 text-ink-soft">Học từ và cụm trong câu. Gõ lại ở ngữ cảnh mới rồi ôn đúng phần bạn hay quên.</p>
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-semibold">Trình độ</legend>
            <div className="flex flex-wrap gap-2">
              {vocabularyLevels.map((value) => (
                <button type="button" key={value} aria-pressed={level === value} className={choiceClass(level === value) + " min-w-12"} onClick={() => { setLevel(value); setShare(null); }}>
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-semibold">Loại từ và cụm</legend>
            <div className="flex flex-wrap gap-2">
              {(["all", ...vocabularyKinds] as const).map((value) => (
                <button type="button" key={value} aria-pressed={kind === value} className={choiceClass(kind === value)} onClick={() => { setKind(value); setShare(null); }}>
                  {kindLabels[value]}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="rounded-xl bg-accent-strong p-5 text-on-accent sm:p-6">
          <p className="text-sm font-medium text-on-accent/80">{level} · {kindLabels[kind]}</p>
          <h2 className="mt-1 font-serif text-3xl">Học nhanh 5 phút</h2>
          <p className="mt-2 text-sm leading-6 text-on-accent/85">{levelDescriptions[level]}</p>
          <dl className="my-4 grid grid-cols-3 gap-2 border-y border-on-accent/25 py-3 text-sm">
            <div><dd className="text-xl font-semibold">{deck.length - learnedCount}</dd><dt className="text-on-accent/85">Chưa học</dt></div>
            <div><dd className="text-xl font-semibold">{dueCount}</dd><dt className="text-on-accent/85">Đến hạn ôn</dt></div>
            <div><dd className="text-xl font-semibold">{recalledCount}</dd><dt className="text-on-accent/85">Nhớ qua 3 lượt</dt></div>
          </dl>
          <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-on-accent px-4 py-2 text-sm font-semibold text-accent-strong hover:bg-accent-soft focus-visible:outline-on-accent" onClick={() => begin("review")}>
            Bắt đầu học <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="grid gap-2 sm:grid-cols-3" aria-label="Các cách luyện khác">
        {extraModes.map(({ mode, icon: Icon, detail }) => (
          <button key={mode} type="button" onClick={() => begin(mode)} className="flex min-h-20 items-start gap-3 rounded-xl border border-line bg-panel p-4 text-left hover:border-accent/55 hover:bg-panel-muted">
            <Icon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
            <span>
              <span className="block font-semibold">{modeLabels[mode]}</span>
              <span className="mt-1 block text-sm leading-6 text-ink-soft">{detail}</span>
            </span>
          </button>
        ))}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-ink-soft">
        <p>{deck.length} từ và cụm · Miễn phí · Tiến độ lưu trên trình duyệt này</p>
        <button type="button" onClick={copyLink} className="inline-flex min-h-11 items-center gap-2 font-semibold text-accent-strong">
          <Link2 className="size-4" aria-hidden="true" /> Chia sẻ bộ này
        </button>
      </div>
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
