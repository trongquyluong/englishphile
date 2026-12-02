import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ transaction: vi.fn(), findMany: vi.fn(), recommend: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn().mockResolvedValue({ id: "learner" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction, problem: { findMany: mocks.findMany } } }));
vi.mock("@/lib/analytics/recommendations", () => ({ getRecommendedProblemsForStudent: mocks.recommend }));
import AdaptivePracticePage from "@/app/practice/adaptive/page";

const item = (id: string, unsafe = false) => ({
  id, title: id, slug: id, skillType: "READING", questionType: "READING_MCQ", difficulty: "B2",
  problemTopics: [], reason: "Luyện tập", questions: [{ skillType: unsafe ? "LISTENING" : "READING", type: unsafe ? "LISTENING_MCQ" : "READING_MCQ", metadata: null }],
});

describe("adaptive practice Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.findMany.mockResolvedValue([item("safe"), item("mixed", true)]);
    mocks.transaction.mockImplementation(async (fn) => fn({ problem: { findMany: mocks.findMany } }));
    mocks.recommend.mockResolvedValue([item("safe"), item("mixed", true)]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("does not request or display an explicitly disabled Listening skill", async () => {
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ skill: "LISTENING" }) }));
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.recommend).not.toHaveBeenCalled();
    expect(html).not.toContain('value="LISTENING"');
    expect(html).not.toContain("mixed");
  });

  it("filters mixed parents in the same read snapshot before limiting results", async () => {
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ skill: "READING" }) }));
    expect(html).toContain("safe");
    expect(html).not.toContain("mixed");
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
    expect(mocks.findMany.mock.calls[0][0].take).toBeLessThanOrEqual(25);
  });

  it("revalidates automatic recommendations before display", async () => {
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ minutes: "20" }) }));
    expect(html).toContain("safe");
    expect(html).not.toContain("mixed");
  });

  it("keeps Listening recommendations and the skill option when enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ skill: "READING" }) }));
    expect(html).toContain("mixed");
    expect(html).toContain('value="LISTENING"');
  });

  it("does not let unsafe automatic candidates displace later safe recommendations", async () => {
    const all = [...Array.from({ length: 8 }, (_, i) => item(`unsafe-${i}`, true)), ...Array.from({ length: 4 }, (_, i) => item(`later-safe-${i}`))];
    mocks.recommend.mockImplementation(async (_user: string, take: number) => all.slice(0, take));
    mocks.findMany.mockImplementation(async (args: { where: { id: { in: string[] } } }) => all.filter((row) => args.where.id.in.includes(row.id)));
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ minutes: "20" }) }));
    expect(html).toContain("later-safe-0");
    expect(html).toContain("later-safe-3");
    expect(html).not.toContain("unsafe-0");
    expect(mocks.recommend.mock.calls[0][1]).toBe(100);
  });

  it("scans explicit skill candidates in bounded stable pages before taking safe rows", async () => {
    const all = [...Array.from({ length: 25 }, (_, i) => item(`unsafe-${i}`, true)), ...Array.from({ length: 4 }, (_, i) => item(`safe-later-${i}`))];
    mocks.findMany.mockImplementation(async (args: { take: number; cursor?: { id: string } }) => {
      const start = args.cursor ? all.findIndex((row) => row.id === args.cursor?.id) + 1 : 0;
      return all.slice(start, start + args.take);
    });
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ skill: "READING", minutes: "20" }) }));
    expect(html).toContain("safe-later-0");
    expect(html).toContain("safe-later-3");
    expect(html.indexOf("safe-later-0")).toBeLessThan(html.indexOf("safe-later-3"));
    expect(html).not.toContain("unsafe-0");
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    expect(mocks.findMany.mock.calls.every(([args]) => args.take <= 25)).toBe(true);
    expect(mocks.findMany.mock.calls[1][0].cursor).toEqual({ id: "unsafe-24" });
  });

  it("stops the explicit safety scan at 500 rows without exposing an unsafe row", async () => {
    const all = Array.from({ length: 501 }, (_, i) => item(`unsafe-${i}`, true));
    mocks.findMany.mockImplementation(async (args: { take: number; cursor?: { id: string } }) => {
      const start = args.cursor ? all.findIndex((row) => row.id === args.cursor?.id) + 1 : 0;
      return all.slice(start, start + args.take);
    });
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ skill: "READING" }) }));
    expect(html).not.toContain("unsafe-");
    expect(mocks.findMany).toHaveBeenCalledTimes(20);
    expect(mocks.findMany.mock.calls.every(([args]) => args.take === 25)).toBe(true);
  });

  it("checks automatic candidates in batches and retains their original order", async () => {
    const all = [...Array.from({ length: 25 }, (_, i) => item(`unsafe-${i}`, true)), ...Array.from({ length: 4 }, (_, i) => item(`safe-batch-${i}`))];
    mocks.recommend.mockResolvedValue(all);
    mocks.findMany.mockImplementation(async (args: { where: { id: { in: string[] } } }) => all.filter((row) => args.where.id.in.includes(row.id)).reverse());
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ minutes: "20" }) }));
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    expect(mocks.findMany.mock.calls.every(([args]) => args.where.id.in.length <= 25)).toBe(true);
    expect(html.indexOf("safe-batch-0")).toBeLessThan(html.indexOf("safe-batch-3"));
  });

  it("uses bounded safe fallback when a recommendation source omitted later safe problems", async () => {
    mocks.recommend.mockResolvedValue([item("unsafe-source", true)]);
    mocks.findMany.mockImplementation(async (args: { where: { id?: { in?: string[] } } }) =>
      args.where.id?.in ? [item("unsafe-source", true)] : [item("safe-fallback")]);
    const html = renderToStaticMarkup(await AdaptivePracticePage({ searchParams: Promise.resolve({ minutes: "20" }) }));
    expect(html).toContain("safe-fallback");
    expect(html).not.toContain("unsafe-source");
    expect(mocks.findMany.mock.calls[1][0].take).toBeLessThanOrEqual(25);
    expect(mocks.findMany.mock.calls[1][0].where.userStatuses).toEqual({ none: { userId: "learner", status: "SOLVED" } });
  });
});
