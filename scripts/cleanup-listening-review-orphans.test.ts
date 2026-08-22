import { describe, expect, it, vi } from "vitest";

import {
  calendarMonthsAgo,
  parseListeningReviewRetentionArgs,
  runListeningReviewRetentionDryRun,
  selectListeningReviewRetentionCandidates,
  type ListeningReviewRetentionRecord,
} from "./cleanup-listening-review-orphans";

const now = new Date("2028-03-31T12:00:00.000Z");

function record(overrides: Partial<ListeningReviewRetentionRecord> = {}): ListeningReviewRetentionRecord {
  return {
    id: "evidence-b",
    kind: "EVIDENCE_REF",
    sessionState: "FINALIZED",
    retentionStatus: "ACTIVE",
    createdAt: new Date("2027-03-31T12:00:00.000Z"),
    verifiedAt: new Date("2027-03-31T12:00:00.000Z"),
    terminalAt: new Date("2027-03-31T12:00:00.000Z"),
    hasSubmittedEvidence: true,
    ...overrides,
  };
}

describe("Listening review retention dry-run", () => {
  it("accepts only the explicit dry-run flag and has no destructive command mode", () => {
    expect(parseListeningReviewRetentionArgs([])).toEqual({ mode: "DRY_RUN" });
    expect(parseListeningReviewRetentionArgs(["--dry-run"])).toEqual({ mode: "DRY_RUN" });
    expect(() => parseListeningReviewRetentionArgs(["--delete"])).toThrow("Không thể lập báo cáo lưu giữ Listening.");
  });

  it("selects unbound uploads only at the exact 24-hour boundary and never active submitted evidence", () => {
    const candidates = selectListeningReviewRetentionCandidates([
      record({ id: "orphan-after", kind: "UNBOUND_UPLOAD", sessionState: "IN_REVIEW", hasSubmittedEvidence: false, createdAt: new Date(now.valueOf() - 24 * 60 * 60 * 1000 - 1), verifiedAt: null, terminalAt: null }),
      record({ id: "orphan-exact", kind: "UNBOUND_UPLOAD", sessionState: "IN_REVIEW", hasSubmittedEvidence: false, createdAt: new Date(now.valueOf() - 24 * 60 * 60 * 1000), verifiedAt: null, terminalAt: null }),
      record({ id: "orphan-before", kind: "UNBOUND_UPLOAD", sessionState: "IN_REVIEW", hasSubmittedEvidence: false, createdAt: new Date(now.valueOf() - 24 * 60 * 60 * 1000 + 1), verifiedAt: null, terminalAt: null }),
      record({ id: "active-submitted", sessionState: "IN_REVIEW", terminalAt: null }),
    ], now);

    expect(candidates.orphanUploadIds).toEqual(["orphan-after", "orphan-exact"]);
    expect(candidates.terminalEvidenceIds).not.toContain("active-submitted");
  });

  it.each([
    ["leap day", new Date("2025-02-28T08:00:00.000Z"), new Date("2024-02-28T08:00:00.000Z")],
    ["February", new Date("2025-02-28T08:00:00.000Z"), new Date("2024-02-28T08:00:00.000Z")],
    ["30-day month", new Date("2025-04-30T08:00:00.000Z"), new Date("2024-04-30T08:00:00.000Z")],
    ["31-day month", new Date("2025-03-31T08:00:00.000Z"), new Date("2024-03-31T08:00:00.000Z")],
  ] as const)("clamps the twelve-month cutoff for %s", (_name, reference, expected) => {
    expect(calendarMonthsAgo(reference, 12)).toEqual(expected);
    const cutoff = calendarMonthsAgo(reference, 12);
    const selected = selectListeningReviewRetentionCandidates([
      record({ id: "before", terminalAt: new Date(cutoff.valueOf() - 1), verifiedAt: new Date(cutoff.valueOf() - 1) }),
      record({ id: "exact", terminalAt: cutoff, verifiedAt: cutoff }),
      record({ id: "after", terminalAt: new Date(cutoff.valueOf() + 1), verifiedAt: new Date(cutoff.valueOf() + 1) }),
    ], reference);
    expect(selected.terminalEvidenceIds).toEqual(["before", "exact"]);
  });

  it("uses the later verification or terminal instant, sorts bounded IDs, and never invokes deletion", async () => {
    const deleteObject = vi.fn();
    const stdout: string[] = [];
    await runListeningReviewRetentionDryRun({
      now,
      loadCandidates: async () => [
        record({ id: "z-last" }),
        record({ id: "a-first" }),
        record({ id: "later-verification", terminalAt: new Date("2027-03-01T12:00:00.000Z"), verifiedAt: new Date("2027-03-31T12:00:00.001Z") }),
      ],
      store: { delete: deleteObject },
      stdout: { write: (text) => { stdout.push(String(text)); return true; } },
    });

    const output = stdout.join("");
    expect(output).toContain("mode=DRY_RUN");
    expect(output).toContain("terminalEvidenceIds=a-first,z-last");
    expect(output).not.toMatch(/path|url|token|private/i);
    expect(deleteObject).not.toHaveBeenCalled();
  });
});
