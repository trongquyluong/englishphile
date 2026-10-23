import { beforeEach, describe, expect, it, vi } from "vitest";

const boundaries = vi.hoisted(() => ({
  feature: vi.fn(),
  authorization: vi.fn(),
  origin: vi.fn(),
  authorizeClientUpload: vi.fn(),
  verifyCompletedUpload: vi.fn(),
  verifyAuthorizedUpload: vi.fn(),
  createUploadIntent: vi.fn(),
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
    createUploadIntent = boundaries.createUploadIntent;
  },
}));
vi.mock("@vercel/blob/client", () => ({ handleUpload: boundaries.handleUpload }));

import { PATCH, POST } from "@/app/api/admin/listening-review/evidence/upload/route";
import { EVIDENCE_LIMIT_BYTES } from "@/lib/listening-review/evidence-policy";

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

function issueIntentRequest(body: unknown = {
  type: "review.issue-upload-intent",
  payload: {
    sessionId: "session-1",
    targetKind: "QUESTION",
    targetKey: "question-1",
    evidenceKind: "SCREENSHOT",
    declaredMimeType: "image/png",
    idempotencyKey: "intent-key-1",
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

function traceBodyRead(request: Request, calls: string[]) {
  const body = request.body;
  if (!body) throw new Error("expected a request body");
  const getReader = body.getReader.bind(body);
  return vi.spyOn(body, "getReader").mockImplementation(() => {
    calls.push("parse");
    return getReader();
  });
}

describe("Listening evidence upload route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({
      authorized: true,
      user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" },
    });
    boundaries.origin.mockResolvedValue({ valid: true });
    boundaries.authorizeClientUpload.mockResolvedValue(ISSUED);
    boundaries.verifyCompletedUpload.mockResolvedValue({ kind: "READY_FOR_VERIFICATION", uploadId: ISSUED.uploadId });
    boundaries.verifyAuthorizedUpload.mockResolvedValue({ kind: "VERIFIED", uploadId: ISSUED.uploadId });
    boundaries.createUploadIntent.mockResolvedValue(ISSUED);
    boundaries.handleUpload.mockResolvedValue({ type: "blob.generate-client-token", clientToken: "issued-token" });
  });

  it("issues an upload intent through the protected evidence route without invoking the Blob token handler", async () => {
    const response = await POST(issueIntentRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kind: "INTENT",
      issuedUpload: {
        uploadId: ISSUED.uploadId,
        pathname: ISSUED.pathname,
        expiresAt: ISSUED.expiresAt,
        acceptedMimeType: ISSUED.acceptedMimeType,
        maxBytes: ISSUED.maxBytes,
      },
    });
    expect(boundaries.createUploadIntent).toHaveBeenCalledWith({
      actorUserId: "admin-1",
      sessionId: "session-1",
      targetKind: "QUESTION",
      targetKey: "question-1",
      evidenceKind: "SCREENSHOT",
      declaredMimeType: "image/png",
      idempotencyKey: "intent-key-1",
    });
    expect(boundaries.handleUpload).not.toHaveBeenCalled();
  });

  it("gates browser token issuance through parse/service/SDK and registers the signed completion callback", async () => {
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
      expect(options.onUploadCompleted).toBeTypeOf("function");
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

    const request = browserRequest();
    traceBodyRead(request, calls);
    const response = await POST(request);

    expect(calls).toEqual(["feature", "authorization", "origin", "parse", "service", "sdk"]);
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

  it("accepts multipart only for a server-authorized screen-recording intent", async () => {
    const recordingIntent = {
      ...ISSUED,
      maxBytes: EVIDENCE_LIMIT_BYTES.SCREEN_RECORDING,
    };
    boundaries.authorizeClientUpload.mockResolvedValue(recordingIntent);
    boundaries.handleUpload.mockImplementation(async (options) => {
      const tokenOptions = await options.onBeforeGenerateToken(
        recordingIntent.pathname,
        JSON.stringify(recordingIntent.clientPayload),
        true,
      );
      expect(tokenOptions).toMatchObject({
        allowedContentTypes: ["video/mp4"],
        maximumSizeInBytes: EVIDENCE_LIMIT_BYTES.SCREEN_RECORDING,
      });
      return { type: "blob.generate-client-token", clientToken: "recording-token" };
    });

    const response = await POST(browserRequest({
      type: "blob.generate-client-token",
      payload: {
        pathname: recordingIntent.pathname,
        clientPayload: JSON.stringify(recordingIntent.clientPayload),
        multipart: true,
      },
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      kind: "TOKEN",
      token: "recording-token",
    });
  });

  it("does not consume a browser body while the admin gate denies access", async () => {
    boundaries.authorization.mockResolvedValue({ authorized: false, response: new Response(null, { status: 401 }) });
    const denied = browserRequest();
    const deniedReads: string[] = [];
    traceBodyRead(denied, deniedReads);
    const deniedResponse = await POST(denied);

    expect(deniedResponse.status).toBe(401);
    expect(await deniedResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_DENIED" });
    expect(deniedReads).toEqual([]);
    expect(boundaries.origin).not.toHaveBeenCalled();
  });

  it.each(["disabled", "production"])("hides %s review upload surfaces before body, auth, origin, service, or provider work", async (reason) => {
    boundaries.feature.mockImplementation(() => { throw new Error(reason); });

    const tokenRequest = browserRequest();
    const tokenReads: string[] = [];
    traceBodyRead(tokenRequest, tokenReads);
    const tokenResponse = await POST(tokenRequest);
    const patchRequest = new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "session-1", uploadId: ISSUED.uploadId }),
    });
    const patchReads: string[] = [];
    traceBodyRead(patchRequest, patchReads);
    const patchResponse = await PATCH(patchRequest);
    const callback = callbackRequest();
    const callbackReads: string[] = [];
    traceBodyRead(callback, callbackReads);
    const callbackResponse = await POST(callback);

    for (const response of [tokenResponse, patchResponse, callbackResponse]) {
      expect(response.status).toBe(404);
      const text = await response.text();
      expect(JSON.parse(text)).toEqual({ error: "Không tìm thấy tài nguyên." });
      expect(text).not.toContain(reason);
      expect(text).not.toContain("UPLOAD_");
    }
    expect(tokenReads).toEqual([]);
    expect(patchReads).toEqual([]);
    expect(callbackReads).toEqual([]);
    expect(boundaries.authorization).not.toHaveBeenCalled();
    expect(boundaries.origin).not.toHaveBeenCalled();
    expect(boundaries.authorizeClientUpload).not.toHaveBeenCalled();
    expect(boundaries.verifyAuthorizedUpload).not.toHaveBeenCalled();
    expect(boundaries.verifyCompletedUpload).not.toHaveBeenCalled();
    expect(boundaries.handleUpload).not.toHaveBeenCalled();
  });

  it("rejects wrong origins and malformed or oversized browser JSON without provider access", async () => {
    boundaries.origin.mockResolvedValue({ valid: false });
    const originDenied = browserRequest();
    const originDeniedReads: string[] = [];
    traceBodyRead(originDenied, originDeniedReads);
    const originResponse = await POST(originDenied);
    expect(originResponse.status).toBe(403);
    expect(await originResponse.json()).toEqual({ kind: "ERROR", code: "UPLOAD_DENIED" });
    expect(boundaries.authorizeClientUpload).not.toHaveBeenCalled();
    expect(boundaries.handleUpload).not.toHaveBeenCalled();
    expect(originDeniedReads).toEqual([]);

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

  it("rejects forged pathname, payload, and multipart for a non-recording intent before token issuance", async () => {
    const screenshotIntent = {
      ...ISSUED,
      pathname: "listening-review/session-1/upload-1.png",
      acceptedMimeType: "image/png" as const,
      maxBytes: EVIDENCE_LIMIT_BYTES.SCREENSHOT,
    };
    boundaries.authorizeClientUpload.mockResolvedValue(screenshotIntent);
    boundaries.handleUpload.mockImplementation(async (options) => {
      await expect(options.onBeforeGenerateToken("forged-pathname", JSON.stringify(screenshotIntent.clientPayload), false)).rejects.toThrow();
      await expect(options.onBeforeGenerateToken(screenshotIntent.pathname, JSON.stringify({ uploadId: "foreign" }), false)).rejects.toThrow();
      await expect(options.onBeforeGenerateToken(screenshotIntent.pathname, JSON.stringify(screenshotIntent.clientPayload), true)).rejects.toThrow();
      throw new Error("provider-denied");
    });

    const response = await POST(browserRequest({
      type: "blob.generate-client-token",
      payload: {
        pathname: screenshotIntent.pathname,
        clientPayload: JSON.stringify(screenshotIntent.clientPayload),
        multipart: false,
      },
    }));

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

  it("does not disclose provider errors, rejects expired intents, and accepts exact idempotent callback replay", async () => {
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

    boundaries.verifyCompletedUpload.mockResolvedValue({ kind: "READY_FOR_VERIFICATION", uploadId: ISSUED.uploadId });
    const first = await POST(callbackRequest());
    const duplicate = await POST(callbackRequest());
    expect(first.status).toBe(200);
    expect(duplicate.status).toBe(200);
    expect(await first.json()).toEqual({ kind: "CALLBACK_ACCEPTED", uploadId: ISSUED.uploadId });
    expect(await duplicate.json()).toEqual({ kind: "CALLBACK_ACCEPTED", uploadId: ISSUED.uploadId });
  });

  it("uses a separate authenticated same-origin operation in feature/auth/origin/parse/service order", async () => {
    const calls: string[] = [];
    boundaries.feature.mockImplementation(() => { calls.push("feature"); });
    boundaries.authorization.mockImplementation(async () => {
      calls.push("authorization");
      return { authorized: true, user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" } };
    });
    boundaries.origin.mockImplementation(async () => { calls.push("origin"); return { valid: true }; });
    boundaries.verifyAuthorizedUpload.mockImplementation(async () => {
      calls.push("service");
      return { kind: "VERIFIED", uploadId: ISSUED.uploadId };
    });
    const request = new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "session-1", uploadId: ISSUED.uploadId }),
    });
    traceBodyRead(request, calls);

    const response = await PATCH(request);

    expect(calls).toEqual(["feature", "authorization", "origin", "parse", "service"]);
    expect(boundaries.verifyAuthorizedUpload).toHaveBeenCalledWith({
      actorUserId: "admin-1",
      sessionId: "session-1",
      uploadId: ISSUED.uploadId,
    });
    expect(await response.json()).toEqual({ kind: "VERIFICATION", uploadId: ISSUED.uploadId, status: "VERIFIED" });
  });

  it("does not consume PATCH bodies when the feature, admin, or origin gate denies access", async () => {
    const makeRequest = () => new Request("http://integration.invalid/api/admin/listening-review/evidence/upload", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "session-1", uploadId: ISSUED.uploadId }),
    });

    boundaries.authorization.mockResolvedValue({ authorized: false, response: new Response(null, { status: 403 }) });
    const authDenied = makeRequest();
    const authReads: string[] = [];
    traceBodyRead(authDenied, authReads);
    expect((await PATCH(authDenied)).status).toBe(403);
    expect(authReads).toEqual([]);

    boundaries.authorization.mockResolvedValue({ authorized: true, user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" } });
    boundaries.origin.mockResolvedValue({ valid: false });
    const originDenied = makeRequest();
    const originReads: string[] = [];
    traceBodyRead(originDenied, originReads);
    expect((await PATCH(originDenied)).status).toBe(403);
    expect(originReads).toEqual([]);
    expect(boundaries.verifyAuthorizedUpload).not.toHaveBeenCalled();
  });
});
