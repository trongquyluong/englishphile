import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getLearnerSubmissionResult } from "@/lib/learner-submission-review";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  const result = await getLearnerSubmissionResult({
    submissionId: id,
    ...(request.headers.get("X-Englishphile-Review") === "gym" ? { practiceReview: true } : {}),
    userId: user.id,
  });

  if (!result) {
    return NextResponse.json(
      { error: "Không tìm thấy kết quả bài làm." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
