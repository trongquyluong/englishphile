import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0 }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: () => {},
  useRef: (value: unknown) => ({ current: value }),
  useMemo: (value: () => unknown) => value(),
  useCallback: (value: unknown) => value,
  useSyncExternalStore: () => null,
  useState: (initial: unknown) => {
    const index = hooks.cursor++;
    if (index >= hooks.values.length) hooks.values[index] = initial;
    return [hooks.values[index], (next: unknown) => {
      hooks.values[index] = typeof next === "function" ? (next as (old: unknown) => unknown)(hooks.values[index]) : next;
    }];
  },
}));

import { PracticeClient } from "@/components/practice/PracticeClient";
import { ProblemClient } from "@/components/problems/ProblemClient";
import type { ClientProblem, ClientQuestion } from "@/lib/problem-types";

type Element = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
function findElements(node: unknown, predicate: (element: Element) => boolean): Element[] {
  if (Array.isArray(node)) return node.flatMap((child) => findElements(child, predicate));
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const element = node as Element;
  return [
    ...(predicate(element) ? [element] : []),
    ...findElements(element.props.action, predicate),
    ...findElements(element.props.children, predicate),
  ];
}
const question = { id: "q1", skillType: "READING", type: "READING_MCQ", difficulty: "B2", prompt: "Question" } as ClientQuestion;
const problem = { id: "p1", questions: [question], title: "Bài", slug: "bai" } as ClientProblem;
const success = { submissionId: "saved-1", status: "ACCEPTED", score: 1, total: 1, answers: [{ questionId: "q1", isCorrect: true, feedback: "Đúng" }], listeningTranscripts: [] };

function render(kind: "random" | "single") {
  hooks.cursor = 0;
  return kind === "random" ? PracticeClient({ questionSetVersion: "fixture-revision", questions: [question] }) : ProblemClient({ problem, history: [], isAuthenticated: true, ...{ questionSetVersion: "a".repeat(64) } });
}
function submit(tree: unknown) {
  const toolbar = findElements(tree, element => typeof element.type === "function" && (element.type as { name?: string }).name === "GymPracticeToolbar")[0];
  if (toolbar) return (toolbar.props[toolbar.props.pending ? "onSubmit" : "onConfirm"] as () => Promise<void>)();
  const button = findElements(tree, (element) => element.type === "button" && typeof element.props.onClick === "function" && element.props.disabled !== undefined).at(-1);
  expect(button).toBeDefined();
  return (button!.props.onClick as () => Promise<void>)();
}
function disabled(tree: unknown) {
  const toolbar = findElements(tree, element => typeof element.type === "function" && (element.type as { name?: string }).name === "GymPracticeToolbar")[0];
  if (toolbar) return toolbar.props.isSubmitting || !toolbar.props.canSubmit;
  return findElements(tree, (element) => element.type === "button" && element.props.disabled !== undefined).at(-1)?.props.disabled;
}
function enterAnswer(tree: unknown) {
  const renderer = findElements(tree, (element) => typeof element.type === "function" && (element.type as { name?: string }).name === "QuestionRenderer")[0];
  expect(renderer).toBeDefined();
  (renderer.props.onChange as (id: string, value: string) => void)("q1", "A");
}

