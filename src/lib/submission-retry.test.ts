import { describe, expect, it } from "vitest";
import {
  SUBMISSION_RETRY_POLICY,
  computeRetryBackoffMs,
  isSerializationFailureError,
  isSubmissionPrimaryKeyConflict,
  isUniqueConstraintError,
  isUserProblemStatusUniqueConflict,
} from "@/lib/submission-retry";

describe("submission retry classification and backoff", () => {
  it("identifies P2034 serialization failures only", () => {
    expect(isSerializationFailureError({ code: "P2034" })).toBe(true);
    expect(isSerializationFailureError({ code: "P2002" })).toBe(false);
    expect(isSerializationFailureError(new Error("generic"))).toBe(false);
    expect(isSerializationFailureError(null)).toBe(false);
  });

  it("distinguishes Submission primary key P2002 from UserProblemStatus and other P2002 errors", () => {
    expect(isUniqueConstraintError({ code: "P2002" })).toBe(true);

    // Matching Submission PK conflicts
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "Submission", target: ["id"] } })).toBe(true);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { target: ["id"] } })).toBe(true);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { target: "Submission_pkey" } })).toBe(true);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "Submission", constraint: { fields: ["id"] } } })).toBe(true);

    // Non-Submission or missing-meta P2002 must fail closed
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002" })).toBe(false);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "UserProblemStatus", target: ["userId", "problemId"] } })).toBe(false);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "UserProblemStatus", target: ["id"] } })).toBe(false);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "Submission", target: ["userId", "problemId"] } })).toBe(false);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2002", meta: { modelName: "User", target: ["email"] } })).toBe(false);
    expect(isSubmissionPrimaryKeyConflict({ code: "P2034", meta: { modelName: "Submission", target: ["id"] } })).toBe(false);

    // UserProblemStatus unique conflict classification
    expect(isUserProblemStatusUniqueConflict({ code: "P2002", meta: { modelName: "UserProblemStatus", target: ["userId", "problemId"] } })).toBe(true);
    expect(isUserProblemStatusUniqueConflict({ code: "P2002", meta: { target: "UserProblemStatus_userId_problemId_key" } })).toBe(true);
    expect(isUserProblemStatusUniqueConflict({ code: "P2002", meta: { modelName: "Submission", target: ["id"] } })).toBe(false);
    expect(isUserProblemStatusUniqueConflict({ code: "P2002", meta: { modelName: "User", target: ["email"] } })).toBe(false);
    expect(isUserProblemStatusUniqueConflict({ code: "P2002" })).toBe(false);
  });

  it("computes bounded jittered retry delays within remaining time budget", () => {
    expect(computeRetryBackoffMs(0, 0)).toBe(0);
    expect(computeRetryBackoffMs(0, -10)).toBe(0);

    const minFirst = computeRetryBackoffMs(0, 1_000, { random: () => 0 });
    const maxFirst = computeRetryBackoffMs(0, 1_000, { random: () => 0.9999 });
    expect(minFirst).toBe(1);
    expect(maxFirst).toBe(SUBMISSION_RETRY_POLICY.baseDelayMs);

    const maxLater = computeRetryBackoffMs(10, 1_000, { random: () => 0.9999 });
    expect(maxLater).toBe(SUBMISSION_RETRY_POLICY.maxDelayMs);

    // Clamped to remaining budget
    expect(computeRetryBackoffMs(4, 12, { random: () => 0.9999 })).toBe(12);
  });
});
