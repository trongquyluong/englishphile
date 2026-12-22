import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
import { isWeeklyGoalDays } from "@/lib/streak/logic";
import { updateWeeklyGoalDays } from "@/lib/streak/service";

const headers = { "Cache-Control": "private, no-store" };
const schema = z.strictObject({ weeklyGoalDays: z.number().refine(isWeeklyGoalDays) });

export async function PATCH(request: Request) {
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
  if (!(await validateRequestOrigin()).valid) return fail(getOriginErrorMessage(), 403);

  try {
    const user = await getCurrentUser();
    if (!user) return fail("Hãy đăng nhập để đổi mục tiêu tuần.", 401);
    let body: z.infer<typeof schema>;
    try {
      body = schema.parse(JSON.parse(await readBoundedPracticeRequestBody(request)));
    } catch {
      return fail("Hãy chọn từ 3 đến 7 ngày học mỗi tuần.", 400);
    }
    const weeklyGoal = await updateWeeklyGoalDays(user.id, body.weeklyGoalDays);
    return NextResponse.json({ weeklyGoal }, { headers });
  } catch {
    return fail("Chưa thể lưu mục tiêu tuần. Hãy thử lại.", 503);
  }
}
