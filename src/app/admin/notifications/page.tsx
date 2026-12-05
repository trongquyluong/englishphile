import Link from "next/link";
import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { AdminNotificationsManager } from "@/components/admin/AdminNotificationsManager";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminAnnouncements } from "@/lib/notifications/service";

export const metadata: Metadata = {
  title: "Quản trị Thông báo",
  description: "Soạn, hẹn giờ đăng và quản lý thông báo cập nhật cho học sinh Englishphile.",
};

export default async function AdminNotificationsPage() {
  await requireAdmin();
  const rows = await listAdminAnnouncements();

  return (
    <div className="grid gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-accent">Quản trị</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Thông báo</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Soạn bản nháp, hẹn giờ đăng hoặc ẩn thông báo cập nhật hiển thị ở chuông thông báo trên web.
          </p>
        </div>
        <Link href="/notifications" className="btn btn-sm btn-secondary self-start rounded-lg sm:self-auto">
          <Bell className="size-4" aria-hidden="true" />
          Xem hộp thông báo
        </Link>
      </div>

      <AdminNotificationsManager
        initialAnnouncements={rows.map((row) => ({
          id: row.id,
          title: row.title,
          body: row.body,
          href: row.href,
          status: row.status,
          publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
          createdAt: row.createdAt.toISOString(),
          updatedAt: row.updatedAt.toISOString(),
          createdByName: row.createdBy?.displayName ?? null,
        }))}
      />
    </div>
  );
}
