import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const path = resolve(process.cwd(), "docs/PHASE_2_LISTENING_HUMAN_REVIEW.md");
const bytes = readFileSync(path);
const text = bytes.toString("utf8").replace(/\r\n/g, "\n");

describe("PR21B human-review report", () => {
  it("records the remaining human-gated blocker without unlocking PR22", () => {
    const outcomes = ["FINALIZED_PASS", "NEEDS_CHANGES", "BLOCKED"].filter(
      (value) => text.includes(`Outcome: \`${value}\``),
    );

    expect(outcomes).toEqual(["BLOCKED"]);
    expect(text).toContain("Category: `BLOCKED_OTHER`");
    expect(text).toContain("The mandatory human gates—distinct Preview-account registration and the physical-device/continuous review session—remain incomplete.");
    expect(text).toContain("PR22 remains separately authorized and blocked");
    expect(text).not.toContain("BLOCKED_PROVIDER");
    expect(text).not.toContain("provider-isolation");
  });

  it("does not make unobserved review or release claims", () => {
    expect(text).toContain("No human-review, account, question, coverage, registry, or retention result is claimed.");
    expect(text).not.toMatch(/Question decisions: `8\/8 PASS`|Delivery coverage: `19\/19`/);
    expect(text).not.toMatch(/Production ready|release ready|publication approved/i);
  });

  it("forbids secrets and personal or provider identifiers", () => {
    expect(text).not.toMatch(/DATABASE_URL|DIRECT_URL|BLOB_READ_WRITE_TOKEN|SESSION_SECRET|passwordHash/i);
    expect(text).not.toMatch(/postgres(?:ql)?:\/\/|https:\/\/[^\s`]*\.blob\.vercel-storage\.com/i);
    expect(text).not.toMatch(/reviewer email|real name|user id|deployment id|database host/i);
  });

  it("keeps encoding clean", () => {
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false);
    expect(text).not.toContain("\r");
    expect(text.endsWith("\n")).toBe(true);
  });
});
