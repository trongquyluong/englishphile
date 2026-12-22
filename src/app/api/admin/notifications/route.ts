import { readBoundedJson, RequestBodyLimitExceeded } from "@/lib/security/request-body";
import { NextRequest, NextResponse } from "next/server";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { parseAdminAnnouncementInput } from "@/lib/notifications/core";
import { createAdminAnnouncement, listAdminAnnouncements } from "@/lib/notifications/service";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

export async function GET() {
  const auth = await requireContentAdminApi();
  if (!auth.authorized) return auth.response;

  try {
    const announcements = await listAdminAnnouncements();
    return NextResponse.json(
      { announcements },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "Không thể tải danh sách thông báo quản trị." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const origin = await validateRequestOrigin();
  if (!origin.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const auth = await requireContentAdminApi();
  if (!auth.authorized) return auth.response;

  let body: unknown;
  try {
    body = await readBoundedJson(request, 8 * 1024);
  } catch (error) {
    if (error instanceof RequestBodyLimitExceeded) {
      return NextResponse.json({ error: "Dữ liệu thông báo vượt giới hạn dung lượng." }, { status: 413 });
    }
    return NextResponse.json({ error: "Dữ liệu thông báo không hợp lệ." }, { status: 400 });
  }

  const parsed = parseAdminAnnouncementInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.message }, { status: 400 });
  }

  try {
    const announcement = await createAdminAnnouncement(parsed.value, auth.user.id);
    return NextResponse.json({ announcement }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Không thể lưu thông báo lúc này." }, { status: 500 });
  }
}
