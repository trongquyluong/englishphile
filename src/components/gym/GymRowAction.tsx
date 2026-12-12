"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { CatalogRow } from "@/lib/gym/catalog";
import { getSafeSessionStorage, loadWritingDraft } from "@/lib/writing-draft";

function subscribe() { return () => {}; }
function serverDraft() { return false; }

export function GymRowAction({ href, attempted, draft }: { href: string; attempted: boolean; draft?: CatalogRow["draft"] }) {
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

  return <Link href={href} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">
    {hasDraft ? "Tiếp tục" : attempted ? "Làm lại" : "Vào làm"}
  </Link>;
}
