"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import type { Outcome, VocabularyItem } from "@/lib/vocabulary/model";

export type MatchGroup = { terms: VocabularyItem[]; meanings: VocabularyItem[] };

type MatchRoundProps = {
  group: MatchGroup;
  onReview: (item: VocabularyItem, outcome: Outcome) => void;
  onNext: () => void;
};

export function MatchRound({ group, onReview, onNext }: MatchRoundProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [missed, setMissed] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const terms = useRef<HTMLFieldSetElement>(null);
  const complete = matched.length === group.terms.length;
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (complete) nextButton.current?.focus();
    else if (matched.length) terms.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
  }, [complete, matched.length]);

  function chooseMeaning(item: VocabularyItem) {
    if (!selected || matched.includes(item.id)) return;
    if (item.id !== selected) {
      setMissed((prior) => prior.includes(selected) ? prior : [...prior, selected]);
      setMessage("Cặp này chưa khớp. Thử một nghĩa khác.");
      return;
    }
    setMatched((prior) => [...prior, item.id]);
    setSelected(null);
    setMessage(`Đúng: ${item.term} — ${item.meaning}.`);
    onReview(item, missed.includes(item.id) ? "again" : "recognized");
  }

  const button = "flex min-h-14 w-full items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-left text-sm leading-5 break-words sm:px-4 sm:py-3";

  return (
    <section className="rounded-xl border border-line bg-panel p-4 sm:p-7">
      <h2 ref={heading} tabIndex={-1} className="w-fit scroll-mt-28 font-serif text-3xl tracking-tight outline-none">Ghép từ với nghĩa</h2>
      <p className="mt-2 text-sm leading-6 text-ink-soft">Chọn một từ hoặc cụm, rồi chọn nghĩa tương ứng.</p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-4">
        <fieldset ref={terms} className="min-w-0 space-y-2">
          <legend className="mb-2 text-sm font-semibold">Từ và cụm</legend>
          {group.terms.map((item) => {
            const done = matched.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                lang="en"
                disabled={done}
                aria-pressed={selected === item.id}
                className={button + (done ? " border-line bg-panel-muted text-ink-soft" : selected === item.id ? " border-accent bg-accent-soft font-semibold" : " border-line bg-panel hover:bg-panel-muted")}
                onClick={() => { setSelected(item.id); setMessage(""); }}
              >
                {item.term}{done ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </fieldset>
        <fieldset className="min-w-0 space-y-2">
          <legend className="mb-2 text-sm font-semibold">Nghĩa tiếng Việt</legend>
          {group.meanings.map((item) => {
            const done = matched.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={done || !selected}
                className={button + (done ? " border-line bg-panel-muted text-ink-soft" : " border-line bg-panel enabled:hover:bg-panel-muted")}
                onClick={() => chooseMeaning(item)}
              >
                {item.meaning}{done ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </fieldset>
      </div>
      <p role="status" className="mt-4 min-h-8 text-sm leading-6 text-ink-soft">{message || `Đã ghép ${matched.length}/${group.terms.length} cặp.`}</p>
      {complete ? <button ref={nextButton} type="button" className="btn btn-primary mt-2 rounded-lg" onClick={onNext}>Tiếp theo <ArrowRight className="size-4" aria-hidden="true" /></button> : null}
    </section>
  );
}
