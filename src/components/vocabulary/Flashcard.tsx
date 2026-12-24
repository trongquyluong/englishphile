"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { PronunciationButtons } from "@/components/vocab/PronunciationButtons";
import { kindLabels, meaningLanguage, vocabularyMeaning, type Outcome, type PracticeStep } from "@/lib/vocabulary/model";
import styles from "./Flashcard.module.css";

export function Flashcard({ step, onGrade }: { step: PracticeStep; onGrade: (outcome: Outcome) => void }) {
  const { item, gapIndex } = step;
  const [flipped, setFlipped] = useState(false);
  const gap = item.gaps?.[gapIndex];
  const example = gap ? gap.sentence.replace("___", gap.answers[0]) : item.example;
  const language = meaningLanguage(item);
  const meaning = vocabularyMeaning(item);
  const heading = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLElement>(null);

  useEffect(() => { heading.current?.focus(); }, []);

  const face = "border-y border-line px-4 py-5 sm:px-7 sm:py-7";
  const topic = item.topic ? ` · ${item.topic}` : "";

  return (
    <article ref={card} className="space-y-3" aria-label="Thẻ từ vựng" onKeyDown={(event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.nativeEvent.isComposing) return;
      if (event.key === " " && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        setFlipped((value) => !value);
      } else if (flipped && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        onGrade(event.key === "ArrowLeft" ? "again" : "recognized");
      }
    }}>
      <div id="vocabulary-card-faces" className={styles.scene}>
        <div className={styles.card} data-flipped={flipped}>
          <section className={`${styles.face} ${face} bg-paper`} aria-hidden={flipped} inert={flipped}>
            <p className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-ink-soft">
              <span>{item.level ?? "Chưa gắn mức"} · {kindLabels[item.kind]}{topic}</span>
              <span>Mặt trước</span>
            </p>
            <h2 ref={heading} tabIndex={-1} className="mt-4 wrap-anywhere font-serif text-4xl font-semibold tracking-tight focus-visible:outline-accent sm:text-5xl" lang="en">{item.term}</h2>
          </section>
          <section className={`${styles.face} ${styles.back} ${face} bg-panel`} aria-hidden={!flipped} inert={!flipped}>
            <p className="flex flex-wrap items-center justify-between gap-1 text-sm font-medium text-ink-soft">
              <span>{language === "en" ? "Định nghĩa tiếng Anh" : "Nghĩa tiếng Việt"}</span>
              <span>Mặt sau</span>
            </p>
            <h2 lang={language} className="mt-3 break-words font-serif text-3xl leading-tight sm:text-4xl">{meaning}</h2>
            {example ? (
              <p lang="en" className="mt-5 max-w-[62ch] border-t border-line pt-4 text-base leading-7 sm:text-lg">{example}</p>
            ) : null}
            {item.note ? <p className="mt-4 text-sm leading-6 text-ink-soft">{item.note}</p> : null}
          </section>
        </div>
      </div>
      <p className="sr-only" role="status">{flipped ? <>Mặt sau. <span lang={language}>{meaning}</span></> : "Mặt trước."}</p>
      <div className="flex flex-wrap items-center gap-2">
        <PronunciationButtons term={item.term} size="md" shortcutScope={card} />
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
