import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { POST } from "../srs/enqueue/route";

const mocks = vi.hoisted(() => ({ user: vi.fn(), origin: vi.fn(), limit: vi.fn(), tracked: vi.fn(), enqueue: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.origin, getOriginErrorMessage: () => "Nguồn yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: mocks.limit, RATE_LIMITS: { VOCABULARY_SYNC: vi.fn() },
}));
vi.mock("@/lib/vocabulary/progress-service", () => ({
  vocabularyItemIsTracked: mocks.tracked, enqueueVocabularyItem: mocks.enqueue, InvalidVocabularyProgress: class extends Error {},
}));

const get = (query: string) => GET(new Request(`http://localhost/api/vocab/lookup?q=${encodeURIComponent(query)}`));
const post = (id: unknown) => POST(new Request("http://localhost/api/vocab/srs/enqueue", {
  method: "POST", body: JSON.stringify({ vocabItemId: id }),
}));

describe("review vocabulary endpoints", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.user.mockResolvedValue(null);
    mocks.origin.mockResolvedValue({ valid: true });
    mocks.limit.mockResolvedValue({ status: "allowed" });
  });

  it("serves exact vocabulary to guests and returns a compact miss without SRS access", async () => {
    const response = await get("“adapt!”");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ matched: true, item: { term: "adapt" }, inUserSrs: false });
    expect(await (await get("not_a_real_vocab_item_____")).json()).toEqual({ matched: false });
    expect(mocks.tracked).not.toHaveBeenCalled();
  });

  it("requires a session and same-origin request to enqueue", async () => {
    expect((await post("adapt")).status).toBe(401);
    mocks.user.mockResolvedValue({ id: "learner" });
    mocks.origin.mockResolvedValueOnce({ valid: false });
    expect((await post("adapt")).status).toBe(403);
    expect((await post({ id: "adapt" })).status).toBe(400);
    expect(mocks.enqueue).not.toHaveBeenCalled();
  });

  it("checks and enqueues against the signed-in account only", async () => {
    mocks.user.mockResolvedValue({ id: "learner" });
    mocks.tracked.mockResolvedValue(true);
    const matched = await (await get("adapt")).json();
    expect(matched.inUserSrs).toBe(true);
    expect(mocks.tracked).toHaveBeenCalledExactlyOnceWith("learner", matched.item.id);
    mocks.enqueue.mockResolvedValueOnce({ alreadyExisted: false }).mockResolvedValueOnce({ alreadyExisted: true });
    expect(await (await post(matched.item.id)).json()).toEqual({ alreadyExisted: false });
    expect(await (await post(matched.item.id)).json()).toEqual({ alreadyExisted: true });
    expect(mocks.enqueue.mock.calls).toEqual([["learner", matched.item.id], ["learner", matched.item.id]]);
  });
});
