"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { kindLabels, matchesAnswer, type Outcome, type PracticeStep } from "@/lib/vocabulary/model";

type PracticeCardProps = {
  step: PracticeStep;
  onReview: (outcome: Outcome) => void;
  onNext: () => void;
};

const feedbackLabels: Record<Outcome, string> = {
  recalled: "Bạn tự gõ đúng",
  recognized: "Bạn gõ đúng với gợi ý",
  again: "Cụm này sẽ được ôn lại",
};

export function PracticeCard({ step, onReview, onNext }: PracticeCardProps) {
  const { item, activity, gapIndex } = step;
  const [revealed, setRevealed] = useState(false);
  const [input, setInput] = useState("");
  const [hint, setHint] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const gap = item.gaps[gapIndex];
  const [before, after] = gap.sentence.split("___");
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (revealed || outcome) action.current?.focus();
  }, [revealed, outcome]);

  function mark(next: Outcome) {
    if (outcome) return;
    setOutcome(next);
    onReview(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outcome && input.trim()) mark(matchesAnswer(input, gap.answers) ? (hint ? "recognized" : "recalled") : "again");
  }

  return (
    <article className="overflow-hidden rounded-xl border border-line bg-panel">
      <div className="border-b border-line bg-paper px-5 py-5 sm:px-8 sm:py-6">
        <p className="text-sm font-medium text-ink-soft">{item.level} · {kindLabels[item.kind]} · {item.topic}</p>
        <h2 ref={heading} tabIndex={-1} className="mt-2 w-fit scroll-mt-28 font-serif text-3xl tracking-tight outline-none sm:text-4xl">
          {activity === "recall" ? "Điền từ hoặc cụm còn thiếu" : <span lang="en">{item.term}</span>}
        </h2>
      </div>

      <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-7">
        {activity === "flashcard" ? (
          <>
            <p lang="en" className="max-w-[62ch] text-lg leading-8">
              {before}<strong className="text-accent-strong">{gap.answers[0]}</strong>{after}
            </p>
            {revealed ? (
              <>
                <div className="border-l-2 border-accent pl-4" role="status">
                  <p className="font-semibold">{item.meaning}</p>
                  <p className="mt-1 text-sm leading-6 text-ink-soft">{item.note}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button ref={action} type="button" className="btn btn-primary rounded-lg" onClick={() => { mark("recognized"); onNext(); }}>Đã nhớ</button>
                  <button type="button" className="btn btn-secondary rounded-lg" onClick={() => { mark("again"); onNext(); }}>
                    <RotateCcw className="size-4" aria-hidden="true" /> Ôn lại sau
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="btn btn-primary rounded-lg" onClick={() => setRevealed(true)}>
                Lật thẻ <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            )}
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p lang="en" className="max-w-[62ch] text-lg leading-9">
              {before}
              <span className="inline-block min-w-10 rounded-md bg-panel-muted px-2.5 py-0.5 font-semibold text-accent-strong">
                {outcome ? gap.answers[0] : <span aria-label="chỗ trống">…</span>}
              </span>
              {after}
            </p>
            <p id="vocabulary-meaning" className="text-sm leading-6 text-ink-soft">Nghĩa cần dùng: {item.meaning}</p>
            {outcome ? (
              <>
                <div className="space-y-1.5 border-l-2 border-accent pl-4" role="status">
                  <p className="font-semibold">{feedbackLabels[outcome]}</p>
                  <p className="text-sm">
                    Đáp án: <span lang="en" className="font-semibold">{gap.answers.join(" / ")}</span>
                  </p>
                  {outcome === "again" && input.trim() ? (
                    <p className="break-words text-sm text-ink-soft">Bạn đã gõ: <span lang="en">{input}</span></p>
                  ) : null}
                  <p className="text-sm leading-6 text-ink-soft">{item.note}</p>
                </div>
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
                {hint ? <p id="vocabulary-hint" className="text-sm text-ink-soft" role="status">Bắt đầu bằng <span lang="en" className="font-semibold">{gap.answers[0][0]}</span>.</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="btn btn-primary rounded-lg" disabled={!input.trim()}>Kiểm tra</button>
                  {hint ? null : <button type="button" className="btn btn-secondary rounded-lg" onClick={() => setHint(true)}>Gợi ý chữ đầu</button>}
                  <button type="button" className="btn btn-ghost rounded-lg" onClick={() => mark("again")}>Xem đáp án</button>
                </div>
              </>
            )}
          </form>
        )}
      </div>
    </article>
  );
}
