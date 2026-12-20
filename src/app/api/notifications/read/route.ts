import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isValidNotificationKey } from "@/lib/notifications/core";
import {
  getPublicNotificationFeed,
  markAllNotificationsReadForUser,
  markNotificationReadForUser,
} from "@/lib/notifications/service";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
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
    body = JSON.parse(await readBoundedPracticeRequestBody(request, 1024));
  } catch {
    return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
  }

  const record = body as Record<string, unknown>;
  const key = record.mode === "single" && isValidNotificationKey(record.notificationKey)
    ? record.notificationKey : null;
  if (!key && record.mode !== "all") {
    return NextResponse.json({ error: "Tham số đánh dấu đã đọc không hợp lệ." }, { status: 400 });
  }

  try {
    const limit = await checkConfiguredRateLimit(RATE_LIMITS.NOTIFICATION_READ(user.id));
    if (limit.status !== "allowed") {
      return NextResponse.json(
        { error: "Chưa thể cập nhật trạng thái thông báo. Vui lòng thử lại sau." },
        { status: limit.status === "rate-limited" ? 429 : 503 },
      );
    }
    const result = key
      ? await markNotificationReadForUser(user.id, key)
      : await markAllNotificationsReadForUser(user.id);
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 404 });
    const feed = await getPublicNotificationFeed({ userId: user.id, limit: 1 });
    return NextResponse.json({ ok: true, unreadCount: feed.unreadCount });
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật trạng thái thông báo." }, { status: 500 });
  }
}
