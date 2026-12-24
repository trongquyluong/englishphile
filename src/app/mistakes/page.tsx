import type { Metadata } from "next";
import Link from "next/link";
import { NotebookEntry } from "@/components/mistakes/NotebookEntry";
import { MistakeSignIn } from "@/components/mistakes/MistakeSignIn";
import { getCurrentUser } from "@/lib/auth/session";
import { mistakeCategoryLabels, mistakeStatusLabels, mistakeTagLabels, readMistakeFilters, type MistakeFilters } from "@/lib/mistakes/contracts";
import { readNotebook } from "@/lib/mistakes/store.server";

export const metadata: Metadata = { title: "Sổ lỗi sai", robots: { index: false, follow: false } };

function href(filters: MistakeFilters, page: number) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, page })) if (value) next.set(key, String(value));
  return "/mistakes?" + next.toString();
}

export default async function MistakesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) return <MistakeSignIn next="/mistakes" />;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string" && value) params.set(key, value);
  const filters: MistakeFilters = readMistakeFilters(params) ?? { page: 1, status: "ACTIVE" };
  const notebook = await readNotebook(user.id, filters).catch(() => null);
  return <div className="mx-auto grid w-full max-w-4xl gap-6">
    <header className="grid gap-2">
      <h1 className="page-title">Sổ lỗi sai</h1>
      <p className="max-w-prose text-ink-soft">Ôn lại câu đã lưu từ đề thi thử và bài luyện Gym.</p>
    </header>
    {notebook ? <>
      <section className="grid gap-4 border-y border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" aria-label="Tiến độ ôn tập">
        <dl className="grid grid-cols-3 gap-2 sm:gap-4">
          {[
            ["Cần ôn hôm nay", notebook.dueCount],
            ["Đang theo dõi", notebook.activeCount],
            ["Đã làm chủ", notebook.masteredCount],
          ].map(([label, value]) => <div key={label} className="grid gap-1">
            <dt className="text-sm text-ink-soft">{label}</dt><dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>)}
        </dl>
        {notebook.filteredDueCount > 0 ? <Link className="btn btn-primary justify-self-start"
          href={"/mistakes/drill?" + new URLSearchParams({
            ...(filters.category ? { category: filters.category } : {}), ...(filters.level ? { level: filters.level } : {}),
          }).toString()}>Ôn ngay {Math.min(10, notebook.filteredDueCount)} câu đến hạn</Link>
          : <p className="text-sm text-ink-soft">Chưa có câu đến hạn{filters.category || filters.level ? " trong nhóm này" : ""}.</p>}
      </section>

      <form action="/mistakes" className="flex flex-wrap items-end gap-3" aria-label="Lọc câu đã lưu">
        <label className="grid gap-1 text-sm font-semibold">Kỹ năng
          <select className="field min-h-11 px-2" name="category" defaultValue={filters.category ?? ""}>
            <option value="">Tất cả</option>
            {(["LEXICO_GRAMMAR", "READING", "WRITING"] as const).map(value =>
              <option key={value} value={value}>{mistakeCategoryLabels[value]}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Cấp học
          <select className="field min-h-11 px-2" name="level" defaultValue={filters.level ?? ""}>
            <option value="">Tất cả</option><option>THCS</option><option>THPT</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Nhãn lỗi
          <select className="field min-h-11 px-2" name="errorTag" defaultValue={filters.errorTag ?? ""}>
            <option value="">Tất cả</option>
            {Object.entries(mistakeTagLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Trạng thái
          <select className="field min-h-11 px-2" name="status" defaultValue={filters.status}>
            {Object.entries(mistakeStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="dueOnly" value="1" defaultChecked={filters.dueOnly === "1"} /> Chỉ câu đến hạn
        </label>
        <button className="btn btn-secondary min-h-11" type="submit">Lọc câu</button>
      </form>

      {notebook.entries.length ? <ul className="grid gap-3">
        {notebook.entries.map(entry => <li key={entry.id}><NotebookEntry item={entry} /></li>)}
      </ul> : <div className="grid justify-items-start gap-3 rounded-xl border border-line bg-panel p-5">
        <p>{notebook.activeCount || notebook.masteredCount || filters.status !== "ACTIVE"
          ? "Chưa có câu trong bộ lọc này." : "Bạn chưa có câu đang theo dõi. Các câu sai hoặc bỏ trống sẽ được thêm sau khi nộp bài luyện."}</p>
        {(filters.category || filters.level || filters.errorTag || filters.dueOnly || filters.status !== "ACTIVE")
          ? <Link href="/mistakes" className="btn btn-secondary">Xóa bộ lọc</Link>
          : <Link href="/gym" className="btn btn-secondary">Vào Gym</Link>}
      </div>}
      {notebook.page > 1 || notebook.hasNext ? <nav aria-label="Trang Sổ lỗi sai" className="flex items-center gap-3">
        {notebook.page > 1 ? <Link href={href(filters, notebook.page - 1)} className="btn btn-secondary">Trang trước</Link> : null}
        <span>Trang {notebook.page}</span>
        {notebook.hasNext ? <Link href={href(filters, notebook.page + 1)} className="btn btn-secondary">Trang sau</Link> : null}
      </nav> : null}
    </> : <p role="status">Chưa thể tải Sổ lỗi sai. <Link className="text-accent-strong underline" href="/mistakes">Tải lại Sổ lỗi sai</Link></p>}
    <Link href="/wrong-questions" className="justify-self-start text-sm text-accent-strong underline">Xem câu sai từ các bài luyện khác</Link>
  </div>;
}
