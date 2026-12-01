import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), findAssignments: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  SESSION_COOKIE: "englishphile_session",
  getUserFromSessionCookie: mocks.getUser,
  isContentAdminUser: (user: { role?: string } | null) => user?.role === "ADMIN",
}));
vi.mock("@/lib/prisma", () => ({ prisma: { listeningReviewAssignment: { findMany: mocks.findAssignments } } }));

const proxyFile = resolve(process.cwd(), "src/proxy.ts");
const audioPath = "/media/listening/phase2-listening-pilot-001/example-v1.mp3";

async function loadProxy() {
  // The proxy is the server boundary, not a source-tree existence guarantee.
  expect(existsSync(proxyFile), "Listening media proxy must be present").toBe(true);
  return import(/* @vite-ignore */ proxyFile) as Promise<{
    proxy: (request: NextRequest) => Promise<Response>;
    config: { matcher: string[] };
  }>;
}

afterEach(() => vi.unstubAllEnvs());

describe("Listening static-media boundary", () => {
  it("intercepts only Listening media and denies it by default without caching", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "");
    const { proxy, config } = await loadProxy();
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: audioPath })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/admin/listening-review" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: "/media/other/example.mp3" })).toBe(false);
    const response = await proxy(new NextRequest(`http://localhost${audioPath}`));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("permits media only when the learner flag is explicitly enabled", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const { proxy } = await loadProxy();
    expect((await proxy(new NextRequest(`http://localhost${audioPath}`))).headers.get("x-middleware-next")).toBe("1");
  });

  it("denies anonymous Preview media access even when the review workflow is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    const { proxy } = await loadProxy();
    mocks.getUser.mockResolvedValueOnce(null);
    expect((await proxy(new NextRequest(`http://localhost${audioPath}`))).status).toBe(404);
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await proxy(new NextRequest(`http://localhost${audioPath}`))).status).toBe(404);
  });

  it("permits an authenticated assigned admin reviewer only for audio in their session snapshot", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    mocks.getUser.mockResolvedValue({ id: "synthetic-reviewer", role: "ADMIN" });
    mocks.findAssignments.mockResolvedValue([{ session: { snapshotJson: { questions: [{ assetRef: audioPath }] } } }]);
    const { proxy } = await loadProxy();
    const request = new NextRequest(`http://localhost${audioPath}`, { headers: { cookie: "englishphile_session=synthetic" } });
    const allowed = await proxy(request);
    expect(allowed.headers.get("x-middleware-next")).toBe("1");
    expect(allowed.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.getUser).toHaveBeenCalledWith("synthetic");
    expect(mocks.findAssignments).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        reviewerUserId: "synthetic-reviewer",
        role: { in: ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"] },
        session: { state: { in: ["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF", "FINALIZED"] } },
      }),
    }));
    mocks.findAssignments.mockResolvedValueOnce([]);
    expect((await proxy(request)).status).toBe(404);
    mocks.findAssignments.mockResolvedValueOnce([{ session: { snapshotJson: { questions: [{ assetRef: "/media/listening/other.mp3" }] } } }]);
    expect((await proxy(request)).status).toBe(404);
    mocks.findAssignments.mockRejectedValueOnce(new Error("synthetic failure"));
    expect((await proxy(request)).status).toBe(404);
  });

  it("denies a signed-in learner without querying assignments", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    mocks.getUser.mockResolvedValueOnce({ id: "synthetic-learner", role: "STUDENT" });
    mocks.findAssignments.mockClear();
    const { proxy } = await loadProxy();
    expect((await proxy(new NextRequest(`http://localhost${audioPath}`))).status).toBe(404);
    expect(mocks.findAssignments).not.toHaveBeenCalled();
  });
});
