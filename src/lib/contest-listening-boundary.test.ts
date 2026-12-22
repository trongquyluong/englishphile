import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { contest: { findFirst: mocks.findFirst } } }));
import { findContestByIdOrSlug } from "@/lib/contests";

const safeProblem = { contentStatus: "PUBLISHED", skillType: "READING", questionType: "READING_MCQ", questions: [{ contentStatus: "PUBLISHED", skillType: "READING", type: "READING_MCQ", metadata: null }] };
const safeSection = { skillType: "READING", audioUrl: null, transcript: null, metadata: null, questions: [{ type: "READING_MCQ", metadata: null }] };
const safeContest = { problems: [{ problem: safeProblem }], sections: [safeSection] };

describe("learner contest Listening boundary", () => {
  beforeEach(() => { vi.stubEnv("LISTENING_LEARNER_ENABLED", "0"); mocks.findFirst.mockResolvedValue(safeContest); });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it.each([
    ["linked problem", { problems: [{ problem: { ...safeProblem, skillType: "LISTENING" } }], sections: [] }],
    ["mixed linked child", { problems: [{ problem: { ...safeProblem, questions: [{ contentStatus: "PUBLISHED", skillType: "READING", type: "LISTENING_MCQ", metadata: null }] } }], sections: [] }],
    ["standalone section", { problems: [], sections: [{ ...safeSection, skillType: "LISTENING" }] }],
    ["standalone child", { problems: [], sections: [{ ...safeSection, questions: [{ type: "LISTENING_SHORT_ANSWER", metadata: null }] }] }],
    ["legacy section audio", { problems: [], sections: [{ ...safeSection, audioUrl: "/legacy.mp3" }] }],
    ["legacy section metadata", { problems: [], sections: [{ ...safeSection, metadata: { audioUrl: "/legacy.mp3" } }] }],
  ])("denies whole contest for %s while disabled", async (_name, contest) => {
    mocks.findFirst.mockResolvedValue(contest);
    await expect(findContestByIdOrSlug("test")).resolves.toBeNull();
  });

  it("keeps a non-Listening contest available", async () => {
    await expect(findContestByIdOrSlug("test")).resolves.toEqual(safeContest);
  });

  it("keeps Listening contests available with explicit opt-in", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const contest = { problems: [], sections: [{ ...safeSection, skillType: "LISTENING" }] };
    mocks.findFirst.mockResolvedValue(contest);
    await expect(findContestByIdOrSlug("test")).resolves.toEqual(contest);
  });
});
