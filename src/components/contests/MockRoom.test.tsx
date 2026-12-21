/** @vitest-environment happy-dom */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockState } from "@/lib/timed-mock/service";
import { MockRoom } from "./MockRoom";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("./MockActive", () => ({
  MockActive: ({ onSubmit }: { onSubmit: () => void }) => <button onClick={onSubmit}>Nộp bài</button>,
}));

const landing = { title: "Thi thử HSG", description: null, max: 80, scoreScale: 1,
  durationMinutes: 150, sections: [], excludedListening: true, sourceName: null };
const attempt = {
  ...landing, id: "attempt-a", revision: 3, deadline: "2026-12-21T11:00:00Z",
  serverTime: "2026-12-21T10:00:00Z", submittedAt: null, result: null, sections: [], answers: {},
  grading: false, writing: [], hiddenListening: false, originalPoints: undefined, practice: undefined,
} satisfies MockState;
const pending: MockState = { ...attempt, submittedAt: "2026-12-21T09:00:00Z",
  result: { paperVersion: "1", sections: [{ category: "READING", points: 54, max: 65 }],
    max: 80, pending: "waiting", total: null, writing: [] },
};
const graded: MockState = { ...pending, serverTime: "2026-12-21T10:01:00Z",
  result: { ...pending.result!, total: 67, pending: null },
};

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  refresh.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const response = (state: MockState) => Response.json({ state });
const render = async (initial: MockState) => act(async () => root.render(
  <MockRoom slug="synthetic-writing" landing={landing} initial={initial} />,
));
const click = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find(item => item.textContent === label);
  expect(button).toBeDefined();
  await act(async () => button!.click());
};

describe("timed mock result restoration", () => {
  it("uses no-store, refreshes after submit and grade, and ignores a stale pending snapshot", async () => {
    const request = vi.fn(async (_url: string, options: RequestInit) => {
      expect(options.cache).toBe("no-store");
      return response(JSON.parse(String(options.body)).operation === "grade" ? graded : pending);
    });
    vi.stubGlobal("fetch", request);
    await render(attempt);
    await click("Nộp bài");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("Chờ chấm phần Viết");
    await click("Chấm phần Viết");
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain("67");
    await render({ ...pending, serverTime: "2026-12-21T10:03:00Z" });
    expect(host.textContent).toContain("67");
    expect(host.textContent).not.toContain("Chờ chấm phần Viết");
  });

  it("reads a submitted pending attempt on mount and a restored attempt on pageshow or tab visibility", async () => {
    const request = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
      .mockImplementation(async () => response(graded));
    vi.stubGlobal("fetch", request);
    await render(pending);
    expect(host.textContent).toContain("67");
    expect(request).toHaveBeenCalledTimes(1);
    const restored = new Event("pageshow");
    Object.defineProperty(restored, "persisted", { value: true });
    await act(async () => { window.dispatchEvent(restored); });
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(request).toHaveBeenCalledTimes(3);
    for (const [, options] of request.mock.calls) {
      expect(JSON.parse(String(options.body))).toMatchObject({ operation: "read", attempt: attempt.id });
      expect(options.cache).toBe("no-store");
    }
  });

  it("adopts a final server prop even when an earlier read completes afterward", async () => {
    let finishRead: (value: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { finishRead = resolve; })));
    await render(pending);
    await render(graded);
    await act(async () => finishRead(response({ ...pending, serverTime: "2026-12-21T10:04:00Z" })));
    expect(host.textContent).toContain("67");
    expect(host.textContent).not.toContain("Chờ chấm phần Viết");
  });
});
