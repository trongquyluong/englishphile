import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import { authUrl } from "@/lib/auth/return-destination";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { decodeCanonicalBase64Url } from "@/lib/security/signature";

export const SESSION_COOKIE = "englishphile_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;
const SESSION_TOKEN_BYTES = 32;
const SESSION_TOKEN_CHARACTERS = 43;

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export function isContentAdminUser(user: Pick<CurrentUser, "role"> | null | undefined) {
  return isContentAdminIdentity(user);
}

function sessionTokenHash(value: string | undefined) {
  // Only opaque tokens from the current format can identify a DB session.
  if (!value || value.length !== SESSION_TOKEN_CHARACTERS || decodeCanonicalBase64Url(value, SESSION_TOKEN_CHARACTERS)?.length !== SESSION_TOKEN_BYTES) {
    return null;
  }
  return createHmac("sha256", getAuthSecret()).update("englishphile:session:v2:").update(value).digest("hex");
}

export async function createDatabaseSession(userId: string, sessionVersion: number) {
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  await prisma.authSession.create({
    data: {
      tokenHash: sessionTokenHash(token)!,
      userId,
      sessionVersion,
      expiresAt: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000),
    },
    select: { tokenHash: true },
  });
  return token;
}

export async function setSession(userId: string, sessionVersion: number) {
  const value = await createDatabaseSession(userId, sessionVersion);
  const cookieStore = await cookies();
  await revokeSession(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.set({
    name: SESSION_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
  });
}

async function revokeSession(value: string | undefined) {
  const tokenHash = sessionTokenHash(value);
  if (!tokenHash) return;
  await prisma.authSession.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  await revokeSession(cookieStore.get(SESSION_COOKIE)?.value);
  cookieStore.delete(SESSION_COOKIE);
}

export async function getUserFromSessionCookie(value: string | undefined) {
  const tokenHash = sessionTokenHash(value);
  if (!tokenHash) return null;

  const [user] = await prisma.$queryRaw<Array<{
    id: string;
    email: string;
    username: string | null;
    displayName: string;
    fullName: string | null;
    role: "STUDENT" | "ADMIN";
    emailVerifiedAt: Date | null;
    createdAt: Date;
  }>>`
    SELECT u."id", u."email", u."username", u."displayName", u."fullName",
           u."role", u."emailVerifiedAt", u."createdAt"
    FROM "AuthSession" s
    JOIN "User" u ON u."id" = s."userId" AND u."sessionVersion" = s."sessionVersion"
    WHERE s."tokenHash" = ${tokenHash} AND s."revokedAt" IS NULL
      AND s."expiresAt" > timezone('UTC', clock_timestamp())
  `;
  return user ?? null;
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

export const requireAdmin = requireContentAdmin;
