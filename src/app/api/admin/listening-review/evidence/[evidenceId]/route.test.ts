import { beforeEach, describe, expect, it, vi } from "vitest";

const boundaries = vi.hoisted(() => ({
  feature: vi.fn(),
  authorization: vi.fn(),
  openAuthorizedEvidence: vi.fn(),
}));

vi.mock("@/lib/listening-review/feature", () => ({ requireListeningReviewFeature: boundaries.feature }));
vi.mock("@/lib/auth/content-admin-api", () => ({ requireContentAdminApi: boundaries.authorization }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/listening-review/evidence-store.vercel", () => ({ createVercelPrivateEvidenceStore: () => ({}) }));
vi.mock("@/lib/listening-review/evidence-service", () => ({
  ListeningEvidenceService: class { openAuthorizedEvidence = boundaries.openAuthorizedEvidence; },
}));

import { GET } from "@/app/api/admin/listening-review/evidence/[evidenceId]/route";

function context(evidenceId = "evidence-1") { return { params: Promise.resolve({ evidenceId }) }; }
function stream() { return new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array([1, 2])); controller.close(); } }); }

describe("Listening evidence download route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({ authorized: true, user: { id: "admin-1", email: "admin@example.test", role: "ADMIN" } });
    boundaries.openAuthorizedEvidence.mockResolvedValue(null);
  });

  it("returns generic indistinguishable not-found responses for missing and foreign evidence", async () => {
    const missing = await GET(new Request("http://integration.invalid"), context("missing"));
    const foreign = await GET(new Request("http://integration.invalid"), context("foreign"));
    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(await missing.json()).toEqual(await foreign.json());
    expect(boundaries.openAuthorizedEvidence).toHaveBeenNthCalledWith(1, { actorUserId: "admin-1", evidenceId: "missing" });
  });

  it.each(["disabled", "production"])("hides %s review evidence before authorization or private lookup", async (reason) => {
    boundaries.feature.mockImplementation(() => { throw new Error(reason); });
    const unavailable = await GET(new Request("http://integration.invalid"), context());
    expect(unavailable.status).toBe(404);
    const text = await unavailable.text();
    expect(JSON.parse(text)).toEqual({ error: "Không tìm thấy tài nguyên." });
    expect(text).not.toContain(reason);
    expect(boundaries.authorization).not.toHaveBeenCalled();
    expect(boundaries.openAuthorizedEvidence).not.toHaveBeenCalled();
  });

  it("does not expose a private lookup before admin authorization", async () => {
    boundaries.feature.mockImplementation(() => undefined);
    boundaries.authorization.mockResolvedValue({ authorized: false, response: new Response(null, { status: 401 }) });
    const denied = await GET(new Request("http://integration.invalid"), context());
    expect(denied.status).toBe(401);
    expect(await denied.json()).toEqual({ error: "Không có quyền truy cập." });
    expect(boundaries.openAuthorizedEvidence).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", "inline; filename=\"listening-review-evidence.png\""],
    ["text/plain", "attachment; filename=\"listening-review-evidence.txt\""],
    ["application/json", "attachment; filename=\"listening-review-evidence.json\""],
    ["video/mp4", "attachment; filename=\"listening-review-evidence.mp4\""],
  ] as const)("serves verified %s with fixed private headers and a server filename", async (mimeType, disposition) => {
    boundaries.openAuthorizedEvidence.mockResolvedValue({ stream: stream(), mimeType, byteLength: 2 });

    const response = await GET(new Request("http://integration.invalid"), context("foreign-client-name"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
    expect(response.headers.get("content-disposition")).toBe(disposition);
    expect(response.headers.get("content-disposition")).not.toContain("foreign-client-name");
  });

  it("does not disclose private service failures", async () => {
    boundaries.openAuthorizedEvidence.mockRejectedValue(new Error("RAW_PRIVATE_EVIDENCE_SENTINEL"));
    const response = await GET(new Request("http://integration.invalid"), context());
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("RAW_PRIVATE_EVIDENCE_SENTINEL");
  });
});
