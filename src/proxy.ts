import { NextResponse, type NextRequest } from "next/server";
import { getUserFromSessionCookie, isContentAdminUser, SESSION_COOKIE } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

/**
 * Static media is a separate delivery boundary. This does not by itself
 * disable Listening questions, submissions, diagnostics, or contests.
 */
export async function proxy(request: NextRequest) {
  const previewReviewEnabled =
    process.env.LISTENING_REVIEW_WORKFLOW_ENABLED === "1" &&
    process.env.VERCEL_ENV !== "production" &&
    (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development");

  if (isListeningLearnerEnabled()) {
    return NextResponse.next();
  }

  if (previewReviewEnabled) {
    try {
      const user = await getUserFromSessionCookie(request.cookies.get(SESSION_COOKIE)?.value);
      if (user && isContentAdminUser(user)) {
        const assignments = await prisma.listeningReviewAssignment.findMany({
          where: {
            reviewerUserId: user.id,
            role: { in: ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"] },
            session: { state: { in: ["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF", "FINALIZED"] } },
          },
          select: { session: { select: { snapshotJson: true } } },
        });
        const authorized = assignments.some(({ session }) => {
          const snapshot = session.snapshotJson;
          if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return false;
          const questions = snapshot.questions;
          return Array.isArray(questions) && questions.some((question) =>
            question && typeof question === "object" && !Array.isArray(question) &&
            question.assetRef === request.nextUrl.pathname,
          );
        });
        if (authorized) {
          const response = NextResponse.next();
          response.headers.set("Cache-Control", "private, no-store");
          return response;
        }
      }
    } catch {
      // A failed authentication or lookup must never expose the asset.
    }
  }

  return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
}

export const config = {
  matcher: ["/media/listening/:path*"],
};
