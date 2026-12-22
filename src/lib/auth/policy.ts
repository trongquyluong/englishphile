import { isConfiguredOwnerEmail } from "@/lib/auth/content-admin-policy";

export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
// Existing accounts predate the new-password length policy.
export const MAX_EXISTING_PASSWORD_LENGTH = 1024;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 32;
export const MAX_EMAIL_LENGTH = 254;
export const MAX_FULL_NAME_LENGTH = 120;
export const MAX_OPTIONAL_PROFILE_FIELD_LENGTH = 120;

export const VERIFY_EMAIL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
export const RESEND_COOLDOWN_SECONDS = 60;

export const GENERIC_PASSWORD_RESET_MESSAGE =
  "Nếu địa chỉ này có tài khoản đủ điều kiện, bạn sẽ nhận được email hướng dẫn đặt lại mật khẩu.";

export const GENERIC_SIGNUP_REQUEST_MESSAGE =
  "Nếu email này có thể dùng để đăng ký, bạn sẽ nhận được liên kết xác minh.";

export const AUTH_EMAIL_FLOWS_DISABLED_MESSAGE =
  "Tính năng đăng ký mới, xác minh email và đặt lại mật khẩu đang tạm ngưng để bảo trì. Tài khoản hiện có vẫn đăng nhập bình thường.";

/**
 * Operational kill-switch for email-backed auth flows (signup, verification,
 * and password reset). Setting AUTH_EMAIL_FLOWS_ENABLED=0 pauses those flows
 * while preserving existing sign-in, sign-out, and sessionVersion enforcement.
 */
export function isAuthEmailFlowsEnabled(
  environment: Record<string, string | undefined> = process.env,
): boolean {
  const raw = environment.AUTH_EMAIL_FLOWS_ENABLED?.trim().toLowerCase();
  if (!raw) return true;
  return !["0", "false", "off", "no"].includes(raw);
}

/**
 * Match login normalization exactly: trim and lowercase only.
 * Never strip Gmail dots or +tag suffixes.
 */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmailFormat(value: string): boolean {
  const email = normalizeEmail(value);
  if (email.length < 3 || email.length > MAX_EMAIL_LENGTH) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(email)) return false;
  const atIndex = email.indexOf("@");
  if (atIndex <= 0 || atIndex !== email.lastIndexOf("@")) return false;
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (local.length > 64 || domain.length < 3 || domain.length > 253) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;
  if (!domain.includes(".")) return false;
  const labels = domain.split(".");
  if (labels.some((label) => label.length === 0 || label.length > 63 || !/^[a-z0-9-]+$/.test(label) || label.startsWith("-") || label.endsWith("-"))) {
    return false;
  }
  const tld = labels[labels.length - 1];
  if (!tld || tld.length < 2 || /^\d+$/.test(tld)) return false;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local);
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, MAX_USERNAME_LENGTH);
}

export function validatePasswordPolicy(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Mật khẩu không được vượt quá ${MAX_PASSWORD_LENGTH} ký tự.`;
  }
  return null;
}

export function maskEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0) return "***";
  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  const visibleLocal = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visibleLocal}***@${domain}`;
}

export function isPrivilegedAccountEmail(
  email: string | null | undefined,
  configuredOwnerEmail: string | null | undefined = process.env.OWNER_EMAIL,
): boolean {
  return isConfiguredOwnerEmail(email, configuredOwnerEmail);
}

export function isEligibleForSelfServicePasswordReset(
  user: { email: string; role: "STUDENT" | "ADMIN"; emailVerifiedAt: Date | null } | null | undefined,
  configuredOwnerEmail: string | null | undefined = process.env.OWNER_EMAIL,
): boolean {
  if (!user) return false;
  if (user.role !== "STUDENT") return false;
  if (user.emailVerifiedAt === null) return false;
  if (isPrivilegedAccountEmail(user.email, configuredOwnerEmail)) return false;
  return true;
}
