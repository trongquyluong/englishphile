import type { ContestPersonalBest } from "@/lib/mastery/logic";

const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export function ContestPersonalBestBadge({ record }: { record?: ContestPersonalBest | null }) {
  if (!record?.eligible || (!record.isNewRecord && !record.isTiedBest)) return null;
  const delta = record.deltaPercentagePoints ?? 0;
  return (
    <span className="inline-flex max-w-full items-center rounded-md bg-success-soft px-2 py-1 text-xs leading-4 font-semibold text-success"
      title={record.isNewRecord ? `Tăng ${numberFormat.format(delta)} điểm phần trăm so với kỷ lục trước` : undefined}>
      {record.isNewRecord ? `Kỷ lục mới (+${numberFormat.format(delta)}%)` : "Chạm kỷ lục cá nhân"}
    </span>
  );
}
