import "server-only";

import { setTimeout as delay } from "node:timers/promises";
import { isIP } from "node:net";
import { readBoundedRequestBytes, RequestBodyLimitExceeded } from "@/lib/security/request-body";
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

/** Use a single validated Vercel edge address, or a shared fail-closed pool. */
export function trustedAuthSource(requestHeaders: Pick<Headers, "get">, isVercel: boolean): string {
  const ip = isVercel ? requestHeaders.get("x-vercel-forwarded-for")?.trim() : undefined;
  if (!ip) return "unknown-source";
  if (isIP(ip) === 4) return "ip:" + ip;
  if (ip.includes("%") || isIP(ip) !== 6) return "unknown-source";

  const canonical = new URL("http://[" + ip + "]/").hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if (mapped) {
    const upper = Number.parseInt(mapped[1], 16);
    const lower = Number.parseInt(mapped[2], 16);
    return "ip:" + [upper >> 8, upper & 255, lower >> 8, lower & 255].join(".");
  }
  const [left, right] = canonical.split("::");
  const prefix = left ? left.split(":") : [];
  const suffix = right ? right.split(":") : [];
  const zeros = right === undefined ? [] : Array<string>(8 - prefix.length - suffix.length).fill("0");
  return "ip6:" + [...prefix, ...zeros, ...suffix].slice(0, 4).join(":");
}

export async function getAuthRequestSourceKey(): Promise<string> {
  return trustedAuthSource(await headers(), process.env.VERCEL === "1");
}

export async function parseBoundedAuthJson(
  request: Request,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  let rawText: string;
  try {
    rawText = new TextDecoder("utf-8", { fatal: true }).decode(await readBoundedRequestBytes(request, MAX_AUTH_BODY_BYTES));
  } catch (error) {
    if (error instanceof RequestBodyLimitExceeded) {
      return { ok: false, response: authJson({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Yêu cầu quá lớn." }, 413) };
    }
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

// Match the path that waits for the 8-second provider transport and usually
// finishes its database work within the remaining margin. Only admitted,
// syntactically valid requests reach this wait.
export async function equalizeAnonymousAuthResponse(startedAt: number) {
  const remaining = 10_000 - (performance.now() - startedAt);
  if (remaining > 0) await delay(remaining);
}
