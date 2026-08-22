import { NextResponse } from "next/server";

import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { ListeningEvidenceService } from "@/lib/listening-review/evidence-service";
import { createVercelPrivateEvidenceStore } from "@/lib/listening-review/evidence-store.vercel";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { prisma } from "@/lib/prisma";

const MIME_FILENAMES: Record<string, { filename: string; inline: boolean }> = {
  "image/png": { filename: "listening-review-evidence.png", inline: true },
  "image/jpeg": { filename: "listening-review-evidence.jpg", inline: true },
  "image/webp": { filename: "listening-review-evidence.webp", inline: true },
  "text/plain": { filename: "listening-review-evidence.txt", inline: false },
  "application/json": { filename: "listening-review-evidence.json", inline: false },
  "video/mp4": { filename: "listening-review-evidence.mp4", inline: false },
  "video/webm": { filename: "listening-review-evidence.webm", inline: false },
};

function privateError(status: 401 | 403 | 404 | 503) {
  return NextResponse.json({ error: status === 503 ? "Bằng chứng tạm thời không khả dụng." : "Không có quyền truy cập." }, { status });
}

function hiddenReviewRouteResponse() {
  return NextResponse.json({ error: "Không tìm thấy tài nguyên." }, { status: 404 });
}

function validOpaqueId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && value.trim() === value;
}

function createEvidenceService() {
  // The lifecycle service owns every private lookup and Blob read.
  return new ListeningEvidenceService({ prisma, store: createVercelPrivateEvidenceStore() });
}

export async function GET(_request: Request, context: { params: Promise<{ evidenceId: string }> }) {
  try {
    requireListeningReviewFeature();
  } catch {
    return hiddenReviewRouteResponse();
  }
  const authorization = await requireContentAdminApi();
  if (!authorization.authorized) return privateError(authorization.response.status as 401 | 403);

  const { evidenceId } = await context.params;
  if (!validOpaqueId(evidenceId)) return privateError(404);
  try {
    const evidence = await createEvidenceService().openAuthorizedEvidence({ actorUserId: authorization.user.id, evidenceId });
    if (!evidence) return privateError(404);
    const delivery = MIME_FILENAMES[evidence.mimeType];
    if (!delivery) return privateError(503);
    return new Response(evidence.stream, {
      headers: {
        "content-type": evidence.mimeType,
        "content-length": String(evidence.byteLength),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'",
        "content-disposition": `${delivery.inline ? "inline" : "attachment"}; filename=\"${delivery.filename}\"`,
      },
    });
  } catch {
    return privateError(503);
  }
}
