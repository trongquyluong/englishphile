import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeSpeechTerm, pickVoice, readPreferredAccent, speakTerm, writePreferredAccent } from "./pronunciation";

function voice(lang: string): SpeechSynthesisVoice {
  return { lang, default: false, localService: true, name: lang, voiceURI: lang };
}

class Utterance {
  lang = "";
  voice?: SpeechSynthesisVoice;
  onend?: (() => void) | null;
  onerror?: (() => void) | null;

  constructor(readonly text: string) {}
}

function mockSynthesis(voices: SpeechSynthesisVoice[]) {
  const synthesis = Object.assign(new EventTarget(), {
    cancel: vi.fn(),
    speak: vi.fn<(utterance: Utterance) => void>(),
    getVoices: vi.fn(() => voices),
  });
  vi.stubGlobal("window", {
    speechSynthesis: synthesis,
    SpeechSynthesisUtterance: Utterance,
    setTimeout,
    clearTimeout,
  });
  return synthesis;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("normalizeSpeechTerm", () => {
  it("expands standalone abbreviations, strips trailing dictionary labels and compacts whitespace", () => {
    expect(normalizeSpeechTerm("  give\tSB.   sth (v) (adj.)  ")).toBe("give somebody something");
    expect(normalizeSpeechTerm("  sth   (n)")).toBe("something");
    expect(normalizeSpeechTerm("absb sthlike (in context)")).toBe("absb sthlike (in context)");
  });
});

describe("pickVoice", () => {
  it("prioritizes the requested locale independent of case or separators", () => {
    const voices = [voice("fr-FR"), voice("en-AU"), voice("en_us"), voice("EN-GB")];
    expect(pickVoice(voices, "en-US")).toBe(voices[2]);
    expect(pickVoice(voices, "en-GB")).toBe(voices[3]);
    const regionalVariant = voice("en-GB-oxendict");
    expect(pickVoice([voices[1], regionalVariant], "en-GB")).toBe(regionalVariant);
  });

  it("falls back to English and returns undefined when no English voice is available", () => {
    const voices = [voice("fr-FR"), voice("en-AU")];
    expect(pickVoice(voices, "en-GB")).toBe(voices[1]);
    expect(pickVoice([voice("en")], "en-GB")?.lang).toBe("en");
    expect(pickVoice([voice("vi-VN")], "en-GB")).toBeUndefined();
    expect(pickVoice([], "en-US")).toBeUndefined();
  });
});

describe("speakTerm", () => {
  it("cancels before playing a new accent and lets only the current request stop the queue", () => {
    const uk = voice("en-GB");
    const us = voice("en-US");
    const synthesis = mockSynthesis([uk, us]);
    const firstEnd = vi.fn();
    const secondEnd = vi.fn();

    const stopUk = speakTerm("tell sb (v)", "en-GB", { onEnd: firstEnd });
    const stopUs = speakTerm("tell sb (v)", "en-US", { onEnd: secondEnd });

    expect(synthesis.speak.mock.calls.map(([utterance]) => [utterance.text, utterance.voice])).toEqual([
      ["tell somebody", uk], ["tell somebody", us],
    ]);
    expect(synthesis.cancel.mock.invocationCallOrder[1]).toBeLessThan(synthesis.speak.mock.invocationCallOrder[1]);
    expect(firstEnd).toHaveBeenCalledTimes(1);
    stopUk();
    expect(synthesis.cancel).toHaveBeenCalledTimes(2);
    stopUs();
    stopUs();
    expect(synthesis.cancel).toHaveBeenCalledTimes(3);
    expect(secondEnd).toHaveBeenCalledTimes(1);
  });

  it("waits for voiceschanged when the first voice list is empty", () => {
    vi.useFakeTimers();
    const uk = voice("en-GB");
    const synthesis = mockSynthesis([]);
    const stop = speakTerm("adapt", "en-GB");
    expect(synthesis.speak).not.toHaveBeenCalled();

    synthesis.getVoices.mockReturnValue([uk]);
    synthesis.dispatchEvent(new Event("voiceschanged"));
    vi.advanceTimersByTime(300);
    expect(synthesis.speak).toHaveBeenCalledTimes(1);
    expect(synthesis.speak.mock.calls[0][0].voice).toBe(uk);
    stop();
  });

  it("uses the requested utterance language after the wait if the voices are still empty", () => {
    vi.useFakeTimers();
    const synthesis = mockSynthesis([]);
    const onEnd = vi.fn();
    speakTerm("adapt", "en-US", { onEnd });
    vi.advanceTimersByTime(300);
    const [utterance] = synthesis.speak.mock.calls[0];
    expect(utterance.lang).toBe("en-US");
    expect(utterance.voice).toBeUndefined();
    utterance.onend?.();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it("disposes the wait on stop and handles an unavailable API", () => {
    vi.useFakeTimers();
    const synthesis = mockSynthesis([]);
    speakTerm("adapt", "en-US")();
    synthesis.dispatchEvent(new Event("voiceschanged"));
    vi.advanceTimersByTime(300);
    expect(synthesis.speak).not.toHaveBeenCalled();

    vi.stubGlobal("window", {});
    const onError = vi.fn();
    expect(() => speakTerm("adapt", "en-US", { onError })()).not.toThrow();
    expect(onError).toHaveBeenCalledOnce();
  });
});

describe("preferred accent", () => {
  it("defaults to UK, stores US, and tolerates blocked storage", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key),
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    });
    expect(readPreferredAccent()).toBe("en-GB");
    writePreferredAccent("en-US");
    expect(storage.get("englishphile:vocab-accent")).toBe("en-US");
    expect(readPreferredAccent()).toBe("en-US");
    vi.stubGlobal("window", { get localStorage() { throw new Error("Unavailable"); } });
    expect(readPreferredAccent()).toBe("en-GB");
    expect(() => writePreferredAccent("en-US")).not.toThrow();
  });
});