describe.each(["random", "single"] as const)("%s submission recovery", (kind) => {
  beforeEach(() => { hooks.values = []; hooks.cursor = 0; vi.restoreAllMocks(); vi.stubGlobal("window", { sessionStorage: { setItem: vi.fn(), removeItem: vi.fn(), getItem: vi.fn() } }); });

  it.each(["network", "invalid-json", "invalid-shape", "non-2xx"] as const)("recovers from %s and allows a retry with the same answer", async (failure) => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    if (failure === "network") fetchMock.mockRejectedValueOnce(new Error("offline"));
    else if (failure === "invalid-json") fetchMock.mockResolvedValueOnce(new Response("not json", { status: 200 }));
    else if (failure === "invalid-shape") fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ status: "ACCEPTED" }), { status: 200 }));
    else fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(success), { status: 200 }));
    enterAnswer(render(kind));
    await expect(submit(render(kind))).resolves.toBeUndefined();
    const failed = render(kind);
    expect(disabled(failed)).toBe(false);
    expect(findElements(failed, (element) => element.props.role === "alert")).toHaveLength(1);
    expect(findElements(failed, (element) => Boolean(element.props.review))).toHaveLength(0);
    await expect(submit(failed)).resolves.toBeUndefined();
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body)).answers).toEqual({ q1: "A" });
    const completed = render(kind);
    expect(findElements(completed, (element) => element.props.role === "alert")).toHaveLength(0);
    const [workspace] = findElements(completed, (element) => Boolean(element.props.review));
    expect(workspace.props.review).toMatchObject({ answers: [{ questionId: "q1", studentAnswer: "A" }] });
    expect(findElements(completed, (element) => element.props.children === "Làm lại")).toHaveLength(1);
    expect(findElements(completed, (element) => element.props.children === "Nộp bài")).toHaveLength(0);
  });
});

it("sends the rendered question-set version and asks for reload when it becomes stale", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  vi.stubGlobal("window", { sessionStorage: { setItem: vi.fn(), removeItem: vi.fn(), getItem: vi.fn() } });
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ code: "QUESTION_SET_CHANGED" }), { status: 409 }));
  enterAnswer(render("random"));
  await submit(render("random"));
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).questionSetVersion).toBe("fixture-revision");
  const alert = findElements(render("random"), (element) => element.props.role === "alert")[0];
  expect(JSON.stringify(alert.props.children)).toContain("tải lại");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("reuses the same frozen attempt after a response is lost", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  const storage = new Map<string, string>();
  vi.stubGlobal("window", { sessionStorage: { setItem: (key: string, value: string) => storage.set(key, value), getItem: (key: string) => storage.get(key) ?? null, removeItem: (key: string) => storage.delete(key) } });
  const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("response lost"))
    .mockResolvedValueOnce(new Response(JSON.stringify(success), { status: 200 }));
  enterAnswer(render("single"));
  await submit(render("single"));
  await submit(render("single"));
  const first = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  const second = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
  expect(first.attemptId).toMatch(/^[0-9a-f-]{36}$/);
  expect(second).toEqual(first);
});

it("reuses the exact same attemptId and preserves answers after 503 even if sessionStorage returns null", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  vi.stubGlobal("window", { sessionStorage: { setItem: vi.fn(), getItem: vi.fn(() => null), removeItem: vi.fn() } });
  const fetchMock = vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(JSON.stringify({ code: "SUBMISSION_RETRYABLE", retryable: true, error: "Hệ thống đang bận" }), { status: 503 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(success), { status: 200 }));

  enterAnswer(render("single"));
  await submit(render("single"));

  const after503 = render("single");
  const alert = findElements(after503, (element) => element.props.role === "alert")[0];
  expect(alert).toBeDefined();
  expect(JSON.stringify(alert.props.children)).toContain("giữ nguyên");

  await submit(after503);
  const first = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  const second = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
  expect(first.attemptId).toMatch(/^[0-9a-f-]{36}$/);
  expect(second).toEqual(first);
  expect(second.answers).toEqual({ q1: "A" });
  expect(findElements(render("single"), (element) => Boolean(element.props.review))).toHaveLength(1);
});

it("reuses the exact same attemptId after a request timeout and displays the committed result on retry", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  const storage = new Map<string, string>();
  vi.stubGlobal("window", { sessionStorage: { setItem: (key: string, value: string) => storage.set(key, value), getItem: (key: string) => storage.get(key) ?? null, removeItem: (key: string) => storage.delete(key) } });
  const abortError = Object.assign(new Error("The operation was aborted"), { name: "AbortError" });
  const fetchMock = vi.spyOn(globalThis, "fetch")
    .mockRejectedValueOnce(abortError)
    .mockResolvedValueOnce(new Response(JSON.stringify(success), { status: 200 }));

  enterAnswer(render("single"));
  await submit(render("single"));

  const afterTimeout = render("single");
  const alert = findElements(afterTimeout, (element) => element.props.role === "alert")[0];
  expect(alert).toBeDefined();
  expect(JSON.stringify(alert.props.children)).toContain("quá thời gian chờ");

  await submit(afterTimeout);
  const first = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
  const second = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
  expect(first.attemptId).toMatch(/^[0-9a-f-]{36}$/);
  expect(second).toEqual(first);
  expect(findElements(render("single"), (element) => Boolean(element.props.review))).toHaveLength(1);
});

