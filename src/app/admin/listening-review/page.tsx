import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CreateReviewSessionForm } from "@/components/admin/listening-review/ListeningReviewDesk";
import { diagnoseListeningSnapshotProvenanceAction } from "@/app/admin/listening-review/actions";
import { requireAdmin } from "@/lib/auth/session";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { createListeningReviewService } from "@/lib/listening-review/service";
import type { ReviewRole, ReviewSessionState } from "@/lib/listening-review/types";

const STATE_LABELS: Readonly<Record<ReviewSessionState, string>> = {
  DRAFT: "Đang chuẩn bị",
  IN_REVIEW: "Đang duyệt",
  READY_FOR_SIGN_OFF: "Sẵn sàng ký duyệt",
  FINALIZED: "Đã hoàn tất",
  VOID: "Đã hủy",
};

const ROLE_LABELS: Readonly<Record<ReviewRole, string>> = {
  CONTENT_REVIEWER: "Duyệt nội dung",
  DELIVERY_REVIEWER: "Duyệt phân phối",
};

function formatUtc(value: string): string {
  return `${new Date(value).toLocaleString("vi-VN", { timeZone: "UTC" })} UTC`;
}

function requireAvailableReviewDesk(): void {
  try {
    requireListeningReviewFeature();
  } catch {
    notFound();
  }
}

export default async function ListeningReviewPage() {
  requireAvailableReviewDesk();
  const user = await requireAdmin();
  const sessionList = await createListeningReviewService().listSessions({ actorUserId: user.id });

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

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="review-session-list-heading">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Dấu vết phiên duyệt</p>
            <h2 id="review-session-list-heading" className="mt-2 text-lg font-semibold">Các phiên hiện có</h2>
          </div>
          <p role="status" className="text-xs font-semibold text-ink-soft">{sessionList.sessions.length} phiên gần nhất</p>
        </div>
        {sessionList.truncated ? (
          <p role="status" className="mt-4 rounded-lg bg-warning-soft px-3 py-2 text-xs leading-5 text-warning">
            Còn các phiên cũ hơn vẫn được lưu trong hệ thống nhưng không hiển thị trong danh sách gần nhất này.
          </p>
        ) : null}
        {sessionList.sessions.length > 0 ? (
          <ul className="divide-y divide-line">
            {sessionList.sessions.map((session) => (
              <li key={session.sessionId} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="break-all font-mono text-xs font-semibold">{session.sessionId}</p>
                    <span className="rounded-md bg-panel-muted px-2 py-1 text-xs font-semibold">{STATE_LABELS[session.state]}</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-ink-soft">
                    Phiên bản {session.version} · Cập nhật {formatUtc(session.updatedAt)}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-ink-soft">
                    {session.assignedRoles.length > 0
                      ? `Đã phân công: ${session.assignedRoles.map((role) => ROLE_LABELS[role]).join(" · ")}`
                      : "Chưa phân công người duyệt."}
                    {session.canManageLifecycle ? " Bạn là người tạo phiên." : ""}
                  </p>
                </div>
                <Link
                  href={`/admin/listening-review/${encodeURIComponent(session.sessionId)}`}
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-foreground px-3 text-sm font-semibold text-background"
                >
                  {session.state === "IN_REVIEW" ? "Tiếp tục duyệt" : session.state === "FINALIZED" || session.state === "VOID" ? "Mở lịch sử" : "Mở phiên"}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-5 text-sm leading-6 text-ink-soft">Chưa có phiên duyệt Listening. Tạo phiên đầu tiên từ nguồn chuẩn bên dưới.</p>
        )}
      </section>

      <section className="surface rounded-2xl p-5 sm:p-6" aria-labelledby="snapshot-provenance-heading">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Chẩn đoán tạm thời</p>
        <h2 id="snapshot-provenance-heading" className="mt-2 text-lg font-semibold">Kiểm tra nguồn phiên duyệt</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">
          Thao tác chỉ đọc này kiểm tra nguồn mã phiên bản chuẩn. Không tạo phiên, không lưu khóa thao tác và không thay đổi dữ liệu duyệt.
        </p>
        <form action={diagnoseListeningSnapshotProvenanceAction} className="mt-4">
          <button type="submit" className="min-h-10 rounded-lg bg-panel-muted px-3 text-sm font-semibold text-foreground">Chạy kiểm tra chỉ đọc</button>
        </form>
      </section>

      <CreateReviewSessionForm initialIdempotencyKey={randomUUID()} />
    </div>
  );
}
