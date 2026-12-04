import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findContest: vi.fn(),
  findAttempt: vi.fn(),
  getTranscripts: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/contests", () => ({
  findContestByIdOrSlug: mocks.findContest,
}));
vi.mock("@/lib/listening-transcript-review", () => ({
  getContestListeningTranscriptReviews: mocks.getTranscripts,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { contestAttempt: { findFirst: mocks.findAttempt } },
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

class RedirectSignal extends Error {
  constructor(public readonly target: string) {
    super(`Redirect to ${target}`);
    this.name = "RedirectSignal";
  }
}

import ContestResultPage from "@/app/contests/[id]/result/page";

const resultJson = {
  version: 1,
  score: 1,
  total: 1,
  sectionBreakdown: [{ section: "Listening", score: 1, total: 1, needsReview: 0 }],
  problems: [{
    contestProblemId: "contest-problem-1",
    problemId: "problem-1",
    title: "Problem Listening",
    section: "Listening",
    results: [{
      questionId: "problem-question-1",
      type: "LISTENING_MCQ",
      prompt: "Người nói muốn làm gì?",
      studentAnswer: "A",
      isCorrect: true,
    }],
  }],
  sectionResults: [{
    sectionId: "section-1",
    sectionTitle: "Standalone Listening",
    skillType: "LISTENING",
    results: [{
      questionId: "section-question-1",
      type: "LISTENING_SHORT_ANSWER",
      prompt: "Người nói nhắc đến đâu?",
      studentAnswer: "London",
      isCorrect: true,
    }],
  }],
};

function finalizedAttempt(status: "SUBMITTED" | "LATE" | "NEEDS_REVIEW" = "SUBMITTED") {
  return {
    id: "attempt-1",
    contestId: "contest-1",
    userId: "user-1",
    status,
    submittedAt: new Date("2026-08-09T10:00:00.000Z"),
    score: 1,
    total: 1,
    timeSpentSeconds: 120,
    answersJson: resultJson,
  };
}

beforeEach(() => {
  vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
  vi.clearAllMocks();
  mocks.redirect.mockImplementation((target: string) => { throw new RedirectSignal(target); });
  mocks.requireUser.mockResolvedValue({ id: "user-1", role: "STUDENT" });
  mocks.findContest.mockResolvedValue({
    id: "contest-1",
    slug: "contest-an-toan",
    title: "Contest an toàn",
    sections: [{
      audioUrl: "/media/listening/legacy-v1.mp3",
      transcript: "LEGACY_TRANSCRIPT_MUST_STAY_PRIVATE",
    }],
  });
  mocks.findAttempt.mockResolvedValue(finalizedAttempt());
  mocks.getTranscripts.mockResolvedValue([]);
});

afterEach(() => vi.unstubAllEnvs());

describe("historical contest result release boundary", () => {
  it("hides unproven historical results even when the current contest appears safe", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.findContest.mockResolvedValue({ id: "contest-1", slug: "contest-an-toan", title: "Contest an toàn", sections: [] });
    const html = renderToStaticMarkup(await ContestResultPage({
      params: Promise.resolve({ id: "contest-an-toan" }),
      searchParams: Promise.resolve({ attempt: "attempt-1" }),
    }));
    expect(html).toContain("Kết quả hiện chưa khả dụng");
    expect(html).not.toContain("Người nói");
    expect(html).not.toContain("London");
    expect(mocks.findAttempt).not.toHaveBeenCalled();
    expect(mocks.getTranscripts).not.toHaveBeenCalled();
  });
});

describe("contest result transcript lifecycle", () => {
  it.each(["SUBMITTED", "LATE", "NEEDS_REVIEW"] as const)(
    "renders one deduplicated transcript card after the owned %s attempt is confirmed",
    async (status) => {
      mocks.findAttempt.mockResolvedValue(finalizedAttempt(status));
      mocks.getTranscripts.mockResolvedValue([{
        partLabel: "Phần 1",
        languageTag: "en",
        transcript: "PERSISTED_CONTEST_TRANSCRIPT",
      }]);

      const page = await ContestResultPage({
        params: Promise.resolve({ id: "contest-an-toan" }),
        searchParams: Promise.resolve({ attempt: "attempt-1" }),
      });
      const html = renderToStaticMarkup(page);

      expect(mocks.findAttempt).toHaveBeenCalledWith({
        where: {
          id: "attempt-1",
          contestId: "contest-1",
          userId: "user-1",
          status: { in: ["SUBMITTED", "LATE", "NEEDS_REVIEW"] },
          submittedAt: { not: null },
        },
      });
      expect(mocks.getTranscripts).toHaveBeenCalledWith({
        attemptId: "attempt-1",
        contestId: "contest-1",
        userId: "user-1",
      });
      expect(mocks.findAttempt.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.getTranscripts.mock.invocationCallOrder[0],
      );
      expect(html.match(/Xem transcript/g)).toHaveLength(1);
      expect(html.match(/PERSISTED_CONTEST_TRANSCRIPT/g)).toHaveLength(1);
    },
  );

  it.each([
    ["foreign or missing", null],
    ["in progress", { ...finalizedAttempt(), status: "IN_PROGRESS" }],
    ["missing submittedAt", { ...finalizedAttempt(), submittedAt: null }],
    ["malformed result", { ...finalizedAttempt(), answersJson: { version: 2 } }],
  ])("redirects without transcript lookup for an attempt that is %s", async (_label, attempt) => {
    mocks.findAttempt.mockResolvedValue(attempt);

    await expect(ContestResultPage({
      params: Promise.resolve({ id: "contest-an-toan" }),
      searchParams: Promise.resolve({ attempt: "attempt-1" }),
    })).rejects.toBeInstanceOf(RedirectSignal);

    expect(mocks.getTranscripts).not.toHaveBeenCalled();
  });

  it("renders no transcript from legacy-only standalone section fields", async () => {
    const page = await ContestResultPage({
      params: Promise.resolve({ id: "contest-an-toan" }),
      searchParams: Promise.resolve({ attempt: "attempt-1" }),
    });
    const html = renderToStaticMarkup(page);

    expect(mocks.getTranscripts).toHaveBeenCalledTimes(1);
    expect(html).not.toContain("LEGACY_TRANSCRIPT_MUST_STAY_PRIVATE");
    expect(html).not.toContain("legacy-v1.mp3");
    expect(html).not.toContain("Xem transcript");
  });
});
