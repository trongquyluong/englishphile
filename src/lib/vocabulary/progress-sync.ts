import { readProgress } from "./model";
import { getProgressSnapshot, importGuestProgress, writeProgress } from "./progress-store";
import {
  diffProgressToSync, mergeProgress, mergeVocabularyReview, vocabularyOwnerHeader, vocabularySyncBatchSize,
  type VocabularyProgressEntry,
} from "./sync";

export const vocabularyDueCountEvent = "englishphile-vocabulary-due-count";
export type VocabularyDueCountUpdate = { ownerId: string; dueCount: number };

export function publishVocabularyDueCount(ownerId: string, dueCount: unknown) {
  if (typeof dueCount === "number" && Number.isSafeInteger(dueCount) && dueCount >= 0) {
    window.dispatchEvent(new CustomEvent<VocabularyDueCountUpdate>(vocabularyDueCountEvent, { detail: { ownerId, dueCount } }));
  }
}

const progressUrl = "/api/vocabulary/progress";
const debounceMs = 800;
// Even with maximum-length IDs and values this fits below the browser's 64 KiB keepalive quota.
const keepaliveBatchSize = 300;

export function createVocabularyProgressSync(ownerId: string, isCatalogItem: (id: string) => boolean = () => true) {
  const pending = new Map<string, VocabularyProgressEntry>();
  const headers = { [vocabularyOwnerHeader]: ownerId };
  let timer: number | undefined;
  let stopped = false;
  let expired = false;
  let reading: Promise<void> | undefined;
  let writing: Promise<void> | undefined;
  let readController: AbortController | undefined;
  let requestKeepalive = false;

  function send(entries: VocabularyProgressEntry[], keepalive: boolean) {
    return fetch(`${progressUrl}/sync`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
      keepalive,
    });
  }

  function reconcile(): Promise<void> {
    if (stopped || expired) return Promise.resolve();
    if (reading) return reading;
    if (writing) return writing.then(reconcile);
    importGuestProgress(ownerId);
    const controller = new AbortController();
    readController = controller;
    const timeout = window.setTimeout(() => controller.abort(), 5_000);
    let readSucceeded = false;

    reading = fetch(progressUrl, { headers, cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) expired = true;
        if (!response.ok) return;
        const data = await response.json() as { progress: unknown; dueCount: unknown };
        if (stopped) return;
        // Take the local snapshot after the fetch so answers entered meanwhile are included.
        const merged = mergeProgress(readProgress(getProgressSnapshot(ownerId)), data.progress);
        writeProgress(merged, ownerId);
        pending.clear();
        for (const entry of diffProgressToSync(merged, data.progress)) {
          if (isCatalogItem(entry.itemId)) pending.set(entry.itemId, entry);
        }
        publishVocabularyDueCount(ownerId, data.dueCount);
        readSucceeded = true;
      })
      .catch(() => { /* The local history is available offline. */ })
      .finally(() => {
        window.clearTimeout(timeout);
        readController = undefined;
        reading = undefined;
        if (readSucceeded) void flush();
      });
    return reading;
  }

  async function push(keepalive: boolean) {
    let needsReconcile = false;
    while (!stopped && !expired && pending.size) {
      const entries = [...pending.values()].slice(0, keepalive ? keepaliveBatchSize : vocabularySyncBatchSize);
      try {
        const response = await send(entries, keepalive);
        if (response.status === 401) expired = true;
        if (!response.ok) break;
        const { synced, dueCount } = await response.json() as { synced: number; dueCount: number };
        for (const entry of entries) {
          if (pending.get(entry.itemId) === entry) pending.delete(entry.itemId);
        }
        if (!stopped) publishVocabularyDueCount(ownerId, dueCount);
        needsReconcile ||= synced < entries.length;
      } catch {
        break;
      }
    }
    return needsReconcile;
  }

  function flush(keepalive = false): Promise<void> {
    window.clearTimeout(timer);
    if (stopped || expired || !pending.size) return Promise.resolve();
    requestKeepalive ||= keepalive;
    if (reading) return reading.then(() => flush(keepalive));
    if (writing) {
      if (keepalive) flushOnExit();
      return writing;
    }
    const targetKeepalive = requestKeepalive;
    requestKeepalive = false;
    writing = push(targetKeepalive).then((needsReconcile) => {
      writing = undefined;
      if (needsReconcile) void reconcile();
    });
    return writing;
  }

  function enqueue(entry: VocabularyProgressEntry) {
    if (stopped || expired || !isCatalogItem(entry.itemId)) return;
    const queued = pending.get(entry.itemId);
    const merged = mergeVocabularyReview(entry, queued);
    if (merged !== queued) pending.set(entry.itemId, { itemId: entry.itemId, ...merged });
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), debounceMs);
  }

  function flushOnExit() {
    if (stopped || expired || !pending.size) return;
    // Keep unacknowledged rows in local storage. Duplicate deliveries are
    // harmless if an ordinary request is still in flight when the tab closes.
    const entries = [...pending.values()].slice(0, keepaliveBatchSize);
    void send(entries, true).catch(() => {});
  }

  function dispose() {
    stopped = true;
    window.clearTimeout(timer);
    readController?.abort();
  }

  return { reconcile, enqueue, flush, flushOnExit, dispose };
}
