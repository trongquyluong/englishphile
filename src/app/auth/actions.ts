"use server";

import { redirect } from "next/navigation";
import { verifyLoginPasswordAsync, withPasswordWorkSlot } from "@/lib/auth/password";
import { MAX_EMAIL_LENGTH, MAX_EXISTING_PASSWORD_LENGTH, normalizeEmail } from "@/lib/auth/policy";
import { authUrl, safeReturnDestination } from "@/lib/auth/return-destination";
import { getAuthRequestSourceKey } from "@/lib/auth/request-context";
import { schedulePostResponseTask } from "@/lib/auth/post-response";
import { logSafeAuthEvent } from "@/lib/auth/safe-log";
import { clearSession, setSession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { checkConfiguredRateLimit, RATE_LIMITS, reserveRateLimits } from "@/lib/security/rate-limit";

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
  const rawEmail = formData.get("email");
  const password = formData.get("password");
  const invalidCredentials = "Email hoặc mật khẩu không đúng.";
  const unavailable = "Không thể xử lý yêu cầu. Vui lòng thử lại sau.";
  if (typeof rawEmail !== "string" || rawEmail.length > MAX_EMAIL_LENGTH + 16 ||
      typeof password !== "string" || password.length > MAX_EXISTING_PASSWORD_LENGTH || !password.trim()) {
    redirectWithError(errorPath, invalidCredentials);
  }
  const email = normalizeEmail(rawEmail);
  if (!email || email.length > MAX_EMAIL_LENGTH || email.includes("\0")) redirectWithError(errorPath, invalidCredentials);

  const source = await getAuthRequestSourceKey();
  const admission = await reserveRateLimits(
    [RATE_LIMITS.SIGN_IN_SOURCE(source), RATE_LIMITS.SIGN_IN_GLOBAL],
    { pruneExpired: true },
  );
  if (admission.status !== "allowed") redirectWithError(errorPath, unavailable);
  const pair = await checkConfiguredRateLimit(RATE_LIMITS.SIGN_IN_SOURCE_ACCOUNT(source, email));
  if (pair.status !== "allowed") redirectWithError(errorPath, unavailable);

  const result = await withPasswordWorkSlot(async () => {
    // Binding the minted cookie to this snapshot makes it unusable if a
    // concurrent password reset increments sessionVersion during scrypt.
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, passwordHash: true, sessionVersion: true },
    });
    const matched = await verifyLoginPasswordAsync(password, user?.passwordHash ?? null);
    if (matched && user) return { user };

    // Risk detection applies only to real accounts and never denies a login.
    const riskWork = schedulePostResponseTask("sign_in_account_risk", async () => {
      if (!user) return;
      const risk = await checkConfiguredRateLimit(RATE_LIMITS.SIGN_IN_ACCOUNT_RISK(user.id));
      if (risk.status === "allowed" && risk.remaining === 0) {
        logSafeAuthEvent("warn", { event: "sign_in_account_risk", outcome: "failure_threshold" });
      }
    });
    if (riskWork) await riskWork;
    return { user: null };
  });
  if (!result) redirectWithError(errorPath, unavailable);
  const { user } = result;
  if (!user) redirectWithError(errorPath, invalidCredentials);

  await setSession(user.id, user.sessionVersion);
  redirect(destination ?? "/dashboard");
}

export async function signOutAction() {
  await clearSession();
  redirect("/");
}

// CSRF protection: Next.js Server Actions include built-in origin/host validation.
// Route Handlers using cookie auth should use validateRequestOrigin() from @/lib/security/request-origin.
