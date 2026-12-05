import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicNotificationFeed } from "@/lib/notifications/service";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(request.url);
    const rawFilter = searchParams.get("filter");
    const filter = rawFilter === "unread" ? "unread" : "all";
    const rawLimit = Number(searchParams.get("limit"));
    const limit =
      Number.isInteger(rawLimit) && rawLimit >= 1
        ? Math.min(rawLimit, 50)
        : 20;

    const feed = await getPublicNotificationFeed({
      userId: user?.id ?? null,
      filter,
      limit,
    });

    return NextResponse.json(feed, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Không thể tải danh sách thông báo lúc này." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
