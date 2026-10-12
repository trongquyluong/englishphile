import { afterEach, describe, expect, it, vi } from "vitest";
import { CREATE_DIAGNOSTIC_STAGES, createListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("create diagnostic privacy boundary", () => {
  it("rejects unsafe correlation metadata, stage names and arbitrary error properties", () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "private-token");
    const lines: string[] = [];
    const trace = createListeningCreateDiagnostics({ correlationId: "person@example.com", sink: (line) => lines.push(line) });
    const error = Object.assign(new Error("postgres://password@database user-secret"), { name: "account-secret", code: "token-secret", userId: "user-secret" });
    trace.emit("SESSION_CREATION", false, error);
    trace.emit("email-secret" as never, false, error);
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(Object.keys(entry).sort()).toEqual(["correlationId", "errorClass", "stage", "success", "timestamp"]);
    expect(entry.errorClass).toBe("UnknownError");
    expect(entry.correlationId).toMatch(/^[a-f0-9-]{36}$/);
    for (const secret of ["private-token", "person@example.com", "postgres://", "account-secret", "token-secret", "user-secret"]) {
      expect(lines.join()).not.toContain(secret);
    }
  });

  it("emits snapshot provenance classifications with only fixed fields and never a deployment SHA suffix", () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "a".repeat(40));
    const lines: string[] = [];
    const trace = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

    trace.emitSnapshotShaCandidate({
      source: "PLATFORM_GIT_SHA",
      presence: "PRESENT",
      format: "VALID_FORMAT",
      decision: "ACCEPTED",
    });
    trace.emit("SNAPSHOT_SHA", true);

    const [classification, stage] = lines.map((line) => JSON.parse(line));
    expect(classification).toEqual({
      source: "PLATFORM_GIT_SHA",
      presence: "PRESENT",
      format: "VALID_FORMAT",
      decision: "ACCEPTED",
    });
    expect(Object.keys(stage).sort()).toEqual(["correlationId", "stage", "success", "timestamp"]);
    expect(lines.join()).not.toContain("a".repeat(40));
    expect(lines.join()).not.toContain("aaaaaaaa");
  });

  it.each(CREATE_DIAGNOSTIC_STAGES)("emits only the allowed fields for %s and preserves original thrown error", async (stage) => {
    const lines: string[] = [];
    const trace = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });
    const error = Object.assign(new Error("private-value"), { name: "PrismaClientKnownRequestError", code: "P2028" });
    await expect(trace.run(stage, async () => { throw error; })).rejects.toBe(error);
    expect(JSON.parse(lines[0])).toMatchObject({ stage, success: false, errorClass: "PrismaClientKnownRequestError", errorCode: "P2028" });
    expect(lines.join()).not.toContain("private-value");
  });

  it("contains a failed logger and keeps the innermost failing boundary", async () => {
    const trace = createListeningCreateDiagnostics({ sink: () => { throw new Error("log sink unavailable"); } });
    await expect(trace.run("SESSION_CREATION", async () => "unchanged")).resolves.toBe("unchanged");
    const lines: string[] = [];
    const nested = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });
    await expect(nested.run("SNAPSHOT_CONSTRUCTION", () => nested.run("SNAPSHOT_SHA", async () => { throw new Error("private"); }))).rejects.toThrow("private");
    expect(lines.map((line) => JSON.parse(line).stage)).toEqual(["SNAPSHOT_SHA"]);
  });
});
