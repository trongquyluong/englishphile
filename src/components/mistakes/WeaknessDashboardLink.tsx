import Link from "next/link";
import type { WeaknessBucket } from "@/lib/diagnostics/weakness-summary";

export function WeaknessDashboardLink({ weakest }: { weakest?: WeaknessBucket | null }) {
  return <Link href="/mistakes#chan-doan-dang-bai" prefetch={false}
    className="block rounded-xl border border-line bg-panel px-4 py-3 text-sm font-semibold text-accent-strong hover:underline">
    {weakest ? `Dạng nên luyện trước · ${weakest.label}` : "Xem chẩn đoán điểm yếu theo dạng bài"}
  </Link>;
}
