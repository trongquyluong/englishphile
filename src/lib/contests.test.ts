import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  requireAdmin: vi.fn(),
  lockContest: vi.fn(),
  sharePublishedProblems: vi.fn(),
  contestCreate: vi.fn(),
  contestFindUnique: vi.fn(),
  contestUpdate: vi.fn(),
  contestSectionFindFirst: vi.fn(),
  grantDeleteMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: mocks.transaction },
}));
vi.mock("@/lib/auth/content-admin-transaction", () => ({
  requireContentAdminInTransaction: mocks.requireAdmin,
}));
vi.mock("@/lib/admin/mutation-locks", () => ({
  ADMIN_RESOURCE_UNAVAILABLE: "Không có quyền truy cập tài nguyên này.",
  lockContestForAdminMutation: mocks.lockContest,
  shareLockPublishedProblems: mocks.sharePublishedProblems,
}));

import {
  createContest,
  scoreContest,
  type ContestWithProblems,
  updateContest,
} from "@/lib/contests";
import { getContestListeningTranscriptReviews } from "@/lib/listening-transcript-review";

function listeningMetadata(assetRef = "/media/listening/pilot-001/shared-v1.mp3") {
  return {
    listening: {
      version: 1,
      partLabel: "Phần 1",
      audio: {
        assetRef,
        availability: "AVAILABLE",
        mimeType: "audio/mpeg",
        byteLength: 2_000_000,
        durationMs: 92_000,
      },
      transcript: {
        text: "PERSISTED_SHARED_TRANSCRIPT",
        languageTag: "en",
        availabilityPolicy: "AFTER_SUBMISSION",
      },
      attribution: { displayText: "Âm thanh thử nghiệm của Englishphile." },
      rights: {
        classification: "OWNED",
        evidenceRef: "rights:listening/pilot-001/shared-v1",
      },
      unavailableBehavior: "BLOCK_PROBLEM",
    },
  };
}

function transcriptDb() {
  return {
    submission: { findFirst: vi.fn() },
    diagnosticAttempt: { findFirst: vi.fn() },
    contestAttempt: { findFirst: vi.fn().mockResolvedValue({
      status: "SUBMITTED",
      submittedAt: new Date("2026-08-09T10:00:00.000Z"),
      answersJson: {
        version: 1,
        problems: [{
          problemId: "problem-1",
          results: [{ questionId: "problem-question-1" }],
        }],
        sectionResults: [{
          sectionId: "section-1",
          results: [
            { questionId: "section-question-1" },
            { questionId: "section-question-2" },
          ],
        }],
      },
    }) },
    question: { findMany: vi.fn().mockResolvedValue([{
      id: "problem-question-1",
      problemId: "problem-1",
      type: "LISTENING_MCQ",
      contentStatus: "PUBLISHED",
      metadata: listeningMetadata(),
      problem: { contentStatus: "PUBLISHED" },
    }]) },
    contestSection: { findMany: vi.fn().mockResolvedValue([{
      id: "section-1",
      contestId: "contest-1",
      skillType: "LISTENING",
      metadata: listeningMetadata(),
      questions: [
        { id: "section-question-1", type: "LISTENING_MCQ" },
        { id: "section-question-2", type: "LISTENING_SHORT_ANSWER" },
      ],
    }]) },
  };
}

const legacyMutationInput = {
  title: "Contest an toàn",
  contestType: "PRACTICE_CONTEST" as const,
  status: "DRAFT" as const,
  visibility: "PUBLIC" as const,
  problems: [{ problemId: "problem-1", section: "Listening", orderIndex: 0 }],
};

describe("contest scoring", () => {
  it("does not award unanswered malformed problem or standalone MCQs", () => {
    const contest = {
      problems: [{
        id: "contest-problem-1", problemId: "problem-1", section: "Reading",
        problem: { title: "Synthetic", questions: [{ id: "q1", type: "MCQ", answer: {}, prompt: "?", explanation: null }] },
      }],
      sections: [{
        id: "section-1", title: "Use of English", skillType: "USE_OF_ENGLISH",
        questions: [{ id: "q2", type: "GUIDED_CLOZE", answerJson: { correctOptionId: " " }, prompt: "?", explanation: null }],
      }],
    } as unknown as ContestWithProblems;

    const result = scoreContest(contest, {}, {});
    expect(result).toMatchObject({ score: 0, total: 2, status: "SUBMITTED" });
    expect(result.problems[0].results[0].isCorrect).toBe(false);
    expect(result.sectionResults[0].results[0].isCorrect).toBe(false);
  });
});

