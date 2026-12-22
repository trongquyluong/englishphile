import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildNotificationFeed,
  parseAdminAnnouncementInput,
  validateInternalNotificationHref,
} from "@/lib/notifications/core";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  requireContentAdminApi: vi.fn(),
  validateRequestOrigin: vi.fn(),
  contestFindMany: vi.fn(),
  announcementFindMany: vi.fn(),
  announcementCreate: vi.fn(),
  announcementFindUnique: vi.fn(),
  announcementUpdate: vi.fn(),
  readFindMany: vi.fn(),
  query: vi.fn(),
  execute: vi.fn(),
  readCreateMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/auth/content-admin-api", () => ({ requireContentAdminApi: mocks.requireContentAdminApi }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.validateRequestOrigin,
  getOriginErrorMessage: () => "Origin denied.",
}));
vi.mock("@/lib/prisma", () => {
  const db = {
    $queryRaw: mocks.query,
    $executeRaw: mocks.execute,
    contest: { findMany: mocks.contestFindMany },
    adminAnnouncement: {
      findMany: mocks.announcementFindMany,
      create: mocks.announcementCreate,
      findUnique: mocks.announcementFindUnique,
      update: mocks.announcementUpdate,
    },
    userNotificationRead: {
      findMany: mocks.readFindMany,
      createMany: mocks.readCreateMany,
    },
  };
  return { prisma: { ...db, $transaction: (work: (tx: typeof db) => unknown) => work(db) } };
});

import { GET as getNotifications } from "@/app/api/notifications/route";
import { POST as markRead } from "@/app/api/notifications/read/route";
import { POST as createAnnouncement } from "@/app/api/admin/notifications/route";
import { PATCH as updateAnnouncement } from "@/app/api/admin/notifications/[id]/route";

describe("notification core rules", () => {
  const now = new Date("2026-12-05T10:00:00.000Z");

  it("validates internal-only hrefs strictly", () => {
    expect(validateInternalNotificationHref("/vocabulary")).toEqual({ ok: true, value: "/vocabulary" });
    expect(validateInternalNotificationHref("/contests/spring-2026?tab=open")).toEqual({
      ok: true,
      value: "/contests/spring-2026?tab=open",
    });
    expect(validateInternalNotificationHref("")).toEqual({ ok: true, value: null });
    expect(validateInternalNotificationHref("https://evil.example/phish").ok).toBe(false);
    expect(validateInternalNotificationHref("//evil.example/phish").ok).toBe(false);
    expect(validateInternalNotificationHref("javascript:alert(1)").ok).toBe(false);
    expect(validateInternalNotificationHref("/\\evil.example").ok).toBe(false);
  });

  it("includes only public scheduled contests within 7 days (once per contest) and visible published announcements", () => {
    const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const inTenDays = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const createdEarlier = new Date(now.getTime() - 3 * 60 * 60 * 1000);

    const feed = buildNotificationFeed({
      now,
      contests: [
        {
          id: "c-public",
          slug: "spring-cup",
          title: "Spring Cup 2026",
          description: "Đề thi thử Chuyên Anh",
          status: "SCHEDULED",
          visibility: "PUBLIC",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 90,
          createdAt: createdEarlier,
        },
        // Duplicate contest row should produce at most one item
        {
          id: "c-public",
          slug: "spring-cup",
          title: "Spring Cup 2026",
          description: "Duplicate",
          status: "SCHEDULED",
          visibility: "PUBLIC",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 90,
          createdAt: createdEarlier,
        },
        {
          id: "c-private",
          slug: "private-cup",
          title: "Private Contest",
          description: null,
          status: "SCHEDULED",
          visibility: "PRIVATE",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 60,
          createdAt: createdEarlier,
        },
        {
          id: "c-unlisted",
          slug: "unlisted-cup",
          title: "Unlisted Contest",
          description: null,
          status: "SCHEDULED",
          visibility: "UNLISTED",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 60,
          createdAt: createdEarlier,
        },
        {
          id: "c-draft",
          slug: "draft-cup",
          title: "Draft Contest",
          description: null,
          status: "DRAFT",
          visibility: "PUBLIC",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 60,
          createdAt: createdEarlier,
        },
        {
          id: "c-archived",
          slug: "archived-cup",
          title: "Cancelled Contest",
          description: null,
          status: "ARCHIVED",
          visibility: "PUBLIC",
          startsAt: inTwoDays,
          endsAt: null,
          durationMinutes: 60,
          createdAt: createdEarlier,
        },
        {
          id: "c-far",
          slug: "far-cup",
          title: "Too Far Contest",
          description: null,
          status: "SCHEDULED",
          visibility: "PUBLIC",
          startsAt: inTenDays,
          endsAt: null,
          durationMinutes: 60,
          createdAt: createdEarlier,
        },
      ],
      announcements: [
        {
          id: "a-live",
          title: "Ra mắt kho từ vựng mới",
          body: "10.300 mục B1–C2 và chế độ tự chọn từ.",
          href: "/vocabulary",
          status: "PUBLISHED",
          publishedAt: yesterday,
          createdAt: yesterday,
        },
        {
          id: "a-future",
          title: "Thông báo hẹn giờ",
          body: "Chưa đến giờ đăng.",
          href: "/gym",
          status: "PUBLISHED",
          publishedAt: inTwoDays,
          createdAt: yesterday,
        },
        {
          id: "a-draft",
          title: "Bản nháp nội bộ",
          body: "Không được hiện.",
          href: "/gym",
          status: "DRAFT",
          publishedAt: null,
          createdAt: yesterday,
        },
        {
          id: "a-hidden",
          title: "Thông báo đã ẩn",
          body: "Đã gỡ khỏi hộp công khai.",
          href: "/gym",
          status: "HIDDEN",
          publishedAt: yesterday,
          createdAt: yesterday,
        },
      ],
    });

    expect(feed.items.map((item) => item.key)).toEqual(["contest:c-public", "announcement:a-live"]);
    expect(feed.unreadCount).toBe(2);
    expect(feed.items[0].href).toBe("/contests/spring-cup");
    expect(feed.items[1].href).toBe("/vocabulary");
  });

  it("validates admin announcement input bounds", () => {
    const invalidHref = parseAdminAnnouncementInput({
      title: "Update",
      body: "Body",
      href: "https://external.example",
      status: "PUBLISHED",
    });
    expect(invalidHref.ok).toBe(false);

    const valid = parseAdminAnnouncementInput(
      {
        title: "  Cập nhật mới  ",
        body: "  Mô tả ngắn gọn.  ",
        href: "/vocabulary",
        status: "PUBLISHED",
      },
      now,
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.title).toBe("Cập nhật mới");
      expect(valid.value.href).toBe("/vocabulary");
      expect(valid.value.publishedAt?.toISOString()).toBe(now.toISOString());
    }
  });
});

