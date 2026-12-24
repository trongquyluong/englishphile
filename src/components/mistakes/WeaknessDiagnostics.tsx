import Link from "next/link";
import { minimumAttempts, type TimeRange, type WeaknessBucket, type WeaknessSummary } from "@/lib/diagnostics/weakness-summary";

const accuracyFormat = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
const quantity = new Intl.NumberFormat("vi-VN");
const title = "Chẩn đoán điểm yếu theo dạng bài";

function accuracy(value: number) {
  return accuracyFormat.format(value / 100);
}

function practiceHref(bucket: WeaknessBucket) {
  return bucket.activeMistakesCount
    ? "/mistakes/drill?taskType=" + bucket.key
    : bucket.recommendedRoute;
}

export function WeaknessDiagnostics({ summary, range = "all", query, guest = false }: {
  summary?: WeaknessSummary | null;
  range?: TimeRange;
  query?: URLSearchParams;
  guest?: boolean;
}) {
  function rangeHref(next: TimeRange) {
    const params = new URLSearchParams(query);
    if (next === "all") params.delete("timeRange");
    else params.set("timeRange", next);
    return "/mistakes" + (params.size ? "?" + params : "") + "#chan-doan-dang-bai";
  }
  const weakest = summary?.weakestBucket;

  return (
    <section id="chan-doan-dang-bai" aria-labelledby="weakness-title" className="grid min-w-0 scroll-mt-24 gap-4 rounded-xl border border-line bg-panel p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="weakness-title" className="text-xl font-semibold text-balance">{title}</h2>
        {!guest ? <nav aria-label="Khoảng thời gian chẩn đoán" className="flex flex-wrap gap-2">
          {([["all", "Tất cả"], ["30d", "30 ngày qua"]] as const).map(([value, label]) =>
            <Link key={value} href={rangeHref(value)} prefetch={false} aria-current={value === range ? "true" : undefined}
              className={value === range ? "btn btn-primary" : "btn btn-secondary"}>{label}</Link>
          )}
        </nav> : null}
      </div>

      {guest ? <p className="text-sm leading-6 text-ink-soft">Đăng nhập để xem tỷ lệ đúng theo dạng bài và luyện lại các câu hay sai.</p>
        : !summary ? <p className="text-sm leading-6 text-ink-soft" role="status">
          Chưa tải được chẩn đoán. <Link className="text-accent-strong underline" href={rangeHref(range)}>Tải lại chẩn đoán</Link>
        </p> : <>
          {weakest ? (
            <div className="grid justify-items-start gap-2 rounded-lg bg-panel-muted p-3 sm:p-4">
              <h3 className="font-semibold">Nên luyện trước · {weakest.label}</h3>
              <p className="text-sm tabular-nums text-ink-soft">
                {accuracy(weakest.accuracyPct ?? 0)} đúng trên {quantity.format(weakest.attemptedCount)} câu đã làm
                {weakest.activeMistakesCount ? ` · ${quantity.format(weakest.activeMistakesCount)} lỗi chưa ôn` : ""}
              </p>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2">
                <Link prefetch={false} href={practiceHref(weakest)}
                  className="btn btn-primary max-w-full whitespace-normal text-left">
                  Luyện ngay 10 câu {weakest.label}
                </Link>
                {weakest.activeMistakesCount > 0 ? <Link href={weakest.recommendedRoute} prefetch={false}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong underline">Chọn câu mới trong Gym</Link> : null}
              </div>
              <p className="text-sm text-ink-soft">{weakest.activeMistakesCount > 0
                ? "Mỗi lượt lấy tối đa 10 câu đang theo dõi của dạng này."
                : "Chọn một bài thuộc dạng này trong Gym để luyện tiếp."}</p>
            </div>
          ) : summary.totalObjectiveAttempted ? (
            <p className="text-sm leading-6 text-ink-soft">Làm ít nhất {minimumAttempts} câu cùng một dạng trong khoảng thời gian đã chọn để nhận gợi ý luyện tập.</p>
          ) : (
            <div className="grid justify-items-start gap-2 text-sm text-ink-soft">
              <p>{range === "30d" ? "Bạn chưa làm câu khách quan nào trong 30 ngày qua." : "Bạn chưa làm câu khách quan nào thuộc các dạng trong bảng."}</p>
              <Link href="/gym" prefetch={false} className="btn btn-secondary">Vào Gym</Link>
            </div>
          )}

          {summary.buckets.length > 0 ? <>
            <p className="text-sm leading-6 text-ink-soft">
              {quantity.format(summary.totalObjectiveAttempted)} câu đã làm trong kỳ · {quantity.format(summary.totalActiveMistakes)} lỗi đang theo dõi
            </p>
            <ul className="divide-y divide-line border-y border-line">
              {summary.buckets.map(bucket => <li key={bucket.key}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
                <h3 className="col-span-2 min-w-0 text-sm font-semibold sm:col-span-1">{bucket.label}</h3>
                <div className="grid min-w-0 gap-1.5 text-sm tabular-nums text-ink-soft">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold text-foreground">{bucket.accuracyPct === null ? "—" : accuracy(bucket.accuracyPct)}</span>
                    <span>{quantity.format(bucket.correctCount)}/{quantity.format(bucket.attemptedCount)} đúng</span>
                  </div>
                  {bucket.accuracyPct !== null ? <div aria-hidden="true" className="h-1.5 rounded-full bg-panel-muted">
                    <div className={"h-full rounded-full " + (bucket.accuracyPct < 60
                      ? "bg-danger" : bucket.accuracyPct < 80 ? "bg-warning" : "bg-success")} style={{ width: bucket.accuracyPct + "%" }} />
                  </div> : null}
                  <span>{quantity.format(bucket.activeMistakesCount)} lỗi chưa ôn</span>
                </div>
                <Link href={practiceHref(bucket)} prefetch={false} className="btn btn-secondary whitespace-nowrap"
                  aria-label={`Luyện 10 câu ${bucket.label}`}>Luyện 10 câu</Link>
              </li>)}
            </ul>
          </> : null}
        </>}
    </section>
  );
}
