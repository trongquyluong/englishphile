"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { highlightStorageKey, paintHighlight, readHighlights, removeHighlight, type HighlightColor, type PassageHighlight } from "./passage-highlights";
import { getPassageSelection, type PassageSelection } from "./passage-selection";

const changeEvent = "ep:highlights";
const emptySnapshot = () => "[]";

export function usePassageHighlights(article: RefObject<HTMLElement | null>, scopeId: string | undefined, text: string) {
  const key = useMemo(() => scopeId ? highlightStorageKey(scopeId, text) : undefined, [scopeId, text]);
  const memory = useRef(new Map<string, string>());
  const [active, setActive] = useState<PassageSelection>();
  const subscribe = useCallback((update: () => void) => {
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) update(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener(changeEvent, update);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(changeEvent, update);
    };
  }, [key]);
  const snapshot = useCallback(() => {
    if (!key) return emptySnapshot();
    try {
      return memory.current.get(key) ?? window.localStorage.getItem(key) ?? emptySnapshot();
    } catch {
      return memory.current.get(key) ?? emptySnapshot();
    }
  }, [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, emptySnapshot);
  const highlights = useMemo(() => readHighlights(raw, text), [raw, text]);

  function write(next: readonly PassageHighlight[]) {
    if (!key) return;
    const value = JSON.stringify(next);
    try {
      if (next.length) window.localStorage.setItem(key, value);
      else window.localStorage.removeItem(key);
      memory.current.delete(key);
    } catch {
      memory.current.set(key, value);
    }
    window.dispatchEvent(new Event(changeEvent));
  }

  function close(restoreFocus = false) {
    if (restoreFocus) {
      const target = active?.anchor instanceof HTMLElement ? active.anchor : article.current?.querySelector<HTMLElement>("[data-passage-heading]");
      target?.focus({ preventScroll: true });
    }
    setActive(undefined);
  }

  function edit(highlight: PassageHighlight, anchor: HTMLElement) {
    if (article.current && getPassageSelection(article.current)) return;
    setActive({ ...highlight, markId: highlight.id, text: "", anchor });
  }

  function paint(color: HighlightColor) {
    if (!active) return;
    const { start, end } = active;
    if (article.current?.querySelector("[data-passage-toolbar]:focus-within")) {
      article.current.querySelector<HTMLElement>("[data-passage-heading]")?.focus({ preventScroll: true });
    }
    close();
    window.getSelection()?.removeAllRanges();
    write(paintHighlight(readHighlights(snapshot(), text), { id: crypto.randomUUID(), start, end, color }, text));
  }

  function remove(id?: string) {
    article.current?.querySelector<HTMLElement>("[data-passage-heading]")?.focus({ preventScroll: true });
    close();
    write(id ? removeHighlight(readHighlights(snapshot(), text), id) : []);
  }

  useEffect(() => {
    const element = article.current;
    if (!key || !element) return;
    let timer = 0;
    let pointerDown = false;
    const update = () => {
      const selection = getPassageSelection(element);
      if (selection) setActive(selection);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      if (!pointerDown) timer = window.setTimeout(update, 100);
    };
    const down = (event: PointerEvent) => {
      if (event.target instanceof Element && element.querySelector("[data-passage-toolbar]")?.contains(event.target)) return;
      pointerDown = event.pointerType === "mouse";
      window.clearTimeout(timer);
      setActive(undefined);
    };
    const up = () => {
      if (!pointerDown) return;
      pointerDown = false;
      schedule();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key !== "F10" || !event.shiftKey) return;
      const selection = getPassageSelection(element);
      if (!selection) return;
      event.preventDefault();
      setActive(selection);
      window.requestAnimationFrame(() => element.querySelector<HTMLElement>("[data-passage-toolbar] button")?.focus({ preventScroll: true }));
    };
    document.addEventListener("selectionchange", schedule);
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    document.addEventListener("keydown", keyboard);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("keydown", keyboard);
    };
  }, [article, key]);

  return { active, highlights, close, edit, paint, remove };
}
