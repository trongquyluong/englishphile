import { NextResponse } from "next/server";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { publishDiagnosticRolloutAnnouncement } from "@/lib/notifications/service";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

export async function POST() {
  const origin = await validateRequestOrigin();
  if (!origin.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }
  const auth = await requireContentAdminApi();
  if (!auth.authorized) return auth.response;

  const announcement = await publishDiagnosticRolloutAnnouncement(auth.user.id);
  if (!announcement) {
    return NextResponse.json({ error: "Đợt thử nghiệm đánh giá năng lực chưa mở." }, { status: 409 });
  }
  return NextResponse.json({ announcement });
}
