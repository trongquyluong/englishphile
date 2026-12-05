import "server-only";

import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import {
  isConfiguredOwnerEmail,
  isContentAdminIdentity,
} from "@/lib/auth/content-admin-policy";
import { authUrl } from "@/lib/auth/return-destination";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { decodeCanonicalBase64Url, signaturesMatch } from "@/lib/security/signature";

export const SESSION_COOKIE = "englishphile_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

type SessionPayload = {
  userId: string;
  expiresAt: number;
  sv?: number;
};

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/**
 * Legacy cookies issued before the sessionVersion rollout omit `sv`.
 * Accept them only while the account remains at initial sessionVersion === 1.
 * The first revocation bump (to 2+) invalidates both legacy and older versioned cookies.
 */
export function isSessionVersionValid(
  cookieSessionVersion: number | undefined,
  currentSessionVersion: number,
): boolean {
  if (
    typeof currentSessionVersion !== "number" ||
    !Number.isSafeInteger(currentSessionVersion) ||
    currentSessionVersion < 1
  ) {
    return false;
  }
  if (cookieSessionVersion === undefined) {
    return currentSessionVersion === 1;
  }
  return (
    typeof cookieSessionVersion === "number" &&
    Number.isSafeInteger(cookieSessionVersion) &&
    cookieSessionVersion >= 1 &&
    cookieSessionVersion === currentSessionVersion
  );
}

function getSecret() {
  return getAuthSecret();
}

export function isOwnerEmail(email: string | null | undefined) {
  return isConfiguredOwnerEmail(email, process.env.OWNER_EMAIL);
}

export function isContentAdminUser(user: Pick<CurrentUser, "email" | "role"> | null | undefined) {
  return isContentAdminIdentity(user, process.env.OWNER_EMAIL);
}

function base64url(input: string | Buffer) {
  return Buffer.from(input).toString("base64url");
}

function sign(payload: string) {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

function encodeSession(payload: SessionPayload) {
  const body = base64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

function decodeSession(value: string | undefined): SessionPayload | null {
  if (!value || value.length > 4096) {
    return null;
  }

  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const bodyBytes = body ? decodeCanonicalBase64Url(body, 2048) : null;

  if (!body || !bodyBytes || !signature || !signaturesMatch(sign(body), signature)) {
    return null;
  }

  try {
    const payload = JSON.parse(bodyBytes.toString("utf8")) as SessionPayload;
    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.expiresAt !== "number" ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt < Date.now()
    ) {
      return null;
    }
    if (
      payload.sv !== undefined &&
      (typeof payload.sv !== "number" || !Number.isSafeInteger(payload.sv) || payload.sv < 1)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function createSessionCookieValue(userId: string, sessionVersion: number) {
  if (!Number.isSafeInteger(sessionVersion) || sessionVersion < 1) {
    throw new Error("Invalid session version.");
  }
  return encodeSession({
    userId,
    expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
    sv: sessionVersion,
  });
}

export async function setSession(userId: string, sessionVersion?: number) {
  let resolvedVersion = sessionVersion;
  if (resolvedVersion === undefined) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { sessionVersion: true },
    });
    if (!user || !Number.isSafeInteger(user.sessionVersion) || user.sessionVersion < 1) {
      throw new Error("Cannot establish session for missing user.");
    }
    resolvedVersion = user.sessionVersion;
  }

  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE,
    value: createSessionCookieValue(userId, resolvedVersion),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getUserFromSessionCookie(value: string | undefined) {
  const session = decodeSession(value);

  if (!session) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      username: true,
      displayName: true,
      fullName: true,
      role: true,
      emailVerifiedAt: true,
      sessionVersion: true,
      createdAt: true,
    },
  });

  if (!user || !isSessionVersionValid(session.sv, user.sessionVersion)) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    fullName: user.fullName,
    role: user.role,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
  };
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  return getUserFromSessionCookie(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function requireUser(destination?: string) {
  const user = await getCurrentUser();

  if (!user) {
    redirect(authUrl("/auth/sign-in", destination));
  }

  return user;
}

export async function getCurrentUserOrRedirect() {
  return requireUser();
}

export async function requireContentAdmin() {
  const user = await requireUser();

  if (!isContentAdminUser(user)) {
    redirect("/unauthorized");
  }

  return user;
}

/**
 * Compatibility name for existing Server Actions. Its policy is content-admin
 * authorization: stored ADMIN or a current database user matching OWNER_EMAIL.
 */
export const requireAdmin = requireContentAdmin;

export async function requireRole(roles: Role[]) {
  const user = await requireUser();

  if (roles.includes(user.role) || (roles.includes("ADMIN") && isContentAdminUser(user))) {
    return user;
  }

  redirect("/unauthorized");
}
