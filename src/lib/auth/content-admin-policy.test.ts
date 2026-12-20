import { describe, expect, it } from "vitest";
import {
  decideContentAdminApiAccess,
  evaluateContentAdminDeploymentPreflight,
  isContentAdminIdentity,
} from "@/lib/auth/content-admin-policy";
import { decideClassroomFeatureAccess } from "@/lib/features/retired-classroom-policy";
import { parsePortableUserRole } from "@/lib/import/portable-user-role";

describe("stored administrator role and deployment preflight", () => {
  const learner = { role: "STUDENT" as const, email: "owner@example.test", emailVerifiedAt: null };
  const operator = { ...learner, role: "ADMIN" as const, emailVerifiedAt: new Date("2026-12-01") };

  it("rejects owner-shaped and verified learners while retaining stored administrator access", () => {
    expect(isContentAdminIdentity(learner)).toBe(false);
    const verifiedLearner = { ...learner, emailVerifiedAt: operator.emailVerifiedAt };
    expect(isContentAdminIdentity(verifiedLearner)).toBe(false);
    expect(isContentAdminIdentity(operator)).toBe(true);
    expect(decideContentAdminApiAccess(learner)).toMatchObject({ allowed: false, status: 403 });
    expect(decideContentAdminApiAccess(null)).toMatchObject({ allowed: false, status: 401 });
  });

  it("uses safe preflight outcomes for missing, malformed, or unverified mappings", () => {
    for (const mapping of [null, learner, { ...operator, emailVerifiedAt: null }]) {
      expect(evaluateContentAdminDeploymentPreflight({
        hasStoredAdmin: true, configuredOwnerEmail: learner.email, mapping,
      })).toBe("invalid-owner-mapping");
    }
    expect(evaluateContentAdminDeploymentPreflight({
      hasStoredAdmin: true, configuredOwnerEmail: "invalid", mapping: operator,
    })).toBe("invalid-owner-mapping");
    expect(evaluateContentAdminDeploymentPreflight({
      hasStoredAdmin: false, configuredOwnerEmail: undefined, mapping: null,
    })).toBe("no-stored-admin");
    expect(evaluateContentAdminDeploymentPreflight({
      hasStoredAdmin: true, configuredOwnerEmail: " OWNER@EXAMPLE.TEST ", mapping: operator,
    })).toBe("ready");
  });
});

describe("portable user role runtime mapping", () => {
  it("preserves STUDENT and ADMIN", () => {
    expect(parsePortableUserRole("STUDENT")).toEqual({ role: "STUDENT", legacyTeacherDowngraded: false });
    expect(parsePortableUserRole("ADMIN")).toEqual({ role: "ADMIN", legacyTeacherDowngraded: false });
  });

  it("downgrades the legacy role to STUDENT and never maps it to ADMIN", () => {
    expect(parsePortableUserRole("TEACHER")).toEqual({ role: "STUDENT", legacyTeacherDowngraded: true });
  });

  it("rejects unknown roles instead of mapping them to ADMIN", () => {
    expect(() => parsePortableUserRole("SUPER_ADMIN")).toThrow("Vai trò người dùng trong bản sao lưu không hợp lệ.");
  });
});

describe("retired classroom feature runtime policy", () => {
  it.each([null, { role: "STUDENT" }, { role: "ADMIN" }, { ownerEmailMatch: true }])(
    "returns the same non-enumerating decision for %j",
    (principal) => {
      expect(decideClassroomFeatureAccess(principal)).toEqual({
        allowed: false,
        status: 404,
        body: { error: "Không tìm thấy tài nguyên." },
      });
    },
  );
});
