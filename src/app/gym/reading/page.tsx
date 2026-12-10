import Link from "next/link";
import { getCatalogPage, GymCatalog } from "@/components/gym/GymCatalog";
import { getCurrentUser } from "@/lib/auth/session";
import { hasCompletedDiagnostic } from "@/lib/diagnostic";
import type { CatalogParams } from "@/lib/gym/catalog";
import { addPracticeResults, getProblemCatalog } from "@/lib/gym/catalog.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { getPersonalizedRecommendations } from "@/lib/recommendations";

export default async function GymReadingPage({ searchParams }: { searchParams?: Promise<CatalogParams> } = {}) {
  if (!isListeningLearnerEnabled()) {
    return <section className="surface rounded-2xl p-6">
      <h1 className="text-2xl font-semibold">Luyện đọc hiểu</h1>
      <p className="mt-3 text-sm text-ink-soft">Chọn bài đọc trong kho luyện tập. Một số bài và gợi ý cá nhân có thể chưa hiển thị.</p>
      <Link href="/problems?mode=reading" className="btn btn-secondary mt-5 inline-flex">Xem bài đọc</Link>
    </section>;
  }
  const [user, entries, params] = await Promise.all([getCurrentUser(), getProblemCatalog(["READING"], true), searchParams]);
  const catalog = getCatalogPage(entries.map(({ row }) => row), params ?? {});
  const [recommendations, diagnosticCompleted] = await Promise.all([
    user ? getPersonalizedRecommendations(user.id, 8) : [],
    user ? hasCompletedDiagnostic(user.id) : false,
    addPracticeResults(catalog.rows, entries, user?.id),
  ]);
  const suggested = recommendations.filter(item => item.skillType === "READING").slice(0, 3);

  return <GymCatalog title="Luyện đọc hiểu" base="/gym/reading" catalog={catalog}>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium text-accent-strong">
      {!diagnosticCompleted ? <Link href="/diagnostic" className="inline-flex min-h-11 items-center hover:underline">Kiểm tra trình độ</Link> : null}
      <Link href="/problems?mode=reading" className="inline-flex min-h-11 items-center hover:underline">Xem tất cả bài đọc</Link>
    </div>
    {suggested.length ? <aside className="rounded-lg border border-line bg-paper px-4 py-3" aria-labelledby="reading-suggestions">
      <h2 id="reading-suggestions" className="text-sm font-semibold">Gợi ý đọc hiểu</h2>
      <ul className="mt-1 divide-y divide-line">
        {suggested.map(item => <li key={item.id} className="py-2 text-sm">
          <Link href={item.actionLink} className="font-medium text-accent-strong hover:underline">{item.title}</Link>
          <span className="text-ink-soft"> · {item.reason}</span>
        </li>)}
      </ul>
    </aside> : null}
  </GymCatalog>;
}
