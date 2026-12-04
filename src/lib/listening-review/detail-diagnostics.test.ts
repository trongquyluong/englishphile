import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DETAIL_DIAGNOSTIC_STAGES,
  createListeningDetailDiagnostics,
} from "@/lib/listening-review/detail-diagnostics";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Listening detail diagnostics privacy boundary", () => {
  it("emits only the approved stage, generated suffix, success, and fixed failure reason", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const lines: string[] = [];
    const trace = createListeningDetailDiagnostics({ sink: (line) => lines.push(line) });
    const secret = Object.assign(new Error("secret-error account@example.com"), { code: "secret-code" });

    for (const stage of DETAIL_DIAGNOSTIC_STAGES) trace.success(stage);
    await expect(trace.run("DETAIL_DRAFT_SESSION_LOOKUP", "SESSION_READ_FAILED", async () => {
      throw secret;
    })).rejects.toBe(secret);
    trace.failure("DETAIL_DRAFT_SESSION_LOOKUP", "secret-reason" as never);
    trace.success("secret-stage" as never);

    const entries = lines.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(entries.map((entry) => entry.stage)).toEqual([...DETAIL_DIAGNOSTIC_STAGES, "DETAIL_DRAFT_SESSION_LOOKUP"]);
    expect(entries.slice(0, -1).every((entry) => entry.success === true && Object.keys(entry).sort().join() === "correlationSuffix,stage,success")).toBe(true);
    expect(entries.at(-1)).toMatchObject({ stage: "DETAIL_DRAFT_SESSION_LOOKUP", success: false, reason: "SESSION_READ_FAILED" });
    expect(Object.keys(entries.at(-1) ?? {}).sort()).toEqual(["correlationSuffix", "reason", "stage", "success"]);
    expect(new Set(entries.map((entry) => entry.correlationSuffix)).size).toBe(1);
    expect(String(entries[0].correlationSuffix)).toMatch(/^[a-f0-9]{16}$/);
    expect(lines.join()).not.toMatch(/secret-error|account@example.com|secret-code|secret-reason/);
  });

  it("never logs outside server-side Preview and never derives a suffix from inputs", () => {
    const lines: string[] = [];
    vi.stubEnv("VERCEL_ENV", "production");
    createListeningDetailDiagnostics({ sink: (line) => lines.push(line) }).success("DETAIL_ROUTE_PARAMETER");
    vi.stubEnv("VERCEL_ENV", "development");
    createListeningDetailDiagnostics({ sink: (line) => lines.push(line) }).success("DETAIL_ROUTE_PARAMETER");
    expect(lines).toEqual([]);

    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "sensitive-build-value");
    const trace = createListeningDetailDiagnostics({ sink: (line) => lines.push(line) });
    trace.success("DETAIL_ROUTE_PARAMETER");
    const entry = JSON.parse(lines[0]) as Record<string, unknown>;
    expect(entry.correlationSuffix).toMatch(/^[a-f0-9]{16}$/);
    expect(lines[0]).not.toContain("sensitive-build-value");
    expect(lines[0]).not.toContain("session-secret");

    vi.stubGlobal("window", {});
    createListeningDetailDiagnostics({ sink: (line) => lines.push(line) }).success("DETAIL_ROUTE_PARAMETER");
    expect(lines).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it.each([
    ["DETAIL_ROUTE_PARAMETER", "ROUTE_PARAMETER_FAILED"],
    ["DETAIL_ADMIN_AUTHORIZATION", "FEATURE_UNAVAILABLE"],
    ["DETAIL_ADMIN_AUTHORIZATION", "ADMIN_AUTHORIZATION_FAILED"],
    ["DETAIL_DRAFT_SESSION_LOOKUP", "CANONICAL_SOURCE_READ_FAILED"],
    ["DETAIL_DRAFT_SESSION_LOOKUP", "SESSION_READ_FAILED"],
    ["DETAIL_DRAFT_SESSION_LOOKUP", "SESSION_INVALID"],
    ["DETAIL_SNAPSHOT_REVIEWER_STATE", "SNAPSHOT_REVIEWER_STATE_FAILED"],
    ["DETAIL_VIEW_MODEL", "VIEW_MODEL_FAILED"],
    ["DETAIL_RSC_SERIALIZATION", "RSC_PROPS_FAILED"],
    ["DETAIL_RSC_SERIALIZATION", "RSC_SERIALIZATION_FAILED"],
    ["DETAIL_RSC_RENDER", "RSC_RENDER_FAILED"],
  ] as const)("maps %s failure to only the fixed %s reason", async (stage, reason) => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const lines: string[] = [];
    const trace = createListeningDetailDiagnostics({ sink: (line) => lines.push(line) });
    const failure = new Error("private-error");
    await expect(trace.run(stage, reason, async () => { throw failure; })).rejects.toBe(failure);
    trace.failure(stage, "WRONG_STAGE_SECRET" as never);
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0])).toMatchObject({ stage, success: false, reason });
    expect(lines[0]).not.toContain("private-error");
  });

  it("keeps a failing log sink observational", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const trace = createListeningDetailDiagnostics({ sink: () => { throw new Error("sink-secret"); } });
    await expect(trace.run("DETAIL_ROUTE_PARAMETER", "ROUTE_PARAMETER_FAILED", async () => "unchanged"))
      .resolves.toBe("unchanged");
  });

  it.each(["production", "preview"])("keeps %s trace initialization inert when random UUID generation throws", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment);
    const lines: string[] = [];
    const randomUUID = vi.fn((): string => { throw new Error("uuid-secret"); });
    vi.stubGlobal("crypto", { randomUUID });

    const trace = createListeningDetailDiagnostics({ sink: (line) => lines.push(line) });
    trace.success("DETAIL_ROUTE_PARAMETER");
    await expect(trace.run("DETAIL_ADMIN_AUTHORIZATION", "ADMIN_AUTHORIZATION_FAILED", async () => "unchanged"))
      .resolves.toBe("unchanged");
    const original = new Error("original-error");
    await expect(trace.run("DETAIL_ROUTE_PARAMETER", "ROUTE_PARAMETER_FAILED", async () => { throw original; }))
      .rejects.toBe(original);

    expect(randomUUID).toHaveBeenCalledTimes(environment === "preview" ? 1 : 0);
    expect(lines).toEqual([]);
  });

  it("keeps the trace inert when Preview gate resolution throws", () => {
    const lines: string[] = [];
    const realProcess = process;
    const gateError = new Error("gate-secret");
    vi.stubGlobal("process", {
      env: new Proxy({}, { get: () => { throw gateError; } }),
    });
    let trace: ReturnType<typeof createListeningDetailDiagnostics> | undefined;
    let thrown: unknown;
    try {
      trace = createListeningDetailDiagnostics({ sink: (line) => lines.push(line) });
    } catch (error) {
      thrown = error;
    } finally {
      vi.stubGlobal("process", realProcess);
    }

    expect(thrown).toBeUndefined();
    trace?.success("DETAIL_ROUTE_PARAMETER");
    expect(lines).toEqual([]);
  });
});
