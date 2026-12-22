import type { Metadata } from "next";
import { NotificationsCenter } from "@/components/notifications/NotificationsCenter";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicNotificationFeed } from "@/lib/notifications/service";

export const metadata: Metadata = {
  title: "Thông báo",
  description: "Xem các thông báo cập nhật và lịch contest sắp diễn ra trên Englishphile.",
};

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  const initialFeed = await getPublicNotificationFeed({
    userId: user?.id ?? null,
    limit: 50,
  });

  return <NotificationsCenter initialFeed={initialFeed} />;
}
