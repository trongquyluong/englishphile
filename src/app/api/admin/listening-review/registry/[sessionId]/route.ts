import { NextResponse } from "next/server";

import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { ListeningReviewService } from "@/lib/listening-review/service";
import { prisma } from "@/lib/prisma";

function privateError(status: 401 | 403 | 404 | 503) {
  return NextResponse.json({ error: status === 503 ? "Danh mục duyệt tạm thời không khả dụng." : "Không có quyền truy cập." }, { status });
}

function hiddenReviewRouteResponse() {
  return NextResponse.json({ error: "Không tìm thấy tài nguyên." }, { status: 404 });
}

function validOpaqueId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && value.trim() === value;
}

function createReviewService() {
  // The service performs authorization, stale snapshot checks, and finalization checks in one transaction.
  return new ListeningReviewService({ prisma });
}

export async function GET(_request: Request, context: { params: Promise<{ sessionId: string }> }) {
  try {
    requireListeningReviewFeature();
  } catch {
    return hiddenReviewRouteResponse();
  }
  const authorization = await requireContentAdminApi();
  if (!authorization.authorized) return privateError(authorization.response.status as 401 | 403);

  const { sessionId } = await context.params;
  if (!validOpaqueId(sessionId)) return privateError(404);
  try {
    const exported = await createReviewService().exportRegistry({ actorUserId: authorization.user.id, sessionId });
    const bytes = new Uint8Array(exported.bytes);
    return new Response(bytes.buffer, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'",
      },
    });
  } catch {
    return privateError(404);
  }
}
