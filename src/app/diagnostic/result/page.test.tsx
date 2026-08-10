import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getLearnerDiagnosticResult: vi.fn(),
  getLatestLearnerDiagnosticResult: vi.fn(),
  getDiagnosticListeningTranscriptReviews: vi.fn(),
  getDiagnosticQuestionsForAttempt: vi.fn(),
  getLatestDiagnosticAttempt: vi.fn(),
  getActiveLearningRecommendations: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/app/diagnostic/actions", () => ({
  submitDiagnosticAction: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/diagnostic", () => ({
  getLearnerDiagnosticResult: mocks.getLearnerDiagnosticResult,
  getLatestLearnerDiagnosticResult: mocks.getLatestLearnerDiagnosticResult,
  getDiagnosticListeningTranscriptReviews: mocks.getDiagnosticListeningTranscriptReviews,
  getDiagnosticQuestionsForAttempt: mocks.getDiagnosticQuestionsForAttempt,
  getLatestDiagnosticAttempt: mocks.getLatestDiagnosticAttempt,
  getActiveLearningRecommendations: mocks.getActiveLearningRecommendations,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

class RedirectSignal extends Error {
  constructor(public readonly target: string) {
    super(`Redirect to ${target}`);
    this.name = "RedirectSignal";
  }
}

import DiagnosticResultPage from "@/app/diagnostic/result/page";
import DiagnosticStartPage from "@/app/diagnostic/start/page";

const adminCurrentUser = {
  id: "admin-current",
  role: "ADMIN",
  email: "admin@example.test",
};

const ownerShapedCurrentUser = {
  id: "owner-current",
  role: "STUDENT",
  email: "owner@example.test",
};

const ordinaryStudent = {
  id: "student-current",
  role: "STUDENT",
  email: "student@example.test",
};

const substitutedSearchParams = {
  attempt: "attempt-requested",
  userId: "victim-user",
  ownerId: "victim-user",
};

const completedResult = {
  id: "attempt-requested",
  status: "COMPLETED",
  startedAt: new Date("2026-08-09T09:00:00.000Z"),
  completedAt: new Date("2026-08-09T10:00:00.000Z"),
  score: 1,
  total: 1,
  estimatedLevel: "C1",
  createdAt: new Date("2026-08-09T09:00:00.000Z"),
  updatedAt: new Date("2026-08-09T10:00:00.000Z"),
  skillBreakdown: [],
  topicBreakdown: [],
  scoring: null,
};

