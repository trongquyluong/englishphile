"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { kindLabels, type Outcome, type PracticeStep } from "@/lib/vocabulary/model";
import styles from "./Flashcard.module.css";

export function Flashcard({ step, onGrade }: { step: PracticeStep; onGrade: (outcome: Outcome) => void }) {
  const { item, gapIndex } = step;
  const [flipped, setFlipped] = useState(false);
  const [before, after] = item.gaps?.[gapIndex].sentence.split("___") ?? [];
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { heading.current?.focus(); }, []);

  const face = "rounded-2xl border border-line px-5 py-5 sm:px-8 sm:py-7";
  const topic = item.topic ? ` · ${item.topic}` : "";

  return (
    <article className="space-y-3">
      <div id="vocabulary-card-faces" className={styles.scene}>
        <div className={styles.card} data-flipped={flipped}>
          <section className={`${styles.face} ${face} bg-paper`} aria-hidden={flipped} inert={flipped}>
            <p className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-ink-soft">
              <span>{item.level ?? "Chưa gắn mức"} · {kindLabels[item.kind]}{topic}</span>
              <span>Mặt trước</span>
            </p>
            <h2 ref={heading} tabIndex={-1} className="mt-3 break-words font-serif text-4xl tracking-tight outline-none sm:text-5xl" lang="en">{item.term}</h2>
            {item.gaps || item.example ? (
              <p lang="en" className="mt-5 max-w-[62ch] border-t border-line pt-4 text-base leading-7 sm:text-lg">
                {item.gaps ? <>{before}<strong className="text-accent-strong">{item.gaps[gapIndex].answers[0]}</strong>{after}</> : item.example}
              </p>
            ) : null}
          </section>
          <section className={`${styles.face} ${styles.back} ${face} bg-accent-soft`} aria-hidden={!flipped} inert={!flipped}>
            <p className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-ink-soft">
              <span>{item.source ? "Định nghĩa tiếng Anh" : "Nghĩa tiếng Việt"}</span>
              <span>Mặt sau</span>
            </p>
            <h2 lang={item.source ? "en" : "vi"} className="mt-3 break-words font-serif text-3xl leading-tight sm:text-4xl">{item.meaning}</h2>
            {item.note ? <p className="mt-4 text-sm leading-6 text-ink-soft">{item.note}</p> : null}
          </section>
        </div>
      </div>
      <p className="sr-only" role="status">{flipped ? `Mặt sau. ${item.meaning}` : "Mặt trước."}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn ${flipped ? "btn-secondary" : "btn-primary"} rounded-lg`}
          aria-controls="vocabulary-card-faces"
          onClick={() => setFlipped(!flipped)}
        >
          <RotateCcw className="size-4" aria-hidden="true" /> {flipped ? "Lật lại mặt trước" : "Lật thẻ"}
        </button>
        {flipped ? (
          <>
            <button type="button" className="btn btn-primary rounded-lg" onClick={() => onGrade("recognized")}>Đã nhớ</button>
            <button type="button" className="btn btn-secondary rounded-lg" onClick={() => onGrade("again")}>Ôn lại sau</button>
          </>
        ) : null}
      </div>
    </article>
  );
}
