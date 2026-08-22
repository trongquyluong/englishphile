import { beforeEach, describe, expect, it, vi } from "vitest";

const boundaries = vi.hoisted(() => ({ feature: vi.fn(), authorization: vi.fn(), exportRegistry: vi.fn() }));

vi.mock("@/lib/listening-review/feature", () => ({ requireListeningReviewFeature: boundaries.feature }));
vi.mock("@/lib/auth/content-admin-api", () => ({ requireContentAdminApi: boundaries.authorization }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/listening-review/service", () => ({
  ListeningReviewService: class { exportRegistry = boundaries.exportRegistry; },
}));

import { GET } from "@/app/api/admin/listening-review/registry/[sessionId]/route";

function context(sessionId = "session-1") { return { params: Promise.resolve({ sessionId }) }; }

describe("Listening review registry route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({ authorized: true, user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" } });
    boundaries.exportRegistry.mockResolvedValue({ bytes: new TextEncoder().encode("{\"schemaVersion\":1}\n"), sha256: "a".repeat(64) });
  });

  it("returns only canonical finalized registry bytes with deterministic private headers", async () => {
    const response = await GET(new Request("http://integration.invalid"), context());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("{\"schemaVersion\":1}\n");
    expect(boundaries.exportRegistry).toHaveBeenCalledWith({ actorUserId: "admin-1", sessionId: "session-1" });
  });

  it.each(["disabled", "production"])("hides %s registry before authorization or export", async (reason) => {
    boundaries.feature.mockImplementation(() => { throw new Error(reason); });
    const unavailable = await GET(new Request("http://integration.invalid"), context());
    expect(unavailable.status).toBe(404);
    const text = await unavailable.text();
    expect(JSON.parse(text)).toEqual({ error: "Không tìm thấy tài nguyên." });
    expect(text).not.toContain(reason);
    expect(boundaries.authorization).not.toHaveBeenCalled();
    expect(boundaries.exportRegistry).not.toHaveBeenCalled();
  });

  it("runs admin authorization before requesting a registry", async () => {
    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({ authorized: false, response: new Response(null, { status: 403 }) });
    const denied = await GET(new Request("http://integration.invalid"), context());
    expect(denied.status).toBe(403);
    expect(await denied.json()).toEqual({ error: "Không có quyền truy cập." });
    expect(boundaries.exportRegistry).not.toHaveBeenCalled();
  });

  it("does not disclose private session/provider values for stale, missing, or failed registry exports", async () => {
    boundaries.exportRegistry.mockRejectedValue(new Error("RAW_PRIVATE_REGISTRY_SENTINEL"));
    const response = await GET(new Request("http://integration.invalid"), context("foreign-session"));
    expect(response.status).toBe(404);
    const body = await response.text();
    expect(body).not.toContain("RAW_PRIVATE_REGISTRY_SENTINEL");
    expect(body).not.toContain("foreign-session");
  });
});