describe("diagnostic result production-page runtime boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation((target: string) => {
      throw new RedirectSignal(target);
    });
    mocks.getLearnerDiagnosticResult.mockResolvedValue(null);
    mocks.getLatestLearnerDiagnosticResult.mockResolvedValue(null);
    mocks.getDiagnosticListeningTranscriptReviews.mockResolvedValue([]);
    mocks.getDiagnosticQuestionsForAttempt.mockResolvedValue(null);
    mocks.getLatestDiagnosticAttempt.mockResolvedValue(null);
    mocks.getActiveLearningRecommendations.mockResolvedValue([]);
  });

  it.each([
    ["stored ADMIN", adminCurrentUser],
    ["owner-shaped current STUDENT", ownerShapedCurrentUser],
  ])(
    "%s receives no cross-user result bypass and follows the generic unavailable redirect",
    async (_label, currentUser) => {
      mocks.requireUser.mockResolvedValue(currentUser);

      await expect(DiagnosticResultPage({
        searchParams: Promise.resolve(substitutedSearchParams),
      })).rejects.toMatchObject({
        name: "RedirectSignal",
        target: "/diagnostic",
      });

      expect(mocks.getLearnerDiagnosticResult).toHaveBeenCalledTimes(1);
      expect(mocks.getLearnerDiagnosticResult).toHaveBeenCalledWith(
        "attempt-requested",
        currentUser.id,
      );
      expect(mocks.getLearnerDiagnosticResult).not.toHaveBeenCalledWith(
        expect.anything(),
        "victim-user",
      );
      expect(mocks.getLatestLearnerDiagnosticResult).not.toHaveBeenCalled();
      expect(mocks.getDiagnosticListeningTranscriptReviews).not.toHaveBeenCalled();
      expect(mocks.redirect).toHaveBeenCalledWith("/diagnostic");
    },
  );

  it("uses the current session user ID for latest-result lookup when attempt is absent", async () => {
    mocks.requireUser.mockResolvedValue(adminCurrentUser);

    await expect(DiagnosticResultPage({
      searchParams: Promise.resolve({ userId: "victim-user", ownerId: "victim-user" }),
    })).rejects.toBeInstanceOf(RedirectSignal);

    expect(mocks.getLatestLearnerDiagnosticResult).toHaveBeenCalledTimes(1);
    expect(mocks.getLatestLearnerDiagnosticResult).toHaveBeenCalledWith("admin-current");
    expect(mocks.getLearnerDiagnosticResult).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith("/diagnostic");
  });

  it("applies the same own-user-ID scope to an ordinary STUDENT", async () => {
    mocks.requireUser.mockResolvedValue(ordinaryStudent);

    await expect(DiagnosticResultPage({
      searchParams: Promise.resolve(substitutedSearchParams),
    })).rejects.toBeInstanceOf(RedirectSignal);

    expect(mocks.getLearnerDiagnosticResult).toHaveBeenCalledWith(
      "attempt-requested",
      "student-current",
    );
    expect(mocks.getLearnerDiagnosticResult).not.toHaveBeenCalledWith(
      expect.anything(),
      "victim-user",
    );
    expect(mocks.redirect).toHaveBeenCalledWith("/diagnostic");
  });

  it("renders one persisted transcript card only after the owned completed result is confirmed", async () => {
    mocks.requireUser.mockResolvedValue(ordinaryStudent);
    mocks.getLearnerDiagnosticResult.mockResolvedValue(completedResult);
    mocks.getDiagnosticListeningTranscriptReviews.mockResolvedValue([{
      partLabel: "Phần 1",
      languageTag: "en",
      transcript: "PERSISTED_DIAGNOSTIC_TRANSCRIPT",
    }]);

    const page = await DiagnosticResultPage({
      searchParams: Promise.resolve({ attempt: "attempt-requested" }),
    });
    const html = renderToStaticMarkup(page);

    expect(mocks.getLearnerDiagnosticResult).toHaveBeenCalledWith(
      "attempt-requested",
      "student-current",
    );
    expect(mocks.getDiagnosticListeningTranscriptReviews).toHaveBeenCalledWith({
      attemptId: "attempt-requested",
      userId: "student-current",
    });
    expect(mocks.getLearnerDiagnosticResult.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getDiagnosticListeningTranscriptReviews.mock.invocationCallOrder[0],
    );
    expect(html.match(/Xem transcript/g)).toHaveLength(1);
    expect(html.match(/PERSISTED_DIAGNOSTIC_TRANSCRIPT/g)).toHaveLength(1);
  });

  it("keeps diagnostic start markup free of transcript review data", async () => {
    mocks.requireUser.mockResolvedValue(ordinaryStudent);
    mocks.getDiagnosticQuestionsForAttempt.mockResolvedValue({
      attempt: { id: "attempt-in-progress", status: "IN_PROGRESS" },
      sections: [{
        id: "listening",
        title: "Listening",
        description: "Nghe và trả lời",
        scored: true,
        optional: false,
        targetCount: 1,
        questionIds: ["listening-question-1"],
      }],
      questions: [{
        id: "listening-question-1",
        type: "LISTENING_MCQ",
        skillType: "LISTENING",
        difficulty: "C1",
        prompt: "What does the speaker mean?",
        passage: null,
        options: [{ id: "A", text: "Option A" }, { id: "B", text: "Option B" }],
        rootWord: null,
        keyword: null,
        targetSentence: null,
        lineNumber: null,
        orderIndex: 0,
        problemTitle: "Listening pilot",
        audioUrl: null,
        sectionType: null,
        triosSentences: null,
        writingRubric: null,
        listeningPresentation: {
          state: "READY",
          mediaUrl: "/media/listening/pilot-001/dialogue-01-v1.mp3",
          mimeType: "audio/mpeg",
          partLabel: "Part 1",
          attributionText: "Produced by Englishphile.",
          transcriptPolicy: "AFTER_SUBMISSION",
          transcript: null,
        },
      }],
    });

    const page = await DiagnosticStartPage({
      searchParams: Promise.resolve({ attempt: "attempt-in-progress" }),
    });
    const html = renderToStaticMarkup(page);

    expect(html).not.toContain("Xem transcript");
    expect(html).not.toContain("PERSISTED_DIAGNOSTIC_TRANSCRIPT");
    expect(mocks.getDiagnosticListeningTranscriptReviews).not.toHaveBeenCalled();
  });
});
