"use client";

import Link from "next/link";
import { vocabularyReviewUrl } from "@/lib/vocabulary/sync";
import { useVocabularyDueCount } from "@/lib/vocabulary/use-vocabulary-due-count";

export function VocabularyDueReminder({ userId, initialCount }: { userId: string; initialCount: number }) {
  const dueCount = useVocabularyDueCount(userId, initialCount);
  if (dueCount <= 0) return null;
  return (
    <section aria-label="Nhắc ôn từ vựng" className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-line py-3">
      <p className="text-sm font-medium">Có <span className="font-semibold tabular-nums">{dueCount.toLocaleString("vi-VN")}</span> từ vựng đến hạn ôn</p>
      <Link href={vocabularyReviewUrl} className="btn btn-sm btn-secondary min-h-11 whitespace-nowrap">Ôn ngay</Link>
    </section>
  );
}
