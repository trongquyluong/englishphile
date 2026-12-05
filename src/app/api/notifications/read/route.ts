import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isValidNotificationKey } from "@/lib/notifications/core";
import {
  getPublicNotificationFeed,
  markAllNotificationsReadForUser,
  markNotificationReadForUser,
} from "@/lib/notifications/service";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

export async function POST(request: NextRequest) {
  const origin = await validateRequestOrigin();
  if (!origin.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để đồng bộ trạng thái đã đọc." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  try {
    if (record.mode === "all") {
      await markAllNotificationsReadForUser(user.id);
      const feed = await getPublicNotificationFeed({ userId: user.id, limit: 1 });
      return NextResponse.json({ ok: true, unreadCount: feed.unreadCount });
    }

    if (record.mode === "single" && isValidNotificationKey(record.notificationKey)) {
      await markNotificationReadForUser(user.id, record.notificationKey);
      const feed = await getPublicNotificationFeed({ userId: user.id, limit: 1 });
      return NextResponse.json({ ok: true, unreadCount: feed.unreadCount });
    }

    return NextResponse.json({ error: "Tham số đánh dấu đã đọc không hợp lệ." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật trạng thái thông báo." }, { status: 500 });
  }
}
