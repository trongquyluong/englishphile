"use client";

import Link from "next/link";
import { PronunciationButtons } from "@/components/vocab/PronunciationButtons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { normalizeVocabularyQuery, vocabularyField, vocabularyPronunciation, type VocabularyLookup, type VocabularyLookupItem } from "@/lib/vocabulary/lookup";
import { isLevel } from "@/lib/vocabulary/model";
import { vocabularyReviewUrl } from "@/lib/vocabulary/sync";
import { highlightColors, type HighlightColor } from "./passage-highlights";
import type { PassageSelection } from "./passage-selection";

const colorLabels: Record<HighlightColor, string> = { yellow: "vàng", green: "xanh lá", blue: "xanh dương" };

export function VocabularyDetails({ item }: { item: VocabularyLookupItem }) {
  const pronunciation = vocabularyPronunciation(item.pronunciation);
  const partOfSpeech = vocabularyField(item.partOfSpeech);
  const meaning = vocabularyField(item.meaning);

  return <>
    <p className="flex flex-wrap items-baseline justify-between gap-x-2">
      <strong lang="en" className="min-w-0">{item.term}</strong>
      {isLevel(item.level) ? <span className="text-xs text-ink-soft">{item.level}</span> : null}
    </p>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
      {pronunciation || partOfSpeech ? <p className="flex min-w-0 flex-wrap gap-x-2 text-xs text-ink-soft wrap-anywhere">
        {pronunciation ? <span>Anh–Mỹ {pronunciation}</span> : null}
        {partOfSpeech ? <span lang="en">{partOfSpeech}</span> : null}
      </p> : null}
      <PronunciationButtons term={item.term} />
    </div>
    {meaning ? <p lang={item.meaningLanguage} className="leading-relaxed">{meaning}</p> : null}
    {!meaning || item.meaningLanguage !== "vi" ? <p className="text-xs text-ink-soft">Chưa có nghĩa tiếng Việt.</p> : null}
  </>;
}

