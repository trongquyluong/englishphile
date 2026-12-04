import { handleUpload } from "@vercel/blob/client";
import { NextResponse } from "next/server";

import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { EVIDENCE_LIMIT_BYTES } from "@/lib/listening-review/evidence-policy";
import { ListeningEvidenceService } from "@/lib/listening-review/evidence-service";
import { createVercelPrivateEvidenceStore } from "@/lib/listening-review/evidence-store.vercel";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { parseUploadIntentPayload } from "@/lib/listening-review/input";
import { prisma } from "@/lib/prisma";
import { validateRequestOrigin } from "@/lib/security/request-origin";

const MAX_UPLOAD_REQUEST_BYTES = 64 * 1024;
const MAX_PROVIDER_PAYLOAD_LENGTH = 512;

type UploadErrorCode = "UPLOAD_DENIED" | "UPLOAD_INVALID" | "UPLOAD_EXPIRED" | "UPLOAD_UNAVAILABLE";

class UploadRouteError extends Error {
  constructor(readonly code: UploadErrorCode, readonly status: 400 | 413 = 400) {
    super(code);
  }
}

function errorResponse(code: UploadErrorCode, status: 400 | 401 | 403 | 413 | 503 = 400) {
  return NextResponse.json({ kind: "ERROR", code }, { status });
}

function hiddenReviewRouteResponse() {
  return NextResponse.json({ error: "Không tìm thấy tài nguyên." }, { status: 404 });
}

function ownDataRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const keys = Object.keys(value);
  if (Reflect.ownKeys(value).length !== keys.length) return null;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) return null;
  }
  return value as Record<string, unknown>;
}

function exactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort((left, right) => left.localeCompare(right, "en"));
  const expected = [...keys].sort((left, right) => left.localeCompare(right, "en"));
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

async function parseBoundedJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new UploadRouteError("UPLOAD_INVALID");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (!(next.value instanceof Uint8Array)) throw new UploadRouteError("UPLOAD_INVALID");
      length += next.value.byteLength;
      if (length > MAX_UPLOAD_REQUEST_BYTES) {
        await reader.cancel();
        throw new UploadRouteError("UPLOAD_INVALID", 413);
      }
      chunks.push(next.value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch { /* best-effort bounded-read cleanup */ }
    if (error instanceof UploadRouteError) throw error;
    throw new UploadRouteError("UPLOAD_INVALID");
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(concatenate(chunks, length));
    return JSON.parse(text) as unknown;
  } catch {
    throw new UploadRouteError("UPLOAD_INVALID");
  }
}

function concatenate(chunks: readonly Uint8Array[], length: number): Uint8Array {
  const value = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    value.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return value;
}

function parseClientPayload(value: unknown): { uploadId: string } {
  if (typeof value !== "string" || value.length < 2 || value.length > MAX_PROVIDER_PAYLOAD_LENGTH) {
    throw new UploadRouteError("UPLOAD_INVALID");
  }
  try {
    const payload = ownDataRecord(JSON.parse(value) as unknown);
    if (!payload || !exactKeys(payload, ["uploadId"]) || typeof payload.uploadId !== "string"
      || payload.uploadId.length < 1 || payload.uploadId.length > 128) {
      throw new UploadRouteError("UPLOAD_INVALID");
    }
    return { uploadId: payload.uploadId };
  } catch (error) {
    if (error instanceof UploadRouteError) throw error;
    throw new UploadRouteError("UPLOAD_INVALID");
  }
}

function codeFromEvidenceError(error: unknown): UploadErrorCode {
  const code = ownStringDataProperty(error, "code");
  if (code === "EVIDENCE_UPLOAD_EXPIRED") return "UPLOAD_EXPIRED";
  if (code === "EVIDENCE_UPLOAD_DENIED") return "UPLOAD_DENIED";
  if (code === "EVIDENCE_STORE_UNAVAILABLE") return "UPLOAD_UNAVAILABLE";
  return "UPLOAD_INVALID";
}

function ownStringDataProperty(value: unknown, key: string): string | null {
  if (value === null || (typeof value !== "object" && typeof value !== "function")) return null;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && "value" in descriptor && typeof descriptor.value === "string" ? descriptor.value : null;
}

function isBrowserTokenRequest(body: unknown): body is {
  type: "blob.generate-client-token";
  payload: { pathname: string; clientPayload: string; multipart: boolean };
} {
  const record = ownDataRecord(body);
  const payload = record && ownDataRecord(record.payload);
  return Boolean(record && payload
    && exactKeys(record, ["type", "payload"])
    && record.type === "blob.generate-client-token"
    && exactKeys(payload, ["pathname", "clientPayload", "multipart"])
    && typeof payload.pathname === "string" && payload.pathname.length > 0 && payload.pathname.length <= 512
    && typeof payload.clientPayload === "string" && typeof payload.multipart === "boolean");
}

