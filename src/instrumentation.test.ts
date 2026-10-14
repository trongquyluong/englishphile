import { afterEach, describe, expect, it, vi } from "vitest";

import { onRequestError } from "@/instrumentation";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("Listening detail terminal render diagnostic", () => {
  it("records only a fixed terminal reason for the detail render in Preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await onRequestError(
      new Error("private-error account@example.com"),
      { path: "/admin/listening-review/session-secret", method: "GET", headers: { authorization: "token-secret" } },
      { routerKind: "App Router", routePath: "/admin/listening-review/[sessionId]", routeType: "render", revalidateReason: undefined },
    );

    expect(log.mock.calls.map(([line]) => JSON.parse(String(line)))).toEqual([
      expect.objectContaining({ stage: "DETAIL_RSC_RENDER", success: false, reason: "RSC_RENDER_FAILED" }),
    ]);
    expect(Object.keys(JSON.parse(String(log.mock.calls[0][0]))).sort()).toEqual(["correlationSuffix", "reason", "stage", "success"]);
    expect(log.mock.calls.join()).not.toMatch(/private-error|account@example.com|session-secret|token-secret/);
  });

  it("does not record other routes, actions, or Production errors", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const request = { path: "/admin/listening-review/session-secret", method: "POST", headers: {} };
    const detailContext = { routerKind: "App Router" as const, routePath: "/admin/listening-review/[sessionId]", routeType: "action" as const, revalidateReason: undefined };
    await onRequestError(new Error("secret"), request, detailContext);
    await onRequestError(new Error("secret"), request, { ...detailContext, routeType: "render", routePath: "/admin/listening-review" });
    vi.stubEnv("VERCEL_ENV", "production");
    await onRequestError(new Error("secret"), request, { ...detailContext, routeType: "render" });
    expect(log).not.toHaveBeenCalled();
  });

  it("classifies a payload serialization error at the serialization boundary", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await onRequestError(
      new Error("private-error"),
      { path: "/admin/listening-review/session-secret", method: "GET", headers: {} },
      { routerKind: "App Router", routePath: "/admin/listening-review/[sessionId]", routeType: "render", renderSource: "react-server-components-payload", revalidateReason: undefined },
    );
    expect(log.mock.calls.map(([line]) => JSON.parse(String(line)))).toEqual([
      expect.objectContaining({ stage: "DETAIL_RSC_SERIALIZATION", success: false, reason: "RSC_SERIALIZATION_FAILED" }),
    ]);
  });
});
