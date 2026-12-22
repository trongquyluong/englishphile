import { beforeEach, describe, expect, it, vi } from "vitest";
import { vocabularyOwnerHeader } from "@/lib/vocabulary/sync";
import { GET } from "./route";
import { GET as summary } from "./summary/route";
import { POST as sync } from "./sync/route";

const mocks = vi.hoisted(() => ({
  session: vi.fn(), origin: vi.fn(), progress: vi.fn(), summary: vi.fn(), sync: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.session }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.origin, getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/vocabulary/progress-service", () => ({
  getUserVocabularyProgress: mocks.progress, getUserVocabularySummary: mocks.summary, syncUserVocabularyProgress: mocks.sync,
}));

const baseUrl = "http://localhost/api/vocabulary/progress";
const entry = { itemId: "sample-1", stage: 4, dueAt: 100, attempts: 5 };
const numbers = { dueCount: 1, totalTracked: 1, masteredCount: 1 };
const post = (body: unknown, owner?: string) => new Request(`${baseUrl}/sync`, {
  method: "POST", body: JSON.stringify(body), headers: owner ? { [vocabularyOwnerHeader]: owner } : {},
});

describe("vocabulary progress routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ id: "learner" });
    mocks.origin.mockResolvedValue({ valid: true });
    mocks.progress.mockResolvedValue({ progress: {}, ...numbers });
    mocks.summary.mockResolvedValue(numbers);
    mocks.sync.mockResolvedValue({ synced: 1, dueCount: 1 });
  });

  it("requires a session on each endpoint and rejects writes from a stale account tab", async () => {
    mocks.session.mockResolvedValue(null);
    expect((await GET(new Request(baseUrl))).status).toBe(401);
    expect((await summary(new Request(`${baseUrl}/summary`))).status).toBe(401);
    expect((await sync(post({ entries: [entry] }))).status).toBe(401);
    mocks.session.mockResolvedValue({ id: "another-account" });
    expect((await sync(post({ entries: [entry] }, "learner"))).status).toBe(401);
    expect(mocks.sync).not.toHaveBeenCalled();
  });

  it("only returns the current user's progress or counts, with private caching", async () => {
    const response = await GET(new Request(`${baseUrl}?userId=another-user`));
    expect(await response.json()).toEqual({ progress: {}, ...numbers });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.progress).toHaveBeenCalledExactlyOnceWith("learner");
    expect(await (await summary(new Request(`${baseUrl}/summary`))).json()).toEqual(numbers);
    expect(mocks.summary).toHaveBeenCalledExactlyOnceWith("learner");
  });

  it("validates the origin and payload before syncing the current account", async () => {
    mocks.origin.mockResolvedValueOnce({ valid: false });
    expect((await sync(post({ entries: [entry] }))).status).toBe(403);
    expect((await sync(post({ entries: [entry], userId: "other" }))).status).toBe(400);
    expect((await sync(post({ entries: [entry, entry] }))).status).toBe(400);
    expect((await sync(new Request(`${baseUrl}/sync`, { method: "POST", body: "{wrong json}" }))).status).toBe(400);
    expect(mocks.sync).not.toHaveBeenCalled();
    expect(await (await sync(post({ entries: [entry] }, "learner"))).json()).toEqual({ synced: 1, dueCount: 1 });
    expect(mocks.sync).toHaveBeenCalledExactlyOnceWith("learner", [entry]);
  });
});
