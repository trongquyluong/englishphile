import Link from "next/link";

/** Historical submissions do not yet carry trusted content provenance. */
export function HistoryUnavailable({ showNavigation = false }: { showNavigation?: boolean }) {
  return (
    <section className="surface rounded-2xl p-6">
      <h1 className="text-2xl font-semibold">Thông tin tạm thời không khả dụng</h1>
      <p className="mt-3 text-sm leading-6 text-ink-soft">
        Tiến độ và lịch sử luyện tập chưa thể hiển thị lúc này. Bạn vẫn có thể chọn bài luyện trong Gym.
      </p>
      <Link href="/gym" className="btn btn-primary mt-5 inline-flex">Vào Gym</Link>
      {showNavigation ? (
        <nav aria-label="Đi đến các khu vực luyện tập" className="mt-5 flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/diagnostic">Kiểm tra đầu vào</Link>
          <Link href="/contests">Contests</Link>
          <Link href="/wiki">Wiki</Link>
        </nav>
      ) : null}
    </section>
  );
}
