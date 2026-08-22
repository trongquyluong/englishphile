import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CreateReviewSessionForm } from "@/components/admin/listening-review/ListeningReviewDesk";
import { requireAdmin } from "@/lib/auth/session";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";

function requireAvailableReviewDesk(): void {
  try {
    requireListeningReviewFeature();
  } catch {
    notFound();
  }
}

export default async function ListeningReviewPage() {
  requireAvailableReviewDesk();
  await requireAdmin();

  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-accent">Quản trị · Listening</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">Bàn duyệt bằng chứng</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-soft">
            Thu thập quyết định nội dung và kiểm chứng phân phối cho gói Listening thử nghiệm. Mọi quyết định đã nộp và bằng chứng đã liên kết đều bất biến.
          </p>
        </div>
        <Link href="/admin" className="inline-flex min-h-10 items-center rounded-lg bg-panel-muted px-3 text-sm font-semibold">Về trang quản trị</Link>
      </div>

      <section className="surface rounded-2xl p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Phạm vi PR21A</p>
        <div className="mt-3 grid gap-4 text-sm leading-6 sm:grid-cols-3">
          <p><strong>Tám câu hỏi</strong><br /><span className="text-ink-soft">Duyệt từng mã băm chuẩn.</span></p>
          <p><strong>Hai vai trò độc lập</strong><br /><span className="text-ink-soft">Nội dung và phân phối.</span></p>
          <p><strong>19 yêu cầu</strong><br /><span className="text-ink-soft">Độ phủ trình duyệt, thiết bị và hỗ trợ.</span></p>
        </div>
      </section>

      <CreateReviewSessionForm initialIdempotencyKey={randomUUID()} />
    </div>
  );
}