describe("contest Listening boundaries", () => {
  beforeEach(() => vi.stubEnv("LISTENING_LEARNER_ENABLED", "1"));
  afterEach(() => vi.unstubAllEnvs());
  beforeEach(() => {
    vi.clearAllMocks();
    const tx = {
      contest: {
        create: mocks.contestCreate,
        findUnique: mocks.contestFindUnique,
        update: mocks.contestUpdate,
      },
      contestSection: { findFirst: mocks.contestSectionFindFirst },
      contestAccessGrant: { deleteMany: mocks.grantDeleteMany },
    };
    mocks.transaction.mockImplementation((operation: (client: typeof tx) => unknown) => operation(tx));
    mocks.requireAdmin.mockResolvedValue(undefined);
    mocks.lockContest.mockResolvedValue({ id: "contest-1" });
    mocks.sharePublishedProblems.mockResolvedValue([{ id: "problem-1" }]);
    mocks.contestCreate.mockResolvedValue({ id: "contest-1" });
    mocks.contestFindUnique.mockResolvedValue({ status: "DRAFT" });
    mocks.contestUpdate.mockResolvedValue({ id: "contest-1" });
    mocks.contestSectionFindFirst.mockResolvedValue(null);
    mocks.grantDeleteMany.mockResolvedValue({ count: 0 });
  });

  it("deduplicates one canonical asset shared by problem-backed and standalone questions", async () => {
    const result = await getContestListeningTranscriptReviews(
      { attemptId: "attempt-1", contestId: "contest-1", userId: "user-1" },
      transcriptDb(),
    );

    expect(result).toEqual([{
      partLabel: "Phần 1",
      languageTag: "en",
      transcript: "PERSISTED_SHARED_TRANSCRIPT",
    }]);
  });

  it("uses recorded Listening question types instead of the mutable section skill label for transcript review", async () => {
    const db = transcriptDb();
    const standaloneMetadata = listeningMetadata("/media/listening/pilot-001/standalone-v1.mp3");
    standaloneMetadata.listening.transcript.text = "PERSISTED_STANDALONE_TRANSCRIPT";
    db.contestSection.findMany.mockResolvedValue([{
      id: "section-1",
      contestId: "contest-1",
      skillType: "READING",
      metadata: standaloneMetadata,
      questions: [{ id: "section-question-1", type: "LISTENING_MCQ" }],
    }]);

    const result = await getContestListeningTranscriptReviews(
      { attemptId: "attempt-1", contestId: "contest-1", userId: "user-1" },
      db,
    );

    expect(result).toContainEqual({
      partLabel: "Phần 1",
      languageTag: "en",
      transcript: "PERSISTED_STANDALONE_TRANSCRIPT",
    });
  });

  it.each(["create", "update"] as const)(
    "keeps the legacy %s mutation problem-only even when runtime input carries standalone legacy fields",
    async (operation) => {
      const hostileRuntimeInput = {
        ...legacyMutationInput,
        audioUrl: "/media/listening/legacy-v1.mp3",
        transcript: "LEGACY_TRANSCRIPT_SENTINEL",
        metadata: listeningMetadata(),
        sections: [{
          title: "Legacy Listening",
          audioUrl: "/media/listening/legacy-v1.mp3",
          transcript: "LEGACY_TRANSCRIPT_SENTINEL",
        }],
      };

      if (operation === "create") {
        await createContest(hostileRuntimeInput, "admin-1");
      } else {
        await updateContest("contest-1", hostileRuntimeInput, "admin-1");
      }

      const mutation = operation === "create" ? mocks.contestCreate : mocks.contestUpdate;
      const data = mutation.mock.calls[0][0].data;
      expect(data.problems.create).toEqual([{
        problemId: "problem-1",
        section: "Listening",
        orderIndex: 0,
        points: undefined,
      }]);
      expect(data).not.toHaveProperty("sections");
      expect(data).not.toHaveProperty("audioUrl");
      expect(data).not.toHaveProperty("transcript");
      expect(data).not.toHaveProperty("metadata");
      expect(JSON.stringify(data)).not.toContain("LEGACY_TRANSCRIPT_SENTINEL");
    },
  );

  it.each(["LIVE", "SCHEDULED", "ENDED", "ARCHIVED"] as const)(
    "rejects legacy status transition to %s when persisted standalone sections exist",
    async (status) => {
      mocks.contestSectionFindFirst.mockResolvedValue({ id: "section-1" });

      const result = await updateContest("contest-1", {
        ...legacyMutationInput,
        status,
        startsAt: status === "SCHEDULED" ? new Date("2099-01-01T00:00:00.000Z") : null,
      }, "admin-1");

      expect(result).toEqual({
        ok: false,
        kind: "validation",
        message: "Hãy xuất bản contest có section độc lập từ trình dựng contest.",
      });
      expect(mocks.contestUpdate).not.toHaveBeenCalled();
    },
  );

  it.each(["SCHEDULED", "LIVE", "ENDED", "ARCHIVED"] as const)(
    "rejects a legacy edit or downgrade when the persisted standalone contest is %s",
    async (persistedStatus) => {
      mocks.contestSectionFindFirst.mockResolvedValue({ id: "section-1" });
      mocks.contestFindUnique.mockResolvedValue({ status: persistedStatus });

      const result = await updateContest("contest-1", legacyMutationInput, "admin-1");

      expect(result).toEqual({
        ok: false,
        kind: "validation",
        message: "Hãy xuất bản contest có section độc lập từ trình dựng contest.",
      });
      expect(mocks.sharePublishedProblems).not.toHaveBeenCalled();
      expect(mocks.contestUpdate).not.toHaveBeenCalled();
    },
  );

  it("preserves legacy repair while the persisted standalone contest and requested state are both DRAFT", async () => {
    mocks.contestSectionFindFirst.mockResolvedValue({ id: "section-1" });
    mocks.contestFindUnique.mockResolvedValue({ status: "DRAFT" });

    const result = await updateContest("contest-1", legacyMutationInput, "admin-1");

    expect(result).toEqual({ ok: true, contest: { id: "contest-1" } });
    expect(mocks.contestUpdate).toHaveBeenCalledOnce();
  });
});
