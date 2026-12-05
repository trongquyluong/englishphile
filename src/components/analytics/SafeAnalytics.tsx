"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import { filterAnalyticsEvent, isAnalyticsExcludedPath } from "@/lib/analytics/filter";

export function SafeAnalytics() {
  const pathname = usePathname();

  if (isAnalyticsExcludedPath(pathname)) {
    return null;
  }

  return <Analytics beforeSend={filterAnalyticsEvent} />;
}
