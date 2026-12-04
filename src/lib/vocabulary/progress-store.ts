import { nextReview, readProgress, type Outcome } from "@/lib/vocabulary/model";

const storageKey = "englishphile-vocabulary-v1";
const changeEvent = "englishphile-vocabulary-progress";
let memoryProgress: string | undefined;

export function getProgressSnapshot() {
  if (memoryProgress !== undefined) return memoryProgress;
  try {
    return window.localStorage.getItem(storageKey) ?? "{}";
  } catch {
    return "{}";
  }
}

export function getServerProgressSnapshot() {
  return "{}";
}

export function subscribeProgress(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function saveReview(id: string, outcome: Outcome) {
  const progress = readProgress(getProgressSnapshot());
  const updated = JSON.stringify({ ...progress, [id]: nextReview(progress[id], outcome, Date.now()) });
  try {
    window.localStorage.setItem(storageKey, updated);
    memoryProgress = undefined;
  } catch {
    memoryProgress = updated;
  }
  window.dispatchEvent(new Event(changeEvent));
}
