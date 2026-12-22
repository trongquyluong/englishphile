import type { AnnouncementStatus, ContestStatus, ContestVisibility } from "@prisma/client";

export const UPCOMING_CONTEST_WINDOW_DAYS = 7;
export const UPCOMING_CONTEST_WINDOW_MS = UPCOMING_CONTEST_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const MAX_NOTIFICATION_TITLE_LENGTH = 140;
export const MAX_NOTIFICATION_BODY_LENGTH = 500;
export const MAX_NOTIFICATION_HREF_LENGTH = 255;

export type NotificationKind = "CONTEST" | "ANNOUNCEMENT";
export type NotificationFilter = "all" | "unread";

export type NotificationItemDTO = {
  key: string;
  kind: NotificationKind;
  title: string;
  description: string;
  href: string;
  timestamp: string;
  startsAt: string | null;
  isRead: boolean;
};

export type NotificationFeedResponse = {
  items: NotificationItemDTO[];
  unreadCount: number;
  totalCount: number;
  authenticated: boolean;
};

export type ContestNotificationSource = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: ContestStatus;
  visibility: ContestVisibility;
  startsAt: Date | null;
  endsAt: Date | null;
  durationMinutes: number | null;
  createdAt: Date;
};

export type AnnouncementNotificationSource = {
  id: string;
  title: string;
  body: string;
  href: string | null;
  status: AnnouncementStatus;
  publishedAt: Date | null;
  createdAt: Date;
};

export type AdminAnnouncementInput = {
  title: string;
  body: string;
  href: string | null;
  status: AnnouncementStatus;
  publishedAt: Date | null;
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; message: string };

export function isValidNotificationKey(value: unknown): value is string {
  return typeof value === "string" && /^(contest|announcement):[a-zA-Z0-9_-]{3,100}$/.test(value);
}

export function validateInternalNotificationHref(
  raw: string | null | undefined,
): ValidationResult<string | null> {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, message: "Liên kết đích không hợp lệ." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > MAX_NOTIFICATION_HREF_LENGTH) {
    return { ok: false, message: `Liên kết đích tối đa ${MAX_NOTIFICATION_HREF_LENGTH} ký tự.` };
  }
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { ok: false, message: "Liên kết đích không được chứa khoảng trắng hoặc ký tự điều khiển." };
  }
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return { ok: false, message: "Chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng /." };
  }
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return { ok: false, message: "Liên kết đích phải là đường dẫn nội bộ hợp lệ." };
  }
  try {
    const parsed = new URL(trimmed, "https://englishphile.local");
    if (parsed.origin !== "https://englishphile.local" || !parsed.pathname.startsWith("/")) {
      return { ok: false, message: "Chỉ chấp nhận đường dẫn nội bộ hợp lệ." };
    }
    return { ok: true, value: `${parsed.pathname}${parsed.search}${parsed.hash}` };
  } catch {
    return { ok: false, message: "Liên kết đích không đúng định dạng đường dẫn nội bộ." };
  }
}

export function parseAnnouncementStatus(value: unknown): AnnouncementStatus | null {
  if (value === "DRAFT" || value === "PUBLISHED" || value === "HIDDEN") {
    return value;
  }
  return null;
}

export function parseAdminAnnouncementInput(
  raw: unknown,
  now = new Date(),
): ValidationResult<AdminAnnouncementInput> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "Dữ liệu thông báo không hợp lệ." };
  }
  const record = raw as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (!title) {
    return { ok: false, message: "Vui lòng nhập tiêu đề thông báo." };
  }
  if (title.length > MAX_NOTIFICATION_TITLE_LENGTH) {
    return { ok: false, message: `Tiêu đề tối đa ${MAX_NOTIFICATION_TITLE_LENGTH} ký tự.` };
  }

  const body = typeof record.body === "string" ? record.body.trim() : "";
  if (!body) {
    return { ok: false, message: "Vui lòng nhập mô tả ngắn cho thông báo." };
  }
  if (body.length > MAX_NOTIFICATION_BODY_LENGTH) {
    return { ok: false, message: `Mô tả ngắn tối đa ${MAX_NOTIFICATION_BODY_LENGTH} ký tự.` };
  }

  const hrefResult = validateInternalNotificationHref(
    record.href === undefined ? null : (record.href as string | null),
  );
  if (!hrefResult.ok) return hrefResult;

  const status = parseAnnouncementStatus(record.status ?? "DRAFT");
  if (!status) {
    return { ok: false, message: "Trạng thái thông báo không hợp lệ." };
  }

  let publishedAt: Date | null = null;
  if (record.publishedAt !== undefined && record.publishedAt !== null && record.publishedAt !== "") {
    if (typeof record.publishedAt !== "string") {
      return { ok: false, message: "Giờ đăng không hợp lệ." };
    }
    const parsedDate = new Date(record.publishedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      return { ok: false, message: "Giờ đăng không đúng định dạng ngày giờ." };
    }
    publishedAt = parsedDate;
  } else if (status === "PUBLISHED") {
    publishedAt = now;
  }

  return {
    ok: true,
    value: {
      title,
      body,
      href: hrefResult.value,
      status,
      publishedAt,
    },
  };
}

export function isUpcomingPublicContest(
  contest: Pick<ContestNotificationSource, "visibility" | "status" | "startsAt" | "endsAt">,
  now = new Date(),
  windowMs = UPCOMING_CONTEST_WINDOW_MS,
): boolean {
  if (contest.visibility !== "PUBLIC") return false;
  if (contest.status !== "SCHEDULED") return false;
  if (!contest.startsAt) return false;
  const startMs = contest.startsAt.getTime();
  const nowMs = now.getTime();
  if (startMs <= nowMs || startMs > nowMs + windowMs) return false;
  if (contest.endsAt && contest.endsAt.getTime() <= startMs) return false;
  return true;
}

