import { beforeEach, describe, expect, it, vi } from "vitest";

const boundaries = vi.hoisted(() => ({
  feature: vi.fn(),
  authorization: vi.fn(),
  origin: vi.fn(),
  authorizeClientUpload: vi.fn(),
  verifyCompletedUpload: vi.fn(),
  verifyAuthorizedUpload: vi.fn(),
  handleUpload: vi.fn(),
}));

vi.mock("@/lib/listening-review/feature", () => ({ requireListeningReviewFeature: boundaries.feature }));
vi.mock("@/lib/auth/content-admin-api", () => ({ requireContentAdminApi: boundaries.authorization }));
vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: boundaries.origin }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/listening-review/evidence-store.vercel", () => ({
  createVercelPrivateEvidenceStore: () => ({}),
}));
vi.mock("@/lib/listening-review/evidence-service", () => ({
  ListeningEvidenceService: class {
    authorizeClientUpload = boundaries.authorizeClientUpload;
    verifyCompletedUpload = boundaries.verifyCompletedUpload;
    verifyAuthorizedUpload = boundaries.verifyAuthorizedUpload;
  },
}));
vi.mock("@vercel/blob/client", () => ({ handleUpload: boundaries.handleUpload }));

import { POST } from "@/app/api/admin/listening-review/evidence/upload/route";

const ISSUED = {
  uploadId: "upload-1",
  pathname: "listening-review/session-1/upload-1.mp4",
  clientPayload: { uploadId: "upload-1" },
  expiresAt: "2026-08-22T01:10:00.000Z",
  acceptedMimeType: "video/mp4" as const,
  maxBytes: 1_000_000,
};

function browserRequest(body: unknown = {
  type: "blob.generate-client-token",
  payload: {
    pathname: ISSUED.pathname,
    clientPayload: JSON.stringify(ISSUED.clientPayload),
    multipart: false,
  },
}) {
  return new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function callbackRequest() {
  return new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
    method: "POST",
    headers: { "content-type": "application/json", "x-vercel-signature": "synthetic-signature" },
    body: JSON.stringify({ type: "blob.upload-completed", payload: { arbitrary: "provider-data" } }),
  });
}

