export type ContentAdminIdentity = {
  email: string | null;
  role: "STUDENT" | "ADMIN";
};

export type ContentAdminApiDecision =
  | { allowed: true }
  | { allowed: false; status: 401 | 403; body: { error: string } };

const GENERIC_API_ERROR = "Không có quyền truy cập.";

export function normalizeAuthorizationEmail(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase();
}

export function isConfiguredOwnerEmail(
  email: string | null | undefined,
  configuredOwnerEmail: string | null | undefined,
) {
  const ownerEmail = normalizeAuthorizationEmail(configuredOwnerEmail);
  return Boolean(ownerEmail && normalizeAuthorizationEmail(email) === ownerEmail);
}

export function isContentAdminIdentity(
  user: Pick<ContentAdminIdentity, "role"> | null | undefined,
) {
  return user?.role === "ADMIN";
}

export function decideContentAdminApiAccess(
  user: ContentAdminIdentity | null | undefined,
): ContentAdminApiDecision {
  if (!user) {
    return { allowed: false, status: 401, body: { error: GENERIC_API_ERROR } };
  }

  if (!isContentAdminIdentity(user)) {
    return { allowed: false, status: 403, body: { error: GENERIC_API_ERROR } };
  }

  return { allowed: true };
}

export function evaluateContentAdminDeploymentPreflight(input: {
  hasStoredAdmin: boolean;
  configuredOwnerEmail: string | undefined;
  mapping: { role: ContentAdminIdentity["role"]; emailVerifiedAt: Date | null } | null;
}) {
  const configured = normalizeAuthorizationEmail(input.configuredOwnerEmail);
  if (!configured && input.configuredOwnerEmail === undefined) {
    return input.hasStoredAdmin ? "ready" : "no-stored-admin";
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(configured)) return "invalid-owner-mapping";
  if (!input.mapping || !input.mapping.emailVerifiedAt || !isContentAdminIdentity(input.mapping)) {
    return "invalid-owner-mapping";
  }
  return input.hasStoredAdmin ? "ready" : "no-stored-admin";
}
