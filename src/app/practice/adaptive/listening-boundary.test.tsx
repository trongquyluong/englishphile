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
    expect(mocks.findMany.mock.calls[0][0].take).toBeUndefined();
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
});
