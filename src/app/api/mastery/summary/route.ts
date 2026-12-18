import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserMasterySummary } from "@/lib/mastery/service";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Hãy đăng nhập để xem tiến độ luyện tập." }, { status: 401, headers });
    const summary = await getUserMasterySummary(user.id);
    if (summary) return NextResponse.json(summary, { headers });
  } catch {
    // Session lookup can also fail during a database outage.
  }
  return NextResponse.json({ error: "Chưa thể tải tiến độ luyện tập. Hãy thử lại sau." }, { status: 503, headers });
}
