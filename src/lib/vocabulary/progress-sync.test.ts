import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readProgress } from "./model";
import { getProgressSnapshot, saveReview, writeProgress } from "./progress-store";
import { createVocabularyProgressSync } from "./progress-sync";

const owner = "test-learner";
const oldReview = { dueAt: 100, attempts: 2, stage: 1 };
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

describe("vocabulary progress on the device", () => {
  let fetcher: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    const map = new Map<string, string>();
    vi.stubGlobal("window", Object.assign(new EventTarget(), {
      localStorage: {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => map.set(key, value),
      },
      setTimeout: windowlessSetTimeout,
      clearTimeout: windowlessClearTimeout,
    }));
    fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("merges the guest history into one account and uploads only its delta", async () => {
    writeProgress({ "local-word": oldReview });
    fetcher.mockResolvedValueOnce(response({ progress: { "remote-word": { ...oldReview, attempts: 7 } }, dueCount: 1 }));
    fetcher.mockResolvedValueOnce(response({ synced: 1, dueCount: 2 }));
    const client = createVocabularyProgressSync(owner);
    await client.reconcile();
    await client.flush();
    expect(readProgress(getProgressSnapshot(owner))).toEqual({
      "local-word": oldReview, "remote-word": { ...oldReview, attempts: 7 },
    });
    expect(readProgress(getProgressSnapshot())).toEqual({ "local-word": oldReview });
    const [url, options] = fetcher.mock.calls[1];
    expect(url).toBe("/api/vocabulary/progress/sync");
    expect(JSON.parse(options.body)).toEqual({ entries: [{ itemId: "local-word", ...oldReview }] });
    client.dispose();
    fetcher.mockResolvedValueOnce(response({ progress: {}, dueCount: 0 }));
    const other = createVocabularyProgressSync("other-learner");
    await other.reconcile();
    expect(readProgress(getProgressSnapshot("other-learner"))).toEqual({});
    expect(fetcher).toHaveBeenCalledTimes(3);
    other.dispose();
  });

  it("writes reviews immediately and debounces them to the latest progress", async () => {
    fetcher.mockResolvedValue(response({ synced: 1, dueCount: 0 }));
    const client = createVocabularyProgressSync(owner);
    client.enqueue(saveReview("review-word", "recalled", owner));
    client.enqueue(saveReview("review-word", "recalled", owner));
    expect(readProgress(getProgressSnapshot(owner))["review-word"].attempts).toBe(2);
    await vi.advanceTimersByTimeAsync(799);
    expect(fetcher).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).entries).toMatchObject([{ attempts: 2 }]);
    client.dispose();
  });

  it("flushes on exit with keepalive and retains local progress if the session expires", async () => {
    fetcher.mockResolvedValue(response({}, 401));
    const client = createVocabularyProgressSync(owner);
    client.enqueue(saveReview("offline-word", "again", owner));
    client.flushOnExit();
    expect(fetcher.mock.calls[0][1].keepalive).toBe(true);
    await client.flush(true);
    expect(readProgress(getProgressSnapshot(owner))["offline-word"]).toMatchObject({ attempts: 1 });
    client.dispose();
  });
});

function windowlessSetTimeout(callback: () => void, duration: number) {
  return setTimeout(callback, duration);
}

function windowlessClearTimeout(timer?: ReturnType<typeof setTimeout>) {
  clearTimeout(timer);
}
