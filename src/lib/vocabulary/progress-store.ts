import { nextReview, readProgress, type Outcome, type Progress } from "@/lib/vocabulary/model";
import { mergeProgress, type VocabularyProgressEntry } from "./sync";

const storageKey = "englishphile-vocabulary-v1";
const changeEvent = "englishphile-vocabulary-progress";
const guestOwnerKey = `${storageKey}:guest-owner`;
const memoryProgress = new Map<string, string>();

function progressKey(ownerId?: string) {
  return ownerId ? `${storageKey}:user:${ownerId}` : storageKey;
}

export function getProgressSnapshot(ownerId?: string) {
  const key = progressKey(ownerId);
  const fallback = memoryProgress.get(key);
  if (fallback !== undefined) return fallback;
  try {
    return window.localStorage.getItem(key) ?? "{}";
  } catch {
    return "{}";
  }
}

export function getServerProgressSnapshot() {
  return "{}";
}

export function subscribeProgress(onChange: () => void, ownerId?: string) {
  const key = progressKey(ownerId);
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function writeProgress(progress: Progress, ownerId?: string) {
  const updated = JSON.stringify(progress);
  if (updated === getProgressSnapshot(ownerId)) return;
  const key = progressKey(ownerId);
  try {
    window.localStorage.setItem(key, updated);
    memoryProgress.delete(key);
  } catch {
    memoryProgress.set(key, updated);
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function importGuestProgress(ownerId: string) {
  // The legacy guest history stays on the device. Its first linked account
  // can merge it without importing the same history into other accounts.
  try {
    const guest = readProgress(getProgressSnapshot());
    if (!Object.keys(guest).length) return;
    const owner = window.localStorage.getItem(guestOwnerKey);
    if (owner && owner !== ownerId) return;
    if (!owner) window.localStorage.setItem(guestOwnerKey, ownerId);
    writeProgress(mergeProgress(guest, readProgress(getProgressSnapshot(ownerId))), ownerId);
  } catch {
    // Account progress remains usable in memory when storage is unavailable.
  }
}

export function saveReview(id: string, outcome: Outcome, ownerId?: string): VocabularyProgressEntry {
  const progress = readProgress(getProgressSnapshot(ownerId));
  const lastReviewedAt = Date.now();
  const review = { ...nextReview(progress[id], outcome, lastReviewedAt), lastReviewedAt };
  writeProgress({ ...progress, [id]: review }, ownerId);
  return { itemId: id, ...review };
}
