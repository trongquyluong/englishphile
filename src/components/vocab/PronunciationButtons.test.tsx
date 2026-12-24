// @vitest-environment happy-dom
import { act, useRef, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PassageHighlightTools } from "@/components/exam/PassageHighlightTools";
import type { PassageSelection } from "@/components/exam/passage-selection";
import { PronunciationButtons } from "./PronunciationButtons";

class Utterance {
  lang = "";
  constructor(readonly text: string) {}
}

let container: HTMLDivElement;
let root: Root;

function installSpeech() {
  const synthesis = {
    cancel: vi.fn(),
    speak: vi.fn<(utterance: Utterance) => void>(),
    getVoices: () => [{ lang: "en-GB" }, { lang: "en-US" }],
  };
  vi.stubGlobal("speechSynthesis", synthesis);
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  return synthesis;
}

async function render(children: ReactNode) {
  await act(async () => root.render(children));
}

function button(text: string) {
  const match = Array.from(container.querySelectorAll("button")).find((element) => element.textContent === text);
  if (!match) throw new Error(`Missing button ${text}`);
  return match;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  window.localStorage.clear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("PronunciationButtons", () => {
  it("omits the controls on the server and in browsers without speech synthesis", async () => {
    vi.stubGlobal("speechSynthesis", undefined);
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    expect(renderToStaticMarkup(<PronunciationButtons term="adapt" />)).toBe("");
    await render(<PronunciationButtons term="adapt" />);
    expect(container.childElementCount).toBe(0);
  });

  it("switches accents, toggles playback, stops on removal and keeps surrounding clicks untouched", async () => {
    const synthesis = installSpeech();
    const parentClick = vi.fn();
    await render(<div onClick={parentClick}><PronunciationButtons term="adapt (v)" /></div>);

    const uk = button("UK");
    const us = button("US");
    expect(uk.getAttribute("aria-pressed")).toBe("false");
    await act(async () => uk.click());
    expect(uk.getAttribute("aria-pressed")).toBe("true");
    await act(async () => us.click());
    expect(uk.getAttribute("aria-pressed")).toBe("false");
    expect(us.getAttribute("aria-pressed")).toBe("true");
    expect(synthesis.speak.mock.calls.map(([utterance]) => [utterance.text, utterance.lang])).toEqual([
      ["adapt", "en-GB"], ["adapt", "en-US"],
    ]);
    expect(window.localStorage.getItem("englishphile:vocab-accent")).toBe("en-US");
    expect(parentClick).not.toHaveBeenCalled();

    await act(async () => us.click());
    expect(us.getAttribute("aria-pressed")).toBe("false");
    expect(synthesis.cancel).toHaveBeenCalledTimes(3);
    await act(async () => uk.click());
    await render(null);
    expect(synthesis.cancel).toHaveBeenCalledTimes(5);
  });

  it("uses the preferred accent from A only when the shortcut is in scope and the learner is not typing", async () => {
    const synthesis = installSpeech();
    window.localStorage.setItem("englishphile:vocab-accent", "en-US");

    function Card() {
      const scope = useRef<HTMLElement>(null);
      return <article ref={scope} tabIndex={0}>
        <input />
        <textarea />
        <div contentEditable suppressContentEditableWarning>Nhập từ</div>
        <PronunciationButtons term="adapt" shortcutScope={scope} />
      </article>;
    }

    await render(<Card />);
    const article = container.querySelector("article")!;
    const key = async (target: EventTarget, options: KeyboardEventInit = {}) => {
      if (target instanceof HTMLElement) target.focus();
      await act(async () => {
        target.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true, ...options }));
      });
    };

    await key(document.body);
    for (const target of article.querySelectorAll("input, textarea, [contenteditable]")) await key(target);
    await key(article, { ctrlKey: true });
    await key(article, { metaKey: true });
    await key(article, { altKey: true });
    await key(article, { isComposing: true });
    await key(article, { repeat: true });
    expect(synthesis.speak).not.toHaveBeenCalled();

    await key(article);
    expect(synthesis.speak).toHaveBeenCalledOnce();
    expect(synthesis.speak.mock.calls[0][0].lang).toBe("en-US");
  });
});

it("makes pronunciation reachable through the passage lookup only in Review mode", async () => {
  const synthesis = installSpeech();
  const selection = { start: 0, end: 5, text: "adapt", anchor: container } satisfies PassageSelection;
  const fetchLookup = vi.fn(async () => ({
    ok: true,
    json: async () => ({ matched: true, inUserSrs: false, item: { id: "adapt", term: "adapt", meaning: "thích nghi", meaningLanguage: "vi" } }),
  }));
  vi.stubGlobal("fetch", fetchLookup);
  const props = { selection, paint: vi.fn(), remove: vi.fn(), close: vi.fn() };

  await render(<PassageHighlightTools {...props} review={false} />);
  expect(container.textContent).not.toContain("Tra & Lưu SRS");
  expect(container.querySelector("[aria-pressed]")).toBeNull();
  expect(fetchLookup).not.toHaveBeenCalled();

  await render(<PassageHighlightTools {...props} review />);
  await act(async () => button("Tra & Lưu SRS").click());
  expect(button("UK").getAttribute("aria-pressed")).toBe("false");
  await act(async () => button("US").click());
  expect(synthesis.speak.mock.calls[0][0].lang).toBe("en-US");

  await render(<PassageHighlightTools {...props} review={false} />);
  expect(container.textContent).not.toMatch(/Tra & Lưu SRS|UK|US/);
  expect(synthesis.cancel).toHaveBeenCalledTimes(2);
});
