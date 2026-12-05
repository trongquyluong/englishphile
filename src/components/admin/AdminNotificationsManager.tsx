"use client";

import { useState, type FormEvent } from "react";
import type { AnnouncementStatus } from "@prisma/client";
import { Bell, EyeOff, Pencil, Plus, Send } from "lucide-react";
import { dispatchNotificationsSync } from "@/components/notifications/NotificationBell";
import { getAdminAnnouncementDisplayStatus, validateInternalNotificationHref } from "@/lib/notifications/core";

export type AdminAnnouncementRow = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  status: AnnouncementStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
};

function toDateTimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function statusBadgeClass(tone: "published" | "scheduled" | "draft" | "hidden") {
  if (tone === "published") return "bg-accent-soft text-accent-strong";
  if (tone === "scheduled") return "bg-warning-soft text-warning";
  if (tone === "hidden") return "bg-danger-soft text-danger";
  return "bg-panel-muted text-ink-soft";
}

export function AdminNotificationsManager({
  initialAnnouncements,
}: {
  initialAnnouncements: AdminAnnouncementRow[];
}) {
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRow[]>(initialAnnouncements);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [href, setHref] = useState("");
  const [status, setStatus] = useState<AnnouncementStatus>("DRAFT");
  const [publishedAtLocal, setPublishedAtLocal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setBody("");
    setHref("");
    setStatus("DRAFT");
    setPublishedAtLocal("");
    setError(null);
  }

  function startEdit(row: AdminAnnouncementRow) {
    setEditingId(row.id);
    setTitle(row.title);
    setBody(row.body);
    setHref(row.href ?? "");
    setStatus(row.status);
    setPublishedAtLocal(toDateTimeLocalValue(row.publishedAt));
    setError(null);
    setNotice(null);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const hrefCheck = validateInternalNotificationHref(href || null);
    if (!hrefCheck.ok) {
      setError(hrefCheck.message);
      return;
    }

    const publishedAtIso = publishedAtLocal ? new Date(publishedAtLocal).toISOString() : null;
    setSaving(true);
    try {
      const endpoint = editingId
        ? `/api/admin/notifications/${encodeURIComponent(editingId)}`
        : "/api/admin/notifications";
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          href: hrefCheck.value,
          status,
          publishedAt: publishedAtIso,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        announcement?: {
          id: string;
          title: string;
          body: string;
          href: string | null;
          status: AnnouncementStatus;
          publishedAt: string | null;
          createdAt: string;
          updatedAt: string;
          createdBy?: { displayName: string } | null;
        };
      };
      if (!response.ok || !payload.announcement) {
        setError(payload.error ?? "Không thể lưu thông báo.");
        return;
      }

      const saved: AdminAnnouncementRow = {
        id: payload.announcement.id,
        title: payload.announcement.title,
        body: payload.announcement.body,
        href: payload.announcement.href,
        status: payload.announcement.status,
        publishedAt: payload.announcement.publishedAt,
        createdAt: payload.announcement.createdAt,
        updatedAt: payload.announcement.updatedAt,
        createdByName: payload.announcement.createdBy?.displayName ?? null,
      };

      setAnnouncements((previous) =>
        editingId
          ? previous.map((row) => (row.id === saved.id ? saved : row))
          : [saved, ...previous],
      );
      setNotice(editingId ? "Đã cập nhật thông báo." : "Đã lưu thông báo mới.");
      resetForm();
      dispatchNotificationsSync();
    } catch {
      setError("Lỗi kết nối khi lưu thông báo. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  async function quickUpdateStatus(row: AdminAnnouncementRow, nextStatus: AnnouncementStatus) {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/notifications/${encodeURIComponent(row.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: row.title,
          body: row.body,
          href: row.href,
          status: nextStatus,
          publishedAt:
            nextStatus === "PUBLISHED"
              ? new Date().toISOString()
              : row.publishedAt,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        announcement?: {
          id: string;
          title: string;
          body: string;
          href: string | null;
          status: AnnouncementStatus;
          publishedAt: string | null;
          createdAt: string;
          updatedAt: string;
          createdBy?: { displayName: string } | null;
        };
      };
      if (!response.ok || !payload.announcement) {
        setError(payload.error ?? "Không thể đổi trạng thái thông báo.");
        return;
      }
      const saved: AdminAnnouncementRow = {
        id: payload.announcement.id,
        title: payload.announcement.title,
        body: payload.announcement.body,
        href: payload.announcement.href,
        status: payload.announcement.status,
        publishedAt: payload.announcement.publishedAt,
        createdAt: payload.announcement.createdAt,
        updatedAt: payload.announcement.updatedAt,
        createdByName: payload.announcement.createdBy?.displayName ?? row.createdByName,
      };
      setAnnouncements((previous) => previous.map((item) => (item.id === saved.id ? saved : item)));
      setNotice(
        nextStatus === "HIDDEN"
          ? "Đã ẩn thông báo khỏi hộp thông báo công khai."
          : nextStatus === "PUBLISHED"
            ? "Đã đăng công khai thông báo."
            : "Đã chuyển thông báo về bản nháp.",
      );
      dispatchNotificationsSync();
    } catch {
      setError("Không thể cập nhật trạng thái thông báo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start">
      <section className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {editingId ? <Pencil className="size-4 text-accent" aria-hidden="true" /> : <Plus className="size-4 text-accent" aria-hidden="true" />}
            {editingId ? "Chỉnh sửa thông báo" : "Soạn thông báo mới"}
          </h2>
          {editingId ? (
            <button type="button" onClick={resetForm} className="text-xs font-semibold text-ink-soft hover:text-foreground">
              Hủy sửa
            </button>
          ) : null}
        </div>

        <form onSubmit={submitForm} className="mt-4 grid gap-4">
          <label className="grid gap-1.5 text-sm font-semibold">
            Tiêu đề
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ví dụ: Mở kho từ vựng B1–C2 mới"
              className="field min-h-11 w-full text-sm font-normal"
            />
          </label>

          <label className="grid gap-1.5 text-sm font-semibold">
            Mô tả ngắn
            <textarea
              required
              rows={3}
              maxLength={500}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Tóm tắt ngắn gọn thay đổi hoặc lịch sắp tới cho học sinh."
              className="field w-full py-2.5 text-sm font-normal"
            />
          </label>

          <label className="grid gap-1.5 text-sm font-semibold">
            Đường dẫn nội bộ (tùy chọn)
            <input
              type="text"
              maxLength={255}
              value={href}
              onChange={(event) => setHref(event.target.value)}
              placeholder="/vocabulary hoặc /contests"
              className="field min-h-11 w-full text-sm font-normal"
            />
            <span className="text-xs font-normal text-ink-soft">
              Chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng /. Bỏ trống sẽ dẫn tới /notifications.
            </span>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-semibold">
              Trạng thái
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as AnnouncementStatus)}
                className="field min-h-11 w-full text-sm font-normal"
              >
                <option value="DRAFT">Bản nháp</option>
                <option value="PUBLISHED">Đăng công khai</option>
                <option value="HIDDEN">Ẩn</option>
              </select>
            </label>

            <label className="grid gap-1.5 text-sm font-semibold">
              Giờ đăng (tùy chọn)
              <input
                type="datetime-local"
                value={publishedAtLocal}
                onChange={(event) => setPublishedAtLocal(event.target.value)}
                className="field min-h-11 w-full text-sm font-normal"
              />
            </label>
          </div>
          <p className="text-xs text-ink-soft">
            Chọn trạng thái “Đăng công khai” cùng giờ trong tương lai để hẹn giờ tự hiện trong hộp thông báo.
          </p>

          {error ? (
            <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-medium text-accent-strong">
              {notice}
            </p>
          ) : null}

          <button type="submit" disabled={saving} className="btn btn-primary rounded-lg">
            <Send className="size-4" aria-hidden="true" />
            {saving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Lưu thông báo"}
          </button>
        </form>
      </section>

      <section className="surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Bell className="size-4 text-accent" aria-hidden="true" />
            Danh sách thông báo ({announcements.length})
          </h2>
        </div>

        <div className="mt-4 grid gap-3">
          {announcements.length === 0 ? (
            <p className="rounded-xl bg-panel-muted p-4 text-sm text-ink-soft">
              Chưa có thông báo quản trị nào. Tạo thông báo đầu tiên ở biểu mẫu bên cạnh.
            </p>
          ) : (
            announcements.map((row) => {
              const display = getAdminAnnouncementDisplayStatus({
                status: row.status,
                publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
              });
              return (
                <article
                  key={row.id}
                  className="rounded-xl border border-line bg-paper p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(display.tone)}`}
                      >
                        {display.label}
                      </span>
                      <h3 className="mt-2 font-semibold text-foreground">{row.title}</h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => startEdit(row)}
                        className="btn btn-sm btn-secondary rounded-lg"
                      >
                        Sửa
                      </button>
                      {row.status !== "PUBLISHED" ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void quickUpdateStatus(row, "PUBLISHED")}
                          className="btn btn-sm btn-primary rounded-lg"
                        >
                          Đăng ngay
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void quickUpdateStatus(row, "HIDDEN")}
                          className="btn btn-sm btn-ghost rounded-lg"
                        >
                          <EyeOff className="size-3.5" aria-hidden="true" />
                          Ẩn
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-ink-soft">{row.body}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
                    <span>Đích: {row.href ?? "/notifications"}</span>
                    {row.publishedAt ? (
                      <span>Giờ đăng: {new Date(row.publishedAt).toLocaleString("vi-VN")}</span>
                    ) : null}
                    {row.createdByName ? <span>Người tạo: {row.createdByName}</span> : null}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
