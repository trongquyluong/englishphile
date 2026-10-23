import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob/client", () => ({ upload: vi.fn() }));

import { requestEvidenceUploadIntent } from "@/components/admin/listening-review/EvidencePanel";

const REQUEST = {
  sessionId: "session-test",
  targetKind: "QUESTION" as const,
  targetKey: "question-test",
  evidenceKind: "SCREENSHOT" as const,
  declaredMimeType: "image/png" as const,
  idempotencyKey: "intent-test-key",
};

function intentResponse(issuedUpload: Record<string, unknown>) {
  return new Response(JSON.stringify({ kind: "INTENT", issuedUpload }), { status: 200 });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestEvidenceUploadIntent", () => {
  it("accepts a bounded intent whose MIME matches the requested evidence", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(intentResponse({
      uploadId: "upload-test",
      pathname: "listening-review/session-test/upload-test.png",
      expiresAt: "2026-08-24T00:00:00.000Z",
      acceptedMimeType: "image/png",
      maxBytes: 1024,
    })));

    await expect(requestEvidenceUploadIntent(REQUEST)).resolves.toEqual({
      uploadId: "upload-test",
      pathname: "listening-review/session-test/upload-test.png",
      expiresAt: "2026-08-24T00:00:00.000Z",
      acceptedMimeType: "image/png",
      maxBytes: 1024,
    });
  });

  it("rejects a successful response whose accepted MIME does not match the requested evidence", async () => {
    const fetchMock = vi.fn().mockResolvedValue(intentResponse({
      uploadId: "upload-test",
      pathname: "listening-review/session-test/upload-test.png",
      expiresAt: "2026-08-24T00:00:00.000Z",
      acceptedMimeType: "video/mp4",
      maxBytes: 1024,
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestEvidenceUploadIntent(REQUEST)).rejects.toThrow("Không thể cấp quyền tải tệp.");
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/listening-review/evidence/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "review.issue-upload-intent", payload: REQUEST }),
    });
  });

  it("rejects a successful response with an invalid expiration", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(intentResponse({
      uploadId: "upload-test",
      pathname: "listening-review/session-test/upload-test.png",
      expiresAt: "not-a-timestamp",
      acceptedMimeType: "image/png",
      maxBytes: 1024,
    })));

    await expect(requestEvidenceUploadIntent(REQUEST)).rejects.toThrow("Không thể cấp quyền tải tệp.");
  });

  it("maps an unreadable successful body to the generic upload-intent failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{", { status: 200 })));

    await expect(requestEvidenceUploadIntent(REQUEST)).rejects.toThrow("Không thể cấp quyền tải tệp.");
  });
});