function VocabularyCard({ item, inUserSrs }: { item: VocabularyLookupItem; inUserSrs: boolean }) {
  const [saved, setSaved] = useState(inUserSrs);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const pending = useRef(false);

  async function save() {
    if (pending.current || saved) return;
    pending.current = true;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/vocab/srs/enqueue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vocabItemId: item.id }),
      });
      if (response.status === 401) {
        setNeedsLogin(true);
        return;
      }
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setMessage(result.error ?? "Chưa lưu được từ. Vui lòng thử lại.");
        return;
      }
      setSaved(true);
    } catch {
      setMessage("Chưa lưu được từ. Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <div className="space-y-1">
    <VocabularyDetails item={item} />
    <div className="flex flex-wrap items-center gap-x-2">
      <button type="button" className="exam-tool px-2" disabled={saving || saved || needsLogin} onClick={() => void save()}>
        {saved ? "✓ Đã có trong SRS" : saving ? "Đang lưu…" : "+ Thêm vào SRS"}
      </button>
      {saved ? <Link href={vocabularyReviewUrl} className="exam-tool px-2">Ôn từ đến hạn</Link> : null}
    </div>
    <div role="status">
      {message || (needsLogin ? <Link href={`/auth/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`} className="font-semibold text-accent-strong underline">Đăng nhập để lưu từ.</Link> : null)}
      {saved ? <span className="sr-only">Từ đã có trong hàng đợi SRS.</span> : null}
    </div>
  </div>;
}

function SelectionLookup({ query }: { query: string }) {
  const [result, setResult] = useState<VocabularyLookup | "loading" | "error">();
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  async function lookup() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setResult("loading");
    try {
      const response = await fetch(`/api/vocab/lookup?q=${encodeURIComponent(query)}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Lookup unavailable");
      const data: VocabularyLookup = await response.json();
      if (!controller.signal.aborted) setResult(data);
    } catch {
      if (!controller.signal.aborted) setResult("error");
    }
  }

  return <>
    <button type="button" className="exam-tool px-2" disabled={result === "loading" || typeof result === "object"} onClick={() => void lookup()}>Tra &amp; Lưu SRS</button>
    {result ? <div className="mt-1 border-t border-line pt-2">
      {typeof result === "object" && result.matched ? <VocabularyCard item={result.item} inUserSrs={result.inUserSrs} /> :
        <p role="status">{result === "loading" ? "Đang tra từ…" : result === "error" ? "Chưa tra được từ. Vui lòng thử lại." : "Không tìm thấy trong kho từ vựng."}</p>}
    </div> : null}
  </>;
}

export function PassageHighlightTools({ selection, review, paint, remove, close, currentColor }: {
  selection: PassageSelection;
  review: boolean;
  paint: (color: HighlightColor) => void;
  remove: (id: string) => void;
  close: (restoreFocus?: boolean) => void;
  currentColor?: HighlightColor;
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  const query = review && normalizeVocabularyQuery(selection.text);
  useLayoutEffect(() => {
    const panel = toolbar.current;
    if (!panel) return;
    const pane = panel.closest(".exam-stimulus, [data-mock-material]") ?? panel.closest("article");
    const topbar = panel.closest("[data-exam-shell], [data-mock-room]")?.querySelector(".exam-topbar, [data-mock-topbar]");
    const anchorNode = selection.anchor instanceof HTMLElement ? selection.anchor : selection.anchor.commonAncestorContainer;
    const scroller = (anchorNode instanceof Element ? anchorNode : anchorNode.parentElement)?.closest(".exam-scroll");
    if (!pane) return;
    const gap = 8;
    const position = () => {
      const paneRect = pane.getBoundingClientRect();
      const selectionRect = selection.anchor.getBoundingClientRect();
      const clip = scroller?.getBoundingClientRect() ?? paneRect;
      const viewport = window.visualViewport;
      const left = Math.max(paneRect.left, viewport?.offsetLeft ?? 0) + gap;
      const right = Math.min(paneRect.right, viewport ? viewport.offsetLeft + viewport.width : window.innerWidth) - gap;
      const top = Math.max(paneRect.top, topbar?.getBoundingClientRect().bottom ?? 0, viewport?.offsetTop ?? 0) + gap;
      const bottom = (viewport ? viewport.offsetTop + viewport.height : window.innerHeight) - gap;
      const visible = right > left && bottom > top && selectionRect.width > 0 &&
        selectionRect.bottom >= Math.max(clip.top, top - gap) && selectionRect.top <= Math.min(clip.bottom, bottom + gap);
      panel.style.visibility = visible ? "visible" : "hidden";
      if (!visible) return;
      panel.style.maxWidth = `${right - left}px`;
      panel.style.maxHeight = `${bottom - top}px`;
      const { offsetHeight: height, offsetWidth: width } = panel;
      const above = selectionRect.top - gap - height;
      const below = selectionRect.bottom + gap;
      panel.style.left = `${Math.max(left, Math.min((selectionRect.left + selectionRect.right - width) / 2, right - width))}px`;
      panel.style.top = `${Math.max(top, Math.min(below + height <= bottom ? below : above, bottom - height))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(pane);
    observer.observe(panel);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("resize", position);
      window.visualViewport?.removeEventListener("scroll", position);
    };
  }, [selection]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || toolbar.current?.style.visibility !== "visible") return;
      event.preventDefault();
      close(Boolean(toolbar.current.contains(document.activeElement)));
      window.getSelection()?.removeAllRanges();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [close]);

  return <div ref={toolbar} data-passage-toolbar role="group" aria-label="Công cụ đoạn văn" className="exam-annotation-tools"
    onMouseDown={(event) => { if (event.target instanceof Element && event.target.closest("button")) event.preventDefault(); }}>
    <div className="flex flex-wrap items-center gap-1">
      {highlightColors.map((color) => <button key={color} type="button" className="exam-tool min-w-11 aria-pressed:bg-panel-muted"
        aria-pressed={currentColor ? currentColor === color : undefined}
        aria-label={`Tô ${colorLabels[color]}`} title={`Tô ${colorLabels[color]}`} onClick={() => paint(color)}>
        <span data-highlight-color={color} className="exam-highlight-swatch" aria-hidden="true" />
      </button>)}
      {selection.markId ? <button type="button" className="exam-tool px-2" onClick={() => remove(selection.markId!)}>Xóa vùng tô</button> : null}
    </div>
    {query ? <SelectionLookup key={query} query={query} /> : null}
  </div>;
}
