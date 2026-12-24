"use client";

import { Square, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { readPreferredAccent, speakTerm, supportsPronunciation, writePreferredAccent, type SpeechAccent } from "@/lib/vocab/pronunciation";

const accents = [
  { locale: "en-GB", short: "UK", label: "Nghe phát âm giọng Anh–Anh (UK)" },
  { locale: "en-US", short: "US", label: "Nghe phát âm giọng Anh–Mỹ (US)" },
] as const;

type Props = {
  term: string;
  size?: "sm" | "md";
  className?: string;
  shortcutScope?: RefObject<HTMLElement | null>;
};

export function PronunciationButtons({ term, size = "sm", className = "", shortcutScope }: Props) {
  const [supported, setSupported] = useState(false);
  const [playback, setPlayback] = useState<{ term: string; accent: SpeechAccent }>();
  const [failedTerm, setFailedTerm] = useState<string>();
  const stop = useRef<() => void>(undefined);
  const active = playback?.term === term ? playback.accent : undefined;

  useEffect(() => {
    // The server and the initial client render both omit the browser-only controls.
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) setSupported(supportsPronunciation());
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => () => stop.current?.(), [term]);

  const play = useCallback((accent: SpeechAccent) => {
    if (active === accent) {
      stop.current?.();
      return;
    }

    const request = { term, accent };
    const clear = () => setPlayback((current) => current === request ? undefined : current);
    setFailedTerm(undefined);
    setPlayback(request);
    writePreferredAccent(accent);
    stop.current = speakTerm(term, accent, {
      onEnd: clear,
      onError: () => {
        clear();
        setFailedTerm(term);
      },
    });
  }, [active, term]);

  useEffect(() => {
    const scope = shortcutScope?.current;
    if (!supported || !scope) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "a" || event.defaultPrevented || event.repeat || event.isComposing
        || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement
        && (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))) return;

      event.preventDefault();
      play(readPreferredAccent());
    }

    scope.addEventListener("keydown", onKeyDown);
    return () => scope.removeEventListener("keydown", onKeyDown);
  }, [play, shortcutScope, supported]);

  if (!supported) return null;

  const buttonSize = size === "sm" ? "min-h-8 px-2.5 text-xs" : "min-h-11 px-3 text-sm";

  return (
    <div className={`flex max-w-full flex-wrap items-center gap-1.5 ${className}`}
      role="group" aria-label={`Phát âm ${term}`} aria-keyshortcuts={shortcutScope ? "A" : undefined}>
      {accents.map(({ locale, short, label }) => {
        const pressed = active === locale;
        const Icon = pressed ? Square : Volume2;
        return (
          <button
            key={locale}
            type="button"
            aria-label={label}
            aria-pressed={pressed}
            className={`inline-flex min-w-12 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-control-line bg-panel font-semibold text-ink-soft hover:bg-panel-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-strong ${buttonSize}`}
            onClick={(event) => {
              event.stopPropagation();
              play(locale);
            }}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {short}
          </button>
        );
      })}
      {shortcutScope ? <kbd className="rounded border border-line px-1.5 text-xs text-ink-soft" title="Nghe bằng giọng đã chọn">A</kbd> : null}
      {failedTerm === term ? <span role="status" className="basis-full text-xs text-ink-soft">Chưa phát được âm thanh.</span> : null}
    </div>
  );
}
