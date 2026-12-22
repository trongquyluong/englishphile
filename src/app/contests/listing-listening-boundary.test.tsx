import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), findMany: vi.fn(), transaction: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: vi.fn(), useSearchParams: () => null }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/prisma", () => ({ prisma: { contest: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));
import ContestsPage from "@/app/contests/page";

const safe = {
  id: "safe", slug: "safe", title: "Safe contest", contestType: "PAST_EXAM", status: "LIVE", visibility: "PUBLIC",
  startsAt: null, endsAt: null, durationMinutes: null, description: null, _count: { problems: 0 }, attempts: [], problems: [], sections: [],
};
const hidden = { ...safe, id: "hidden", slug: "hidden", title: "Hidden Listening contest", sections: [{ skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [] }] };

describe("contest discovery Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.findMany.mockResolvedValue([safe]);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ contest: { findMany: mocks.findMany } }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
  it("does not disclose any Listening contest when disabled", async () => {
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));
    expect(html).toContain("Safe contest");
    expect(html).not.toContain("Hidden Listening contest");
  });
  it("preserves Listening contests when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.findMany.mockResolvedValue([safe, hidden]);
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));
    expect(html).toContain("Hidden Listening contest");
  });
});
