"use server";

import { redirect } from "next/navigation";
import { verifyLoginPassword } from "@/lib/auth/password";
import { normalizeEmail } from "@/lib/auth/policy";
import { authUrl, safeReturnDestination } from "@/lib/auth/return-destination";
import { clearSession, setSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";

function getField(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function redirectWithError(path: string, message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
}

/**
 * Legacy direct signup Server Action is retired: new accounts must verify
 * mailbox ownership via /auth/sign-up -> /auth/verify-email before creation.
 */
export async function signUpAction(formData: FormData): Promise<never> {
  const destination = safeReturnDestination(formData.get("next"));
  redirectWithError(
    authUrl("/auth/sign-up", destination),
    "Vui lòng nhập email để nhận liên kết xác minh trước khi tạo tài khoản.",
  );
}

export async function signInAction(formData: FormData) {
  const destination = safeReturnDestination(formData.get("next"));
  const errorPath = authUrl("/auth/sign-in", destination);
  const email = normalizeEmail(getField(formData, "email"));
  const password = String(formData.get("password") ?? "");

  if (!email || !password.trim()) {
    redirectWithError(errorPath, "Vui lòng nhập email và mật khẩu.");
  }

  // Rate limit sign-in: 10 attempts per account per 15 minutes (database-backed for serverless)
  const signinLimit = await checkConfiguredRateLimit(RATE_LIMITS.SIGN_IN(email));
  if (signinLimit.status !== "allowed") {
    if (signinLimit.status === "infrastructure-error") {
      redirectWithError(errorPath, "Không thể xử lý yêu cầu. Vui lòng thử lại sau.");
    } else {
      redirectWithError(
        errorPath,
        `Bạn đăng nhập quá nhiều lần. Hãy đợi ${signinLimit.retryAfterSeconds} giây rồi thử lại.`,
      );
    }
  }

  // Read passwordHash and sessionVersion together in the same snapshot.
  // If a concurrent password reset commits while scrypt runs, sessionVersion
  // increments in DB; binding the minted cookie to this pre-reset snapshot
  // guarantees the stale-password session is immediately rejected.
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      passwordHash: true,
      sessionVersion: true,
    },
  });

  if (!verifyLoginPassword(password, user?.passwordHash ?? null)) {
    redirectWithError(errorPath, "Email hoặc mật khẩu không đúng.");
  }

  if (!user) {
    redirectWithError(errorPath, "Email hoặc mật khẩu không đúng.");
  }

  await setSession(user.id, user.sessionVersion);
  redirect(destination ?? "/dashboard");
}

export async function signOutAction() {
  await clearSession();
  redirect("/");
}

// CSRF protection: Next.js Server Actions include built-in origin/host validation.
// Route Handlers using cookie auth should use validateRequestOrigin() from @/lib/security/request-origin.
