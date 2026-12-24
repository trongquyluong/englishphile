"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { PronunciationButtons } from "@/components/vocab/PronunciationButtons";
import { kindLabels, matchesAnswer, meaningLanguage, vocabularyMeaning, type Outcome, type PracticeStep } from "@/lib/vocabulary/model";

type PracticeCardProps = {
  step: PracticeStep;
  onReview: (outcome: Outcome) => void;
  onNext: () => void;
};

const feedbackLabels: Record<Outcome, string> = {
  recalled: "Bạn tự gõ đúng",
  recognized: "Bạn gõ đúng với gợi ý",
  again: "Chưa đúng",
};

export function PracticeCard({ step, onReview, onNext }: PracticeCardProps) {
  const { item, gapIndex } = step;
  const [input, setInput] = useState("");
  const [hint, setHint] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const gap = item.gaps?.[gapIndex];
  const answers = gap?.answers ?? [item.term];
  const [before, after] = gap?.sentence.split("___") ?? [];
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (outcome) action.current?.focus();
  }, [outcome]);

  function mark(next: Outcome) {
    if (outcome) return;
    setOutcome(next);
    onReview(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outcome && input.trim()) mark(matchesAnswer(input, answers) ? (hint ? "recognized" : "recalled") : "again");
  }

  return (
    <article ref={card} className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="border-b border-line bg-paper px-5 py-5 sm:px-8 sm:py-6">
        <p className="text-sm font-medium text-ink-soft">{item.level ?? "Chưa gắn mức"} · {kindLabels[item.kind]}{item.topic ? ` · ${item.topic}` : ""}</p>
        <h2 ref={heading} tabIndex={-1} className="section-title mt-2 w-fit scroll-mt-28 focus-visible:outline-accent">
          {gap ? "Điền từ hoặc cụm còn thiếu" : "Gõ từ hoặc cụm theo nghĩa"}
        </h2>
      </div>

      <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-7">
        <form onSubmit={submit} className="space-y-4">
          {gap ? <p lang="en" className="max-w-[62ch] text-lg leading-9">
            {before}
            <span className="inline-block min-w-10 rounded-md bg-panel-muted px-2.5 py-0.5 font-semibold text-accent-strong">
              {outcome ? answers[0] : <span aria-label="chỗ trống">…</span>}
            </span>
            {after}
          </p> : null}
          <p id="vocabulary-meaning" className="text-sm leading-6 text-ink-soft">Nghĩa cần dùng: <span lang={meaningLanguage(item)}>{vocabularyMeaning(item)}</span></p>
          {outcome ? (
            <>
              <div className="space-y-1.5 border-l-2 border-accent pl-4" role="status">
                <p className="font-semibold">{outcome === "again" && !input.trim() ? "Đã xem đáp án" : feedbackLabels[outcome]}</p>
                <p className="text-sm">
                  Đáp án: <span lang="en" className="font-semibold">{answers.join(" / ")}</span>
                </p>
                {outcome === "again" && input.trim() ? (
                  <p className="break-words text-sm text-ink-soft">Bạn đã gõ: <span lang="en">{input}</span></p>
                ) : null}
                {item.note ? <p className="text-sm leading-6 text-ink-soft">{item.note}</p> : null}
              </div>
              <PronunciationButtons term={item.term} size="md" shortcutScope={card} />
              <button ref={action} type="button" className="btn btn-primary rounded-lg" onClick={onNext}>
                Tiếp theo <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <label className="block max-w-lg text-sm font-semibold">
                Câu trả lời
                <input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={120}
                  aria-describedby={hint ? "vocabulary-meaning vocabulary-hint" : "vocabulary-meaning"}
                  className="field mt-2 block min-h-12 w-full text-base"
                  lang="en"
                />
              </label>
              {hint ? <p id="vocabulary-hint" className="text-sm text-ink-soft" role="status">Bắt đầu bằng <span lang="en" className="font-semibold">{answers[0][0]}</span>.</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary rounded-lg" disabled={!input.trim()}>Kiểm tra</button>
                {hint ? null : <button type="button" className="btn btn-secondary rounded-lg" onClick={() => setHint(true)}>Gợi ý chữ đầu</button>}
                <button type="button" className="btn btn-ghost rounded-lg" onClick={() => mark("again")}>Xem đáp án</button>
              </div>
            </>
          )}
        </form>
      </div>
    </article>
  );
}
