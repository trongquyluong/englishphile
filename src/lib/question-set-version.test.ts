import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { questionSetVersion } from "./question-set-version";

describe("question revision fingerprint", () => {
  it("is stable across ordering and changes when a revision changes without changing its ID", () => {
    const first = { id: "q1", updatedAt: new Date("2026-01-01T00:00:00.000Z") };
    const second = { id: "q2", updatedAt: new Date("2026-01-01T00:00:00.000Z") };
    const version = questionSetVersion([first, second], "synthetic-test-key");
    expect(version).toMatch(/^[a-f0-9]{64}$/);
    expect(questionSetVersion([second, first], "synthetic-test-key")).toBe(version);
    expect(questionSetVersion([{ ...first, updatedAt: new Date("2026-01-02T00:00:00.000Z") }, second], "synthetic-test-key")).not.toBe(version);
    expect(version).not.toContain(first.id);
    expect(version).not.toContain(first.updatedAt.toISOString());
  });

  it("uses the server key and a domain-separated HMAC for the opaque revision", () => {
    const key = "synthetic-test-key";
    const questions = [{ id: "q1", updatedAt: new Date("2026-01-01T00:00:00.000Z") }];
    const expected = createHmac("sha256", key)
      .update("englishphile:question-revision:v1\0")
      .update(JSON.stringify([["q1", "2026-01-01T00:00:00.000Z"]]))
      .digest("hex");
    expect(questionSetVersion(questions, key)).toBe(expected);
  });
});
