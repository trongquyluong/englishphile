import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

const MAX_AUTH_BODY_BYTES = 16 * 1024;

export const SENSITIVE_AUTH_RESPONSE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
} as const;

export function authJson(body: Record<string, unknown>, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: SENSITIVE_AUTH_RESPONSE_HEADERS,
  });
}

export async function requireValidAuthOrigin(): Promise<NextResponse | null> {
  const originResult = await validateRequestOrigin();
  if (!originResult.valid) {
    return authJson({ ok: false, code: "INVALID_ORIGIN", message: getOriginErrorMessage() }, 403);
  }
  return null;
}

/**
 * Extract a request-source identifier suitable for hashed rate-limiting.
 * Prefers platform-verified forwarding headers on Vercel; raw IP is never
 * stored or logged directly (always SHA-256 hashed by the rate limiter).
 */
export async function getAuthRequestSourceKey(): Promise<string> {
  const requestHeaders = await headers();
  const candidates = [
    requestHeaders.get("x-vercel-forwarded-for"),
    requestHeaders.get("x-real-ip"),
    requestHeaders.get("x-forwarded-for"),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const first = candidate.split(",", 1)[0]?.trim();
    if (first && first.length <= 128) {
      return `ip:${first}`;
    }
  }

  const ua = requestHeaders.get("user-agent")?.trim().slice(0, 128) ?? "";
  return ua ? `ua:${ua}` : "unknown-source";
}

export async function parseBoundedAuthJson(
  request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_AUTH_BODY_BYTES) {
    return {
      ok: false,
      response: authJson({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Yêu cầu quá lớn." }, 413),
    };
  }

  let rawText: string;
  try {
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength > MAX_AUTH_BODY_BYTES) {
      return {
        ok: false,
        response: authJson({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Yêu cầu quá lớn." }, 413),
      };
    }
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return {
      ok: false,
      response: authJson({ ok: false, code: "INVALID_JSON", message: "Dữ liệu gửi lên không hợp lệ." }, 400),
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: authJson({ ok: false, code: "INVALID_JSON", message: "Dữ liệu gửi lên không hợp lệ." }, 400),
      };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: authJson({ ok: false, code: "INVALID_JSON", message: "Dữ liệu gửi lên không hợp lệ." }, 400),
    };
  }
}

export function stringField(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === "string" ? value : "";
}
