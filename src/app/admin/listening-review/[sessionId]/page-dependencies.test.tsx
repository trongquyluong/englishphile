import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const boundary = vi.hoisted(() => ({
  events: [] as string[],
  requireAdmin: vi.fn(),
  getView: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("node:module", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:module")>();
  return {
    ...original,
    createRequire: (filename: string | URL) => {
      const require = original.createRequire(filename);
      return (id: string) => {
        if (id === "sharp") {
          boundary.events.push("native-load");
          throw new Error("Native evidence dependency evaluated during detail render");
        }
        return require(id);
      };
    },
  };
});
vi.mock("@/lib/auth/session", () => ({ requireAdmin: boundary.requireAdmin }));
vi.mock("@/lib/listening-review/view", () => ({ getListeningReviewSessionView: boundary.getView }));
// The client desk is an RSC leaf; render the actual server page without evaluating client actions.
vi.mock("@/components/admin/listening-review/ListeningReviewDesk", () => ({ ListeningReviewDesk: () => null }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
  vi.stubEnv("OWNER_EMAIL", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
  boundary.events.length = 0;
  boundary.requireAdmin.mockImplementation(async () => {
    boundary.events.push("admin");
    return { id: "synthetic-admin", role: "ADMIN" };
  });
  boundary.getView.mockResolvedValue({
    kind: "SUMMARY_ONLY", sessionId: "synthetic-session", state: "DRAFT", version: 1, canManageLifecycle: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Listening detail page evidence dependency boundary", () => {
  it("renders the server page without evaluating native evidence dependencies", async () => {
    const pageModule = await import("@/app/admin/listening-review/[sessionId]/page");
    const page = await pageModule.default({
      params: Promise.resolve({ sessionId: "synthetic-session" }),
      searchParams: Promise.resolve({}),
    });

    expect(renderToStaticMarkup(page).includes("Phiên duyệt bằng chứng")).toBe(true);
    expect(boundary.events).toEqual(["admin"]);
    expect(boundary.getView).toHaveBeenCalledTimes(1);
  });
});