export function isVisiblePublicAnnouncement(
  announcement: Pick<AnnouncementNotificationSource, "status" | "publishedAt">,
  now = new Date(),
): boolean {
  if (announcement.status !== "PUBLISHED") return false;
  if (announcement.publishedAt && announcement.publishedAt.getTime() > now.getTime()) return false;
  return true;
}

function formatContestStartLabel(date: Date): string {
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export function buildNotificationFeed(input: {
  contests: readonly ContestNotificationSource[];
  announcements: readonly AnnouncementNotificationSource[];
  readKeys?: ReadonlySet<string>;
  now?: Date;
  filter?: NotificationFilter;
  limit?: number;
}): Omit<NotificationFeedResponse, "authenticated"> {
  const now = input.now ?? new Date();
  const readKeys = input.readKeys ?? new Set<string>();
  const filter = input.filter ?? "all";

  type SortableEntry = { sortMs: number; item: NotificationItemDTO };
  const entries: SortableEntry[] = [];
  const seenContestIds = new Set<string>();

  for (const contest of input.contests) {
    if (seenContestIds.has(contest.id)) continue;
    if (!isUpcomingPublicContest(contest, now)) continue;
    seenContestIds.add(contest.id);

    const startsAt = contest.startsAt!;
    const key = `contest:${contest.id}`;
    const startText = formatContestStartLabel(startsAt);
    const durationPart = contest.durationMinutes ? ` · ${contest.durationMinutes} phút` : "";
    const description = contest.description?.trim()
      ? `Bắt đầu ${startText}${durationPart} — ${contest.description.trim()}`
      : `Bắt đầu ${startText}${durationPart}. Chuẩn bị tham gia đúng giờ.`;
    const enteredWindowMs = startsAt.getTime() - UPCOMING_CONTEST_WINDOW_MS;
    const sortMs = Math.max(contest.createdAt.getTime(), enteredWindowMs);

    entries.push({
      sortMs,
      item: {
        key,
        kind: "CONTEST",
        title: contest.title,
        description: description.slice(0, 200),
        href: `/contests/${contest.slug}`,
        timestamp: startsAt.toISOString(),
        startsAt: startsAt.toISOString(),
        isRead: readKeys.has(key),
      },
    });
  }

  for (const announcement of input.announcements) {
    if (!isVisiblePublicAnnouncement(announcement, now)) continue;
    const key = `announcement:${announcement.id}`;
    const publishedAt = announcement.publishedAt ?? announcement.createdAt;
    const safeHref = validateInternalNotificationHref(announcement.href);

    entries.push({
      sortMs: publishedAt.getTime(),
      item: {
        key,
        kind: "ANNOUNCEMENT",
        title: announcement.title,
        description: announcement.body,
        href: safeHref.ok && safeHref.value ? safeHref.value : "/notifications",
        timestamp: publishedAt.toISOString(),
        startsAt: null,
        isRead: readKeys.has(key),
      },
    });
  }

  entries.sort((left, right) => right.sortMs - left.sortMs || left.item.key.localeCompare(right.item.key));

  const allItems = entries.map((entry) => entry.item);
  const unreadCount = allItems.filter((item) => !item.isRead).length;
  const filtered = filter === "unread" ? allItems.filter((item) => !item.isRead) : allItems;
  const limited = typeof input.limit === "number" ? filtered.slice(0, Math.max(1, input.limit)) : filtered;

  return {
    items: limited,
    unreadCount,
    totalCount: allItems.length,
  };
}

export function formatNotificationRelativeTime(
  item: Pick<NotificationItemDTO, "kind" | "timestamp" | "startsAt">,
  now = new Date(),
): string {
  const target = new Date(item.startsAt ?? item.timestamp);
  if (Number.isNaN(target.getTime())) return "";

  if (item.kind === "CONTEST") {
    const diffMs = target.getTime() - now.getTime();
    if (diffMs > 0) {
      const diffHours = Math.round(diffMs / (60 * 60 * 1000));
      if (diffHours < 1) {
        const diffMinutes = Math.max(1, Math.round(diffMs / (60 * 1000)));
        return `Bắt đầu sau ${diffMinutes} phút`;
      }
      if (diffHours < 24) {
        return `Bắt đầu sau ${diffHours} giờ`;
      }
      const diffDays = Math.ceil(diffHours / 24);
      return `Bắt đầu sau ${diffDays} ngày`;
    }
    return formatContestStartLabel(target);
  }

  const diffMs = now.getTime() - target.getTime();
  if (diffMs < 60 * 1000) return "Vừa đăng";
  const diffMinutes = Math.floor(diffMs / (60 * 1000));
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return target.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export function getAdminAnnouncementDisplayStatus(
  announcement: Pick<AnnouncementNotificationSource, "status" | "publishedAt">,
  now = new Date(),
): { label: string; tone: "published" | "scheduled" | "draft" | "hidden" } {
  if (announcement.status === "DRAFT") return { label: "Bản nháp", tone: "draft" };
  if (announcement.status === "HIDDEN") return { label: "Đã ẩn", tone: "hidden" };
  if (announcement.publishedAt && announcement.publishedAt.getTime() > now.getTime()) {
    return { label: "Chờ đến giờ đăng", tone: "scheduled" };
  }
  return { label: "Đang hiển thị", tone: "published" };
}
