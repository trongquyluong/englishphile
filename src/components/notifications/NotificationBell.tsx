"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bell, CalendarClock, CheckCheck, Megaphone, RefreshCw } from "lucide-react";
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

export const NOTIFICATIONS_SYNC_EVENT = "englishphile-notifications-sync";

export function dispatchNotificationsSync() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_SYNC_EVENT));
  }
}

type NotificationBellProps = {
  isAuthenticated: boolean;
  initialFeed?: NotificationFeedResponse | null;
};

export function NotificationBell({ isAuthenticated, initialFeed = null }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [feed, setFeed] = useState<NotificationFeedResponse | null>(initialFeed);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const rawGuestReads = useSyncExternalStore(
    subscribeGuestNotificationReads,
    getGuestReadSnapshot,
    getServerGuestReadSnapshot,
  );
  const guestReadSet = useMemo(() => new Set(parseGuestReadKeys(rawGuestReads)), [rawGuestReads]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/notifications?limit=20", {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch notifications");
      }
      const data = (await response.json()) as NotificationFeedResponse;
      setFeed(data);
    } catch {
      setError("Không thể tải thông báo. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/notifications?limit=20", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Failed to fetch notifications");
        return (await response.json()) as NotificationFeedResponse;
      })
      .then((data) => {
        if (active) {
          setFeed(data);
          setError(null);
        }
      })
      .catch(() => {
        if (active) {
          setError("Không thể tải thông báo. Vui lòng thử lại.");
        }
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    const onSync = () => {
      void loadFeed();
    };
    window.addEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);
    return () => window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);
  }, [loadFeed]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  const effectiveItems = useMemo<NotificationItemDTO[]>(() => {
    if (!feed) return [];
    if (feed.authenticated || isAuthenticated) return feed.items;
    return feed.items.map((item) => ({
      ...item,
      isRead: item.isRead || guestReadSet.has(item.key),
    }));
  }, [feed, guestReadSet, isAuthenticated]);

  const unreadCount = useMemo(() => {
    if (!feed) return 0;
    if (feed.authenticated || isAuthenticated) {
      return feed.unreadCount;
    }
    return effectiveItems.filter((item) => !item.isRead).length;
  }, [effectiveItems, feed, isAuthenticated]);

  const visibleItems = useMemo(() => {
    if (filter === "unread") return effectiveItems.filter((item) => !item.isRead);
    return effectiveItems;
  }, [effectiveItems, filter]);

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void loadFeed();
    }
  }

  function handleItemClick(item: NotificationItemDTO) {
    setOpen(false);
    if (item.isRead) return;

    if (feed?.authenticated || isAuthenticated) {
      setFeed((previous) => {
        if (!previous) return previous;
        const alreadyRead = previous.items.find((entry) => entry.key === item.key)?.isRead;
        return {
          ...previous,
          unreadCount: alreadyRead ? previous.unreadCount : Math.max(0, previous.unreadCount - 1),
          items: previous.items.map((entry) =>
            entry.key === item.key ? { ...entry, isRead: true } : entry,
          ),
        };
      });
      void fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "single", notificationKey: item.key }),
        keepalive: true,
      })
        .then(() => {
          dispatchNotificationsSync();
        })
        .catch(() => {
          // Best-effort sync; next reload or refresh reconciles state.
        });
    } else {
      saveGuestNotificationReads([item.key]);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError(null);
    try {
      if (feed?.authenticated || isAuthenticated) {
        const response = await fetch("/api/notifications/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        });
        if (!response.ok) {
          throw new Error("Failed to mark all read");
        }
        setFeed((previous) =>
          previous
            ? {
                ...previous,
                unreadCount: 0,
                items: previous.items.map((entry) => ({ ...entry, isRead: true })),
              }
            : previous,
        );
        dispatchNotificationsSync();
      } else {
        saveGuestNotificationReads(effectiveItems.map((item) => item.key));
      }
    } catch {
      setError("Không thể cập nhật trạng thái đã đọc. Vui lòng thử lại.");
    } finally {
      setMarkingAll(false);
    }
  }

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(event) => {
        if (!open) return;
        const nextFocused = event.relatedTarget as Node | null;
        if (nextFocused && !containerRef.current?.contains(nextFocused)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Thông báo"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={handleToggle}
        className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-2 text-ink-soft transition-colors hover:bg-panel-muted hover:text-foreground"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-on-accent tabular-nums"
          >
            {badgeText}
          </span>
        ) : null}
      </button>

      {open ? (
        <section
          id={panelId}
          aria-label="Danh sách thông báo"
          className="surface fixed inset-x-3 top-16 z-50 flex max-h-[min(32rem,calc(100dvh-5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Thông báo</h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-strong tabular-nums">
                  {unreadCount} chưa đọc
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={unreadCount === 0 || markingAll}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-accent-strong transition-colors hover:bg-panel-muted disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Đánh dấu tất cả đã đọc
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-b border-line px-4 py-2">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "unread", label: "Chưa đọc" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? "bg-accent-soft text-accent-strong"
                    : "text-ink-soft hover:bg-panel-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loading && !feed ? (
              <p className="px-3 py-8 text-center text-sm text-ink-soft" role="status">
                Đang tải thông báo...
              </p>
            ) : error ? (
              <div className="grid justify-items-center gap-3 px-3 py-6 text-center" role="alert">
                <p className="text-sm text-danger">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadFeed()}
                  className="btn btn-sm btn-secondary rounded-lg"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Thử lại
                </button>
              </div>
            ) : visibleItems.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-ink-soft" role="status">
                {filter === "unread" ? "Không có thông báo chưa đọc." : "Chưa có thông báo nào."}
              </p>
            ) : (
              <ul className="grid gap-1">
                {visibleItems.map((item) => {
                  const Icon = item.kind === "CONTEST" ? CalendarClock : Megaphone;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={() => handleItemClick(item)}
                        className={`flex items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-panel-muted ${
                          item.isRead ? "opacity-80" : "bg-accent-soft/30"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                            item.kind === "CONTEST"
                              ? "bg-warning-soft text-warning"
                              : "bg-accent-soft text-accent-strong"
                          }`}
                        >
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2 text-[11px] font-semibold text-ink-soft">
                            <span>{item.kind === "CONTEST" ? "Contest sắp mở" : "Cập nhật"}</span>
                            <span className="shrink-0 tabular-nums">
                              {formatNotificationRelativeTime(item)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5">
                            {!item.isRead ? (
                              <span
                                className="size-2 shrink-0 rounded-full bg-accent"
                                aria-label="Chưa đọc"
                              />
                            ) : null}
                            <span
                              className={`block truncate text-sm ${
                                item.isRead ? "font-medium text-foreground" : "font-semibold text-foreground"
                              }`}
                            >
                              {item.title}
                            </span>
                          </span>
                          <span className="mt-1 line-clamp-2 block text-xs leading-5 text-ink-soft">
                            {item.description}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-line bg-paper px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-9 items-center justify-center text-xs font-semibold text-accent-strong hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
