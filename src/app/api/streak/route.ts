import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { DEFAULT_ACTIVITY_DAYS, MAX_ACTIVITY_DAYS, MIN_ACTIVITY_DAYS } from "@/lib/streak/logic";
import { getUserStreakSummary } from "@/lib/streak/service";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Hãy đăng nhập để xem chuỗi học." }, { status: 401, headers });

    const rawDays = new URL(request.url).searchParams.get("days");
    const days = rawDays === null ? DEFAULT_ACTIVITY_DAYS : Number(rawDays);
    if ((rawDays !== null && !/^\d{2,3}$/.test(rawDays)) || days < MIN_ACTIVITY_DAYS || days > MAX_ACTIVITY_DAYS) {
      return NextResponse.json({ error: "Khoảng thời gian phải từ 30 đến 365 ngày." }, { status: 400, headers });
    }
    const summary = await getUserStreakSummary(user.id, days);
    if (summary) return NextResponse.json(summary, { headers });
  } catch {
    // The session lookup can also fail during a database outage.
  }
  return NextResponse.json({ error: "Chưa thể tải chuỗi học. Hãy thử lại sau." }, { status: 503, headers });
}
