"use client";

import { PracticeEntryLink } from "./PracticeEntryLink";
import { useSyncExternalStore } from "react";
import type { CatalogRow } from "@/lib/gym/catalog";
import { getSafeSessionStorage, loadWritingDraft } from "@/lib/writing-draft";

function subscribe() { return () => {}; }
function serverDraft() { return false; }

export function GymRowAction({ href, attempted, timed, draft }: { href: string; attempted: boolean; timed?: CatalogRow["timed"]; draft?: CatalogRow["draft"] }) {
  const hasDraft = useSyncExternalStore(subscribe, () => {
    if (!draft) return false;
    const storage = getSafeSessionStorage(window);
    if (!storage) return false;
    if ("writingKey" in draft) {
      const saved = loadWritingDraft({ getItem: key => storage.getItem(key), setItem() {}, removeItem() {} }, draft.writingKey);
      return Boolean(saved && saved.timestamp > (draft.submittedAt ?? 0));
    }
    try {
      if (draft.pendingKey && storage.getItem(draft.pendingKey)) return true;
      const raw = storage.getItem(draft.practiceKey);
      return Boolean(raw && Object.values(JSON.parse(raw)).some(answer => String(answer ?? "").trim()));
    } catch { return false; }
  }, serverDraft);

  const continuing = timed?.active || hasDraft;
  const retrying = attempted && !continuing;
  const destination = retrying && (timed || (draft && "writingKey" in draft)) ? href + (href.includes("?") ? "&" : "?") + "retry=1" : href;

  return <PracticeEntryLink href={destination} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
    {continuing ? "Tiếp tục" : retrying ? "Làm lại" : "Vào làm"}
  </PracticeEntryLink>;
}
