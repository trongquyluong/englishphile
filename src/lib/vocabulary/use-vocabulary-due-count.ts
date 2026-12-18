"use client";

import { useEffect, useState } from "react";
import { publishVocabularyDueCount, vocabularyDueCountEvent, type VocabularyDueCountUpdate } from "./progress-sync";
import { vocabularyOwnerHeader } from "./sync";

export function useVocabularyDueCount(ownerId: string | undefined, initialCount: number, refresh = false) {
  const [snapshot, setSnapshot] = useState<(VocabularyDueCountUpdate & { initialCount: number }) | null>(null);

  useEffect(() => {
    if (!ownerId) return;
    let request: AbortController | undefined;
    const onUpdate = (event: Event) => {
      const update = (event as CustomEvent<VocabularyDueCountUpdate>).detail;
      if (update?.ownerId !== ownerId) return;
      request?.abort();
      setSnapshot({ ...update, initialCount });
    };
    const refreshCount = () => {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void fetch("/api/vocabulary/progress/summary", {
        cache: "no-store",
        signal: controller.signal,
        headers: { [vocabularyOwnerHeader]: ownerId },
      }).then(async (response) => {
        if (!response.ok) return;
        const { dueCount } = await response.json() as { dueCount: unknown };
        if (!controller.signal.aborted) publishVocabularyDueCount(ownerId, dueCount);
      }).catch(() => { /* Keep the last valid badge. */ });
    };
    window.addEventListener(vocabularyDueCountEvent, onUpdate);
    if (refresh) {
      window.addEventListener("focus", refreshCount);
      window.addEventListener("online", refreshCount);
    }
    const timer = refresh ? window.setInterval(refreshCount, 60_000) : undefined;
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener(vocabularyDueCountEvent, onUpdate);
      window.removeEventListener("focus", refreshCount);
      window.removeEventListener("online", refreshCount);
    };
  }, [ownerId, initialCount, refresh]);

  if (!ownerId) return 0;
  return snapshot?.ownerId === ownerId && snapshot.initialCount === initialCount ? snapshot.dueCount : initialCount;
}