it("does not submit blindly without a persisted attemptId when sessionStorage throws", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  vi.stubGlobal("window", {
    sessionStorage: {
      setItem: vi.fn(() => { throw new Error("quota exceeded"); }),
      getItem: vi.fn(() => null),
      removeItem: vi.fn(),
    },
  });
  const fetchMock = vi.spyOn(globalThis, "fetch");

  enterAnswer(render("single"));
  await submit(render("single"));
  expect(fetchMock).not.toHaveBeenCalled();
  const alerts = findElements(render("single"), (element) => element.props.role === "alert");
  expect(alerts.some((alert) => JSON.stringify(alert.props.children).includes("lượt nộp"))).toBe(true);
});

it("shows conflict guidance on 409 ATTEMPT_CONFLICT without clearing answers", async () => {
  hooks.values = []; hooks.cursor = 0;
  vi.restoreAllMocks();
  const storage = new Map<string, string>();
  vi.stubGlobal("window", { sessionStorage: { setItem: (key: string, value: string) => storage.set(key, value), getItem: (key: string) => storage.get(key) ?? null, removeItem: (key: string) => storage.delete(key) } });
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(JSON.stringify({ code: "ATTEMPT_CONFLICT", error: "Lượt nộp không khớp." }), { status: 409 }),
  );

  enterAnswer(render("single"));
  await submit(render("single"));
  const alert = findElements(render("single"), (element) => element.props.role === "alert")[0];
  expect(alert).toBeDefined();
  expect(JSON.stringify(alert.props.children)).toContain("Lượt nộp không khớp");
});

it("reopens an owned saved submission from history below the result and displays its authored explanation", async () => {
  hooks.values = [];
  hooks.cursor = 0;
  vi.restoreAllMocks();
  vi.stubGlobal("window", { sessionStorage: { setItem: vi.fn(), removeItem: vi.fn(), getItem: vi.fn() } });
  const savedPayload = {
    submissionId: "saved-history-1",
    status: "ACCEPTED",
    score: 1,
    total: 1,
    answers: [{ questionId: "q1", isCorrect: true, feedback: "Chính xác.", explanation: "Lời giải đã biên soạn." }],
    listeningTranscripts: [],
  };
  const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(JSON.stringify(savedPayload), { status: 200 }),
  );
  const renderWithHistory = () => {
    hooks.cursor = 0;
    return ProblemClient({
      problem,
      initialResult: success,
      history: [{ id: "saved-history-1", status: "Đã đúng", mode: "SINGLE_PROBLEM", score: 1, total: 1, createdAt: "2026-12-04T00:00:00.000Z" }],
      isAuthenticated: true,
      questionSetVersion: "a".repeat(64),
    });
  };
  const historyTree = renderWithHistory();
  const reopenButton = findElements(historyTree, (el) => el.type === "button" && el.props.children === "Xem kết quả")[0];
  expect(reopenButton).toBeDefined();
  await (reopenButton.props.onClick as () => Promise<void>)();

  expect(fetchMock).toHaveBeenCalledWith(
    "/api/submissions/saved-history-1",
    expect.objectContaining({ method: "GET" }),
  );
  const reopenedTree = renderWithHistory();
  const resultNode = findElements(reopenedTree, (el) => Boolean(el.props.review))[0];
  expect(resultNode).toBeDefined();
  expect((resultNode.props.review as { answers: Array<{ explanation?: string }> }).answers[0].explanation).toBe("Lời giải đã biên soạn.");
  expect(findElements(reopenedTree, (element) => element.props.children === "Nộp bài")).toHaveLength(0);
});
