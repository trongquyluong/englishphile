"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ArrowRight, Bell, CalendarClock, CheckCheck, Megaphone } from "lucide-react";
import { dispatchNotificationsSync } from "@/components/notifications/NotificationBell";
import {
  formatNotificationRelativeTime,
  type NotificationFeedResponse,
  type NotificationFilter,
  type NotificationItemDTO,
} from "@/lib/notifications/core";
import {
  getGuestReadSnapshot,
  getServerGuestReadSnapshot,
  parseGuestReadKeys,
  saveGuestNotificationReads,
  subscribeGuestNotificationReads,
} from "@/lib/notifications/guest-store";

export function NotificationsCenter({ initialFeed }: { initialFeed: NotificationFeedResponse }) {
  const [feed, setFeed] = useState<NotificationFeedResponse>(initialFeed);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawGuestReads = useSyncExternalStore(
    subscribeGuestNotificationReads,
    getGuestReadSnapshot,
    getServerGuestReadSnapshot,
  );
  const guestReadSet = useMemo(() => new Set(parseGuestReadKeys(rawGuestReads)), [rawGuestReads]);

  const effectiveItems = useMemo<NotificationItemDTO[]>(() => {
    if (feed.authenticated) return feed.items;
    return feed.items.map((item) => ({
      ...item,
      isRead: item.isRead || guestReadSet.has(item.key),
    }));
  }, [feed, guestReadSet]);

  const unreadCount = useMemo(
    () => effectiveItems.filter((item) => !item.isRead).length,
    [effectiveItems],
  );

  const visibleItems = useMemo(
    () => (filter === "unread" ? effectiveItems.filter((item) => !item.isRead) : effectiveItems),
    [effectiveItems, filter],
  );

  function handleItemClick(item: NotificationItemDTO) {
    if (item.isRead) return;
    if (feed.authenticated) {
      setFeed((previous) => ({
        ...previous,
        unreadCount: Math.max(0, previous.unreadCount - 1),
        items: previous.items.map((entry) =>
          entry.key === item.key ? { ...entry, isRead: true } : entry,
        ),
      }));
      void fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "single", notificationKey: item.key }),
        keepalive: true,
      })
        .then(() => {
          dispatchNotificationsSync();
        })
        .catch(() => {});
    } else {
      saveGuestNotificationReads([item.key]);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError(null);
    try {
      if (feed.authenticated) {
        const response = await fetch("/api/notifications/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        });
        if (!response.ok) throw new Error("Failed");
        setFeed((previous) => ({
          ...previous,
          unreadCount: 0,
          items: previous.items.map((entry) => ({ ...entry, isRead: true })),
        }));
        dispatchNotificationsSync();
      } else {
        saveGuestNotificationReads(effectiveItems.map((item) => item.key));
      }
    } catch {
      setError("Không thể đánh dấu đã đọc lúc này. Vui lòng thử lại.");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-5">
      <section className="rounded-2xl border border-line bg-paper p-6 sm:p-8">
        <p className="flex items-center gap-2 text-sm font-semibold text-accent">
          <Bell className="size-4" aria-hidden="true" />
          Thông báo
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
          Lịch contest và cập nhật mới
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">
          {feed.authenticated
            ? "Trạng thái đã đọc được lưu theo tài khoản của bạn trên mọi thiết bị."
            : "Khách có thể xem toàn bộ thông báo công khai; trạng thái đã đọc được lưu trên trình duyệt này."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(
              [
                { id: "all", label: `Tất cả (${effectiveItems.length})` },
                { id: "unread", label: `Chưa đọc (${unreadCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${
                  filter === tab.id
                    ? "bg-accent text-on-accent"
                    : "bg-panel-muted text-ink-soft hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={unreadCount === 0 || markingAll}
            className="btn btn-sm btn-secondary rounded-lg disabled:opacity-50"
          >
            <CheckCheck className="size-4" aria-hidden="true" />
            Đánh dấu tất cả đã đọc
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </section>

      <section className="surface rounded-2xl p-3 sm:p-4">
        {visibleItems.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink-soft" role="status">
            {filter === "unread" ? "Bạn đã đọc hết các thông báo hiện có." : "Chưa có thông báo công khai nào."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {visibleItems.map((item) => {
              const Icon = item.kind === "CONTEST" ? CalendarClock : Megaphone;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={() => handleItemClick(item)}
                    className={`flex items-start gap-4 rounded-xl px-3 py-4 transition-colors hover:bg-panel-muted sm:px-4 ${
                      item.isRead ? "opacity-80" : "bg-accent-soft/25"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${
                        item.kind === "CONTEST"
                          ? "bg-warning-soft text-warning"
                          : "bg-accent-soft text-accent-strong"
                      }`}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-soft">
                        <span>{item.kind === "CONTEST" ? "Contest sắp mở" : "Cập nhật từ Englishphile"}</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatNotificationRelativeTime(item)}</span>
                        {!item.isRead ? (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] text-accent-strong">
                            Chưa đọc
                          </span>
                        ) : null}
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-foreground">{item.title}</h2>
                      <p className="mt-1 text-sm leading-6 text-ink-soft">{item.description}</p>
                    </div>
                    <ArrowRight className="mt-2 size-4 shrink-0 text-ink-soft" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
