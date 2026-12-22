export const defaultSplitRatio = 58;
export const minSplitRatio = 30;
export const maxSplitRatio = 72;
export const readingSizes = ["sm", "base", "lg"] as const;

const ratioKey = "exam_split_ratio";
const sizeKey = "exam_reading_size";
const themeKey = "exam_theme";
const preferenceEvent = "exam-preference-change";

// Apply visual preferences before first paint, independently of React hydration.
export const examPreferenceBootstrap = `try {
  var root = document.documentElement;
  var ratio = Number(localStorage.getItem("${ratioKey}"));
  var size = localStorage.getItem("${sizeKey}");
  if (ratio >= ${minSplitRatio} && ratio <= ${maxSplitRatio}) root.style.setProperty("--exam-split", ratio + "%");
  if (${JSON.stringify(readingSizes)}.includes(size)) root.dataset.examSize = size;
  if (localStorage.getItem("${themeKey}") === "dark") root.dataset.examTheme = "dark";
} catch {}`;

export function subscribeToExamPreferences(notify: () => void) {
  window.addEventListener(preferenceEvent, notify);
  return () => window.removeEventListener(preferenceEvent, notify);
}

export function getReadingSize() {
  return readingSizes.find((size) => size === document.documentElement.dataset.examSize) ?? "base";
}

export function getExamTheme() {
  return document.documentElement.dataset.examTheme === "dark" ? "dark" : "light";
}

export function getSplitRatio() {
  return parseFloat(document.documentElement.style.getPropertyValue("--exam-split")) || defaultSplitRatio;
}

function persist(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Applies for the current page. */ }
  window.dispatchEvent(new Event(preferenceEvent));
}

export function setReadingSize(size: (typeof readingSizes)[number]) {
  document.documentElement.dataset.examSize = size;
  persist(sizeKey, size);
}

export function setExamTheme(theme: "dark" | "light") {
  document.documentElement.dataset.examTheme = theme;
  persist(themeKey, theme);
}

export function setSplitRatio(value: number, save: boolean) {
  document.documentElement.style.setProperty("--exam-split", `${value}%`);
  if (save) persist(ratioKey, String(value));
}