function isUploadCompletedCallback(body: unknown): boolean {
  const record = ownDataRecord(body);
  return Boolean(record && record.type === "blob.upload-completed");
}

function isIssueIntentRequest(body: unknown): body is { type: "review.issue-upload-intent"; payload: unknown } {
  const record = ownDataRecord(body);
  return Boolean(record
    && exactKeys(record, ["type", "payload"])
    && record.type === "review.issue-upload-intent");
}

function issuedIntentRequiresMultipart(input: { acceptedMimeType: string; maxBytes: number }): boolean {
  const isScreenRecordingMime = input.acceptedMimeType === "video/mp4" || input.acceptedMimeType === "video/webm";
  return isScreenRecordingMime && input.maxBytes === EVIDENCE_LIMIT_BYTES.SCREEN_RECORDING;
}

function parseVerificationPayload(body: unknown): { sessionId: string; uploadId: string } | null {
  const record = ownDataRecord(body);
  if (!record || !exactKeys(record, ["sessionId", "uploadId"])
    || typeof record.sessionId !== "string" || record.sessionId.length < 1 || record.sessionId.length > 128
    || typeof record.uploadId !== "string" || record.uploadId.length < 1 || record.uploadId.length > 128) {
    return null;
  }
  return { sessionId: record.sessionId, uploadId: record.uploadId };
}

function createEvidenceService() {
  // The lifecycle service owns persistence; this route only supplies its runtime adapters.
  return new ListeningEvidenceService({ prisma, store: createVercelPrivateEvidenceStore() });
}

async function issueIntentResponse(body: unknown, actorUserId: string) {
  if (!isIssueIntentRequest(body)) return errorResponse("UPLOAD_INVALID");
  let input;
  try {
    input = parseUploadIntentPayload(body.payload);
  } catch {
    return errorResponse("UPLOAD_INVALID");
  }
  try {
    const issuedUpload = await createEvidenceService().createUploadIntent({ actorUserId, ...input });
    return NextResponse.json({
      kind: "INTENT",
      issuedUpload: {
        uploadId: issuedUpload.uploadId,
        pathname: issuedUpload.pathname,
        expiresAt: issuedUpload.expiresAt,
        acceptedMimeType: issuedUpload.acceptedMimeType,
        maxBytes: issuedUpload.maxBytes,
      },
    });
  } catch (error) {
    const code = codeFromEvidenceError(error);
    return errorResponse(code, code === "UPLOAD_UNAVAILABLE" ? 503 : code === "UPLOAD_DENIED" ? 403 : 400);
  }
}

async function acceptCompletedUpload(
  evidenceService: ListeningEvidenceService,
  completedPayload: { blob: unknown; tokenPayload?: unknown },
): Promise<string> {
  const payload = parseClientPayload(completedPayload.tokenPayload);
  const completed = ownDataRecord(completedPayload.blob);
  if (!completed
    || typeof completed.pathname !== "string" || completed.pathname.length < 1 || completed.pathname.length > 512
    || typeof completed.contentType !== "string" || completed.contentType.length < 1 || completed.contentType.length > 128
    || !Number.isSafeInteger(completed.size) || (completed.size as number) < 1) {
    throw new UploadRouteError("UPLOAD_INVALID");
  }
  const verified = await evidenceService.verifyCompletedUpload({
    uploadId: payload.uploadId,
    pathname: completed.pathname,
    declaredMimeType: completed.contentType,
    declaredByteLength: completed.size as number,
  });
  if (verified.kind !== "READY_FOR_VERIFICATION") throw new UploadRouteError(codeFromEvidenceError(verified));
  return payload.uploadId;
}

