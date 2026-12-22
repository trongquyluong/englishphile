import { readBoundedJson, RequestBodyLimitExceeded } from "@/lib/security/request-body";
import { NextRequest, NextResponse } from "next/server";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { parseAdminAnnouncementInput } from "@/lib/notifications/core";
import { updateAdminAnnouncement } from "@/lib/notifications/service";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const origin = await validateRequestOrigin();
  if (!origin.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const auth = await requireContentAdminApi();
  if (!auth.authorized) return auth.response;

  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Mã thông báo không hợp lệ." }, { status: 400 });
  }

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
    const announcement = await updateAdminAnnouncement(id, parsed.value, auth.user.id);
    if (!announcement) {
      return NextResponse.json({ error: "Không tìm thấy thông báo." }, { status: 404 });
    }
    return NextResponse.json({ announcement });
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật thông báo lúc này." }, { status: 500 });
  }
}
