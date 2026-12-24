export type SpeechAccent = "en-GB" | "en-US";

const accentKey = "englishphile:vocab-accent";
const defaultAccent: SpeechAccent = "en-GB";
const voiceWaitMs = 300;
const partOfSpeech = /(?:\s*\((?:n|v|adj|adv|prep|pron|conj|det|interj|phr\s*v)\.?\))+\s*$/i;

export function normalizeSpeechTerm(term: string) {
  return term
    .replace(partOfSpeech, "")
    .replace(/\bsb\b\.?/gi, "somebody")
    .replace(/\bsth\b\.?/gi, "something")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLocale(locale: string) {
  return locale.trim().toLowerCase().replaceAll("_", "-");
}

export function pickVoice(voices: readonly SpeechSynthesisVoice[], accent: SpeechAccent) {
  const locale = normalizeLocale(accent);
  return voices.find((voice) => normalizeLocale(voice.lang) === locale)
    ?? voices.find((voice) => normalizeLocale(voice.lang).startsWith(`${locale}-`))
    ?? voices.find((voice) => normalizeLocale(voice.lang).startsWith("en-"))
    ?? voices.find((voice) => normalizeLocale(voice.lang) === "en");
}

export function supportsPronunciation() {
  return typeof window !== "undefined"
    && Boolean(window.speechSynthesis)
    && typeof window.SpeechSynthesisUtterance === "function";
}

export function readPreferredAccent(): SpeechAccent {
  try {
    const accent = window.localStorage.getItem(accentKey);
    if (accent === "en-GB" || accent === "en-US") return accent;
  } catch {
    // Storage may be unavailable in a private or restricted context.
  }
  return defaultAccent;
}

export function writePreferredAccent(accent: SpeechAccent) {
  try {
    window.localStorage.setItem(accentKey, accent);
  } catch {
    // Pronunciation remains available when storage is blocked.
  }
}

type SpeechCallbacks = { onEnd?: () => void; onError?: () => void };

// The browser has one speech queue. Replacing a request also releases its listeners and UI state.
let endActiveSpeech: (() => void) | undefined;

export function speakTerm(term: string, accent: SpeechAccent, callbacks: SpeechCallbacks = {}): () => void {
  const text = normalizeSpeechTerm(term);
  if (!text || !supportsPronunciation()) {
    callbacks.onError?.();
    return () => {};
  }

  const synthesis = window.speechSynthesis;
  let voiceTimer: number | undefined;
  let utterance: SpeechSynthesisUtterance | undefined;

  function clearVoiceWait() {
    if (voiceTimer === undefined) return;
    window.clearTimeout(voiceTimer);
    voiceTimer = undefined;
    synthesis.removeEventListener("voiceschanged", onVoicesChanged);
  }

  function finish(callback?: () => void, cancel = false) {
    if (endActiveSpeech !== end) return;

    endActiveSpeech = undefined;
    clearVoiceWait();
    if (utterance) {
      utterance.onend = null;
      utterance.onerror = null;
    }
    if (cancel) synthesis.cancel();
    callback?.();
  }

  function end() {
    finish(callbacks.onEnd);
  }

  function play(voices: readonly SpeechSynthesisVoice[]) {
    clearVoiceWait();
    try {
      const voice = pickVoice(voices, accent);
      utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = voice?.lang ?? accent;
      if (voice) utterance.voice = voice;
      utterance.onend = end;
      utterance.onerror = () => finish(callbacks.onError);
      synthesis.speak(utterance);
    } catch {
      finish(callbacks.onError);
    }
  }

  function onVoicesChanged() {
    const voices = synthesis.getVoices();
    if (voices.length) play(voices);
  }

  endActiveSpeech?.();
  synthesis.cancel();
  endActiveSpeech = end;

  const voices = synthesis.getVoices();
  if (voices.length) {
    play(voices);
  } else {
    voiceTimer = window.setTimeout(() => play(synthesis.getVoices()), voiceWaitMs);
    synthesis.addEventListener("voiceschanged", onVoicesChanged);
  }

  return () => finish(callbacks.onEnd, true);
}