async function browserTokenResponse(request: Request, body: unknown, actorUserId: string) {
  if (!isBrowserTokenRequest(body)) return errorResponse("UPLOAD_INVALID");

  let applicationPayload: { uploadId: string };
  try {
    applicationPayload = parseClientPayload(body.payload.clientPayload);
  } catch (error) {
    return errorResponse(error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID");
  }

  const evidenceService = createEvidenceService();
  let issuedUpload;
  try {
    issuedUpload = await evidenceService.authorizeClientUpload({
      actorUserId,
      uploadId: applicationPayload.uploadId,
    });
  } catch (error) {
    const code = codeFromEvidenceError(error);
    return errorResponse(code, code === "UPLOAD_UNAVAILABLE" ? 503 : code === "UPLOAD_DENIED" ? 403 : 400);
  }

  try {
    const result = await handleUpload({
      request,
      body: body as never,
      onBeforeGenerateToken: async (pathname, clientPayload, multipart) => {
        const payload = parseClientPayload(clientPayload);
        if (multipart !== issuedIntentRequiresMultipart(issuedUpload)
          || pathname !== issuedUpload.pathname
          || payload.uploadId !== issuedUpload.uploadId) {
          throw new UploadRouteError("UPLOAD_INVALID");
        }
        return {
          allowedContentTypes: [issuedUpload.acceptedMimeType],
          maximumSizeInBytes: issuedUpload.maxBytes,
          validUntil: new Date(issuedUpload.expiresAt).valueOf(),
          addRandomSuffix: false,
          allowOverwrite: false,
          tokenPayload: JSON.stringify({ uploadId: issuedUpload.clientPayload.uploadId }),
        };
      },
      onUploadCompleted: async (completedPayload) => {
        await acceptCompletedUpload(evidenceService, completedPayload);
      },
    });
    if (result.type !== "blob.generate-client-token" || typeof result.clientToken !== "string" || result.clientToken.length === 0) {
      return errorResponse("UPLOAD_UNAVAILABLE", 503);
    }
    return NextResponse.json({
      kind: "TOKEN",
      issuedUpload: {
        uploadId: issuedUpload.uploadId,
        pathname: issuedUpload.pathname,
        expiresAt: issuedUpload.expiresAt,
        acceptedMimeType: issuedUpload.acceptedMimeType,
        maxBytes: issuedUpload.maxBytes,
      },
      token: result.clientToken,
    });
  } catch (error) {
    return errorResponse(error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID");
  }
}

async function callbackResponse(request: Request, body: unknown) {
  const evidenceService = createEvidenceService();
  let acceptedUploadId: string | null = null;
  try {
    const result = await handleUpload({
      request,
      body: body as never,
      onBeforeGenerateToken: async () => { throw new UploadRouteError("UPLOAD_INVALID"); },
      onUploadCompleted: async (completedPayload) => {
        acceptedUploadId = await acceptCompletedUpload(evidenceService, completedPayload);
      },
    });
    if (result.type !== "blob.upload-completed" || acceptedUploadId === null) return errorResponse("UPLOAD_INVALID");
    return NextResponse.json({ kind: "CALLBACK_ACCEPTED", uploadId: acceptedUploadId });
  } catch (error) {
    const code = error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID";
    return errorResponse(code, code === "UPLOAD_UNAVAILABLE" ? 503 : 400);
  }
}

export async function POST(request: Request) {
  try {
    requireListeningReviewFeature();
  } catch {
    return hiddenReviewRouteResponse();
  }

  if (!request.headers.has("x-vercel-signature")) {
    const authorization = await requireContentAdminApi();
    if (!authorization.authorized) return errorResponse("UPLOAD_DENIED", authorization.response.status as 401 | 403);
    const origin = await validateRequestOrigin();
    if (!origin.valid) return errorResponse("UPLOAD_DENIED", 403);
    let body: unknown;
    try {
      body = await parseBoundedJson(request);
    } catch (error) {
      return errorResponse(error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID", error instanceof UploadRouteError ? error.status : 400);
    }
    if (isIssueIntentRequest(body)) return issueIntentResponse(body, authorization.user.id);
    if (!isBrowserTokenRequest(body)) return errorResponse("UPLOAD_INVALID");
    return browserTokenResponse(request, body, authorization.user.id);
  }

  let body: unknown;
  try {
    body = await parseBoundedJson(request);
  } catch (error) {
    return errorResponse(error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID", error instanceof UploadRouteError ? error.status : 400);
  }
  if (!isUploadCompletedCallback(body)) return errorResponse("UPLOAD_INVALID");
  return callbackResponse(request, body);
}

export async function PATCH(request: Request) {
  try {
    requireListeningReviewFeature();
  } catch {
    return hiddenReviewRouteResponse();
  }
  const authorization = await requireContentAdminApi();
  if (!authorization.authorized) return errorResponse("UPLOAD_DENIED", authorization.response.status as 401 | 403);
  const origin = await validateRequestOrigin();
  if (!origin.valid) return errorResponse("UPLOAD_DENIED", 403);

  let body: unknown;
  try {
    body = await parseBoundedJson(request);
  } catch (error) {
    return errorResponse(error instanceof UploadRouteError ? error.code : "UPLOAD_INVALID", error instanceof UploadRouteError ? error.status : 400);
  }
  const verification = parseVerificationPayload(body);
  if (!verification) return errorResponse("UPLOAD_INVALID");
  try {
    const result = await createEvidenceService().verifyAuthorizedUpload({
      actorUserId: authorization.user.id,
      sessionId: verification.sessionId,
      uploadId: verification.uploadId,
    });
    if (result.kind !== "VERIFIED") {
      const code = codeFromEvidenceError(result);
      return errorResponse(code, code === "UPLOAD_UNAVAILABLE" ? 503 : code === "UPLOAD_DENIED" ? 403 : 400);
    }
    return NextResponse.json({ kind: "VERIFICATION", uploadId: result.uploadId, status: "VERIFIED" });
  } catch (error) {
    const code = codeFromEvidenceError(error);
    return errorResponse(code, code === "UPLOAD_UNAVAILABLE" ? 503 : code === "UPLOAD_DENIED" ? 403 : 400);
  }
}
