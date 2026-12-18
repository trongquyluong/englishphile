import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getDailyChallengeSummary } from "@/lib/daily-challenge/service";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const user = await getCurrentUser();
    return NextResponse.json(await getDailyChallengeSummary(user?.id), { headers });
  } catch {
    return NextResponse.json({ error: "Chưa thể tải thử thách hôm nay. Hãy thử lại." }, { status: 503, headers });
  }
}
