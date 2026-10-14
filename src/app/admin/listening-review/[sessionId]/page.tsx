import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ListeningReviewDesk } from "@/components/admin/listening-review/ListeningReviewDesk";
import type { IssuedUploadIntent, UploadIntentRequest } from "@/components/admin/listening-review/EvidencePanel";
import { requireAdmin } from "@/lib/auth/session";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { createListeningDetailDiagnostics } from "@/lib/listening-review/detail-diagnostics";
import { parseUploadIntentPayload } from "@/lib/listening-review/input";
import { getListeningReviewSessionView } from "@/lib/listening-review/view";
import { prisma } from "@/lib/prisma";

type PageProps = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ message?: string; error?: string }>;
};

function requireAvailableReviewDesk(): void {
  try {
    requireListeningReviewFeature();
  } catch {
    notFound();
  }
}

function boundedFlash(value: string | undefined): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= 240 ? value : null;
}

export async function createListeningEvidenceUploadIntentAction(input: UploadIntentRequest): Promise<IssuedUploadIntent> {
  "use server";

  requireListeningReviewFeature();
  const user = await requireAdmin();
  const parsed = parseUploadIntentPayload(input);
  try {
    const [{ ListeningEvidenceService }, { createVercelPrivateEvidenceStore }] = await Promise.all([
      import("@/lib/listening-review/evidence-service"),
      import("@/lib/listening-review/evidence-store.vercel"),
    ]);
    const result = await new ListeningEvidenceService({
      prisma,
      store: createVercelPrivateEvidenceStore(),
    }).createUploadIntent({ actorUserId: user.id, ...parsed });
    return {
      uploadId: result.uploadId,
      pathname: result.pathname,
      expiresAt: result.expiresAt,
      acceptedMimeType: result.acceptedMimeType,
      maxBytes: result.maxBytes,
    };
  } catch {
    throw new Error("Không thể cấp quyền tải bằng chứng.");
  }
}

export default async function ListeningReviewSessionPage({ params, searchParams }: PageProps) {
  const diagnostics = createListeningDetailDiagnostics();
  try {
    requireAvailableReviewDesk();
  } catch (error) {
    diagnostics.failure("DETAIL_ADMIN_AUTHORIZATION", "FEATURE_UNAVAILABLE");
    throw error;
  }
  const user = await diagnostics.run("DETAIL_ADMIN_AUTHORIZATION", "ADMIN_AUTHORIZATION_FAILED", () => requireAdmin());
  const { sessionId, query } = await diagnostics.run("DETAIL_ROUTE_PARAMETER", "ROUTE_PARAMETER_FAILED", async () => ({
    sessionId: (await params).sessionId,
    query: await searchParams,
  }));
  const view = await getListeningReviewSessionView({ actorUserId: user.id, sessionId }, { diagnostics });

  const deskProps = await diagnostics.run("DETAIL_RSC_SERIALIZATION", "RSC_PROPS_FAILED", async () => ({
    flashMessage: boundedFlash(query.message),
    flashError: boundedFlash(query.error),
    initialDraftKeys: { review: randomUUID(), upload: randomUUID() },
  }));
  const page = (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-accent">Quản trị · Listening</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">Phiên duyệt bằng chứng</h1>
          <p className="mt-2 break-all font-mono text-xs text-ink-soft">{sessionId}</p>
        </div>
        <Link href="/admin/listening-review" className="inline-flex min-h-10 items-center rounded-lg bg-panel-muted px-3 text-sm font-semibold">Về danh sách phiên</Link>
      </div>
      <ListeningReviewDesk
        view={view}
        flashMessage={deskProps.flashMessage}
        flashError={deskProps.flashError}
        initialDraftKeys={deskProps.initialDraftKeys}
        requestUploadIntent={createListeningEvidenceUploadIntentAction}
      />
    </div>
  );
  // This is the final synchronous page boundary, before Next owns RSC rendering.
  diagnostics.success("DETAIL_RSC_RENDER");
  return page;
}