describe("notification API authorization and per-account read isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.contestFindMany.mockResolvedValue([]);
    mocks.announcementFindMany.mockResolvedValue([
      {
        id: "ann-1",
        title: "Cập nhật tuần này",
        body: "Đã mở bộ đề mới.",
        href: "/problems",
        status: "PUBLISHED",
        publishedAt: new Date("2026-12-04T08:00:00.000Z"),
        createdAt: new Date("2026-12-04T08:00:00.000Z"),
      },
    ]);
    mocks.readFindMany.mockResolvedValue([]);
    mocks.query.mockResolvedValue([{ count: 1, expiresAt: new Date() }]);
    mocks.readCreateMany.mockResolvedValue({ count: 1 });
  });

  it("blocks non-admin users from creating or editing announcements", async () => {
    mocks.requireContentAdminApi.mockResolvedValueOnce({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    });

    const res = await createAnnouncement(
      new NextRequest("http://localhost:3000/api/admin/notifications", {
        method: "POST",
        body: JSON.stringify({ title: "Hi", body: "World", status: "PUBLISHED" }),
      }),
    );
    expect(res.status).toBe(403);
    expect(mocks.announcementCreate).not.toHaveBeenCalled();

    mocks.requireContentAdminApi.mockResolvedValueOnce({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    });
    const patchRes = await updateAnnouncement(
      new NextRequest("http://localhost:3000/api/admin/notifications/ann-1", {
        method: "PATCH",
        body: JSON.stringify({ title: "Hi", body: "World", status: "HIDDEN" }),
      }),
      { params: Promise.resolve({ id: "ann-1" }) },
    );
    expect(patchRes.status).toBe(401);
    expect(mocks.announcementUpdate).not.toHaveBeenCalled();
  });

  it("isolates read state between two separate accounts", async () => {
    const readStore = new Map<string, Set<string>>();
    mocks.readCreateMany.mockImplementation(async ({ data }: { data: { userId: string; notificationKey: string }[] }) => {
      for (const { userId, notificationKey } of data) {
        const set = readStore.get(userId) ?? new Set<string>();
        set.add(notificationKey);
        readStore.set(userId, set);
      }
      return { count: data.length };
    });
    mocks.readFindMany.mockImplementation(async ({ where }: { where: { userId: string } }) => {
      const set = readStore.get(where.userId) ?? new Set<string>();
      return [...set].map((notificationKey) => ({ notificationKey }));
    });

    // Account A marks ann-1 as read
    mocks.getCurrentUser.mockResolvedValue({ id: "user-a", role: "STUDENT" });
    const markRes = await markRead(
      new NextRequest("http://localhost:3000/api/notifications/read", {
        method: "POST",
        body: JSON.stringify({ mode: "single", notificationKey: "announcement:ann-1" }),
      }),
    );
    expect(markRes.status).toBe(200);

    // Account A sees 0 unread
    const feedA = await (
      await getNotifications(new NextRequest("http://localhost:3000/api/notifications"))
    ).json();
    expect(feedA.unreadCount).toBe(0);
    expect(feedA.items[0].isRead).toBe(true);

    // Account B still sees 1 unread
    mocks.getCurrentUser.mockResolvedValue({ id: "user-b", role: "STUDENT" });
    const feedB = await (
      await getNotifications(new NextRequest("http://localhost:3000/api/notifications"))
    ).json();
    expect(feedB.unreadCount).toBe(1);
    expect(feedB.items[0].isRead).toBe(false);
  });

  it("rejects guest read-sync POST with 401", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);
    const res = await markRead(
      new NextRequest("http://localhost:3000/api/notifications/read", {
        method: "POST",
        body: JSON.stringify({ mode: "all" }),
      }),
    );
    expect(res.status).toBe(401);
  });
});
