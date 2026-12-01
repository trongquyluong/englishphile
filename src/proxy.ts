import { NextResponse } from "next/server";

/**
 * Static media is a separate delivery boundary. This does not by itself
 * disable Listening questions, submissions, diagnostics, or contests.
 */
export function proxy() {
  const previewReviewEnabled =
    process.env.LISTENING_REVIEW_WORKFLOW_ENABLED === "1" &&
    process.env.VERCEL_ENV !== "production" &&
    (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development");

  if (process.env.LISTENING_LEARNER_ENABLED === "1" || previewReviewEnabled) {
    return NextResponse.next();
  }

  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}

export const config = {
  matcher: ["/media/listening/:path*"],
};