describe("Listening evidence upload route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    boundaries.authorization.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" },
    });
    boundaries.origin.mockResolvedValue({ valid: true });
    boundaries.authorizeClientUpload.mockResolvedValue(ISSUED);
    boundaries.verifyCompletedUpload.mockResolvedValue({ kind: "READY_FOR_VERIFICATION", uploadId: ISSUED.uploadId });
    boundaries.verifyAuthorizedUpload.mockResolvedValue({ kind: "VERIFIED", uploadId: ISSUED.uploadId });
    boundaries.handleUpload.mockResolvedValue({ type: "blob.generate-client-token", clientToken: "issued-token" });
  });

  it("gates browser token generation before body parsing and converts only server constraints", async () => {
    const calls: string[] = [];
    boundaries.feature.mockImplementation(() => { calls.push("feature"); });
    boundaries.authorization.mockImplementation(async () => {
      calls.push("authorization");
      return { authorized: true, user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" } };
    });
    boundaries.origin.mockImplementation(async () => { calls.push("origin"); return { valid: true }; });
    boundaries.authorizeClientUpload.mockImplementation(async () => { calls.push("service"); return ISSUED; });
    boundaries.handleUpload.mockImplementation(async (options) => {
      calls.push("sdk");
      const optionsForToken = await options.onBeforeGenerateToken(
        ISSUED.pathname,
        JSON.stringify({ uploadId: ISSUED.uploadId }),
        false,
      );
      expect(optionsForToken).toEqual({
        allowedContentTypes: ["video/mp4"],
        maximumSizeInBytes: 1_000_000,
        validUntil: new Date(ISSUED.expiresAt).valueOf(),
        addRandomSuffix: false,
        allowOverwrite: false,
        tokenPayload: JSON.stringify({ uploadId: ISSUED.uploadId }),
      });
      return { type: "blob.generate-client-token", clientToken: "issued-token" };
    });

    const response = await POST(browserRequest());

    expect(calls).toEqual(["feature", "authorization", "origin", "service", "sdk"]);
    expect(await response.json()).toEqual({
      kind: "TOKEN",
      issuedUpload: {
        uploadId: ISSUED.uploadId,
        pathname: ISSUED.pathname,
        expiresAt: ISSUED.expiresAt,
        acceptedMimeType: "video/mp4",
        maxBytes: 1_000_000,
      },
      token: "issued-token",
    });
  });

  it("does not read a browser body while the feature or admin gate denies access", async () => {
    boundaries.feature.mockImplementation(() => { throw new Error("disabled"); });
    const disabled = browserRequest();
    const disabledJson = vi.spyOn(disabled, "json");
    const disabledResponse = await POST(disabled);

    expect(disabledResponse.status).toBe(503);
    expect(await disabledResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_UNAVAILABLE" });
    expect(disabledJson).not.toHaveBeenCalled();
    expect(boundaries.authorization).not.toHaveBeenCalled();

    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({ authorized: false, response: new Response(null, { status: 401 }) });
    const denied = browserRequest();
    const deniedJson = vi.spyOn(denied, "json");
    const deniedResponse = await POST(denied);

    expect(deniedResponse.status).toBe(401);
    expect(await deniedResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_DENIED" });
    expect(deniedJson).not.toHaveBeenCalled();
    expect(boundaries.origin).not.toHaveBeenCalled();
  });

  it("rejects wrong origins and malformed or oversized browser JSON without provider access", async () => {
    boundaries.origin.mockResolvedValue({ valid: false });
    const originResponse = await POST(browserRequest());
    expect(originResponse.status).toBe(403);
    expect(await originResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_DENIED" });
    expect(boundaries.authorizeClientUpload).not.toHaveBeenCalled();
    expect(boundaries.handleUpload).not.toHaveBeenCalled();

    boundaries.origin.mockResolvedValue({ valid: true });
    const malformedResponse = await POST(new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    }));
    expect(malformedResponse.status).toBe(400);
    expect(await malformedResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_INVALID" });

    const oversizedResponse = await POST(browserRequest({ padding: "x".repeat(65_537) }));
    expect(oversizedResponse.status).toBe(413);
    expect(await oversizedResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_INVALID" });
    expect(boundaries.handleUpload).not.toHaveBeenCalled();
  });

  it("rejects forged token pathname or client payload, including multipart video token requests", async () => {
    boundaries.handleUpload.mockImplementation(async (options) => {
      await expect(options.onBeforeGenerateToken("forged-pathname", JSON.stringify(ISSUED.clientPayload), false)).rejects.toThrow();
      await expect(options.onBeforeGenerateToken(ISSUED.pathname, JSON.stringify({ uploadId: "foreign" }), false)).rejects.toThrow();
      await expect(options.onBeforeGenerateToken(ISSUED.pathname, JSON.stringify(ISSUED.clientPayload), true)).rejects.toThrow();
      throw new Error("provider-denied");
    });

    const response = await POST(browserRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ kind: "ERROR", code: "UPLOAD_INVALID" });
  });

  it("maps a typed lifecycle expiry without exposing the service error", async () => {
    const lifecycleError = Object.assign(new Error("RAW_LIFECYCLE_SENTINEL"), { code: "EVIDENCE_UPLOAD_EXPIRED" });
    boundaries.authorizeClientUpload.mockRejectedValue(lifecycleError);

    const response = await POST(browserRequest());

    expect(response.status).toBe(400);
    const responseText = await response.text();
    expect(JSON.parse(responseText)).toEqual({ kind: "ERROR", code: "UPLOAD_EXPIRED" });
    expect(responseText).not.toContain("RAW_LIFECYCLE_SENTINEL");
  });

  it("treats the callback as signature-verified no-session handoff only", async () => {
    boundaries.handleUpload.mockImplementation(async (options) => {
      expect(options.onBeforeGenerateToken).toBeTypeOf("function");
      await options.onUploadCompleted({
        tokenPayload: JSON.stringify({ uploadId: ISSUED.uploadId }),
        blob: { pathname: ISSUED.pathname, contentType: "video/mp4", size: 123, url: "RAW_PROVIDER_URL" },
      });
      return { type: "blob.upload-completed", response: "ok" };
    });

    const response = await POST(callbackRequest());

    expect(boundaries.authorization).not.toHaveBeenCalled();
    expect(boundaries.origin).not.toHaveBeenCalled();
    expect(boundaries.verifyCompletedUpload).toHaveBeenCalledWith({
      uploadId: ISSUED.uploadId,
      pathname: ISSUED.pathname,
      declaredMimeType: "video/mp4",
      declaredByteLength: 123,
    });
    expect(await response.json()).toEqual({ kind: "CALLBACK_ACCEPTED", uploadId: ISSUED.uploadId });
  });

  it("does not disclose provider errors or accept unsigned, expired, missing, or duplicate callback intents", async () => {
    const rawProviderSentinel = "RAW_PROVIDER_SENTINEL";
    boundaries.handleUpload.mockRejectedValue(new Error(rawProviderSentinel));
    const signatureFailure = await POST(callbackRequest());
    expect(signatureFailure.status).toBe(400);
    expect(await signatureFailure.text()).not.toContain(rawProviderSentinel);
    expect(boundaries.verifyCompletedUpload).not.toHaveBeenCalled();

    boundaries.handleUpload.mockImplementation(async (options) => {
      await options.onUploadCompleted({
        tokenPayload: JSON.stringify({ uploadId: ISSUED.uploadId }),
        blob: { pathname: ISSUED.pathname, contentType: "video/mp4", size: 123 },
      });
      return { type: "blob.upload-completed", response: "ok" };
    });
    boundaries.verifyCompletedUpload.mockResolvedValueOnce({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_EXPIRED" });
    const expired = await POST(callbackRequest());
    expect(expired.status).toBe(400);
    expect(await expired.json()).toEqual({ kind: "ERROR", code: "UPLOAD_EXPIRED" });

    boundaries.verifyCompletedUpload.mockResolvedValueOnce({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_INVALID" });
    const duplicate = await POST(callbackRequest());
    expect(duplicate.status).toBe(400);
    expect(await duplicate.json()).toEqual({ kind: "ERROR", code: "UPLOAD_INVALID" });
  });

  it("uses a separate authenticated same-origin operation to verify an assigned reviewer's ready upload", async () => {
    const request = new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "session-1", uploadId: ISSUED.uploadId }),
    });

    const response = await (await import("@/app/api/admin/listening-review/evidence/upload/route")).PATCH(request);

    expect(boundaries.authorization).toHaveBeenCalledTimes(1);
    expect(boundaries.origin).toHaveBeenCalledTimes(1);
    expect(boundaries.verifyAuthorizedUpload).toHaveBeenCalledWith({
      actorUserId: "admin-1",
      sessionId: "session-1",
      uploadId: ISSUED.uploadId,
    });
    expect(await response.json()).toEqual({ kind: "VERIFICATION", uploadId: ISSUED.uploadId, status: "VERIFIED" });
  });
});
