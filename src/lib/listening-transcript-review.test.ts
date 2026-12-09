import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  getContestListeningTranscriptReviews,
  getDiagnosticListeningTranscriptReviews,
  getPracticeListeningTranscriptReviews,
  type ListeningTranscriptReviewDb,
} from "@/lib/listening-transcript-review";

const completedAt = new Date("2026-08-09T10:00:00.000Z");

function listeningMetadata(
  assetRef = "/media/listening/pilot-001/dialogue-01-v1.mp3",
) {
  return {
    listening: {
      version: 1,
      partLabel: "Part 1",
      audio: {
        assetRef,
        availability: "AVAILABLE",
        mimeType: "audio/mpeg",
        byteLength: 2_457_600,
        durationMs: 92_000,
      },
      transcript: {
        text: "Speaker A: Hello.\nSpeaker B: Hi.",
        languageTag: "en",
        availabilityPolicy: "AFTER_SUBMISSION",
      },
      attribution: { displayText: "Produced by Englishphile." },
      rights: {
        classification: "OWNED",
        evidenceRef: "rights:listening/pilot-001/dialogue-01/v1",
      },
      unavailableBehavior: "BLOCK_PROBLEM",
    },
  };
}

function publishedQuestion(
  id: string,
  problemId: string,
  metadata: unknown = listeningMetadata(),
) {
  return {
    id,
    problemId,
    type: "LISTENING_MCQ",
    contentStatus: "PUBLISHED",
    metadata,
    problem: { contentStatus: "PUBLISHED" },
  };
}

function contestSection(
  id: string,
  metadata: unknown = listeningMetadata(),
) {
  return {
    id,
    contestId: "contest-1",
    skillType: "LISTENING",
    metadata,
    questions: [{ id: "section-question-1", type: "LISTENING_SHORT_ANSWER" }],
  };
}

function createDb() {
  return {
    submission: { findFirst: vi.fn().mockResolvedValue(null) },
    diagnosticAttempt: { findFirst: vi.fn().mockResolvedValue(null) },
    contestAttempt: { findFirst: vi.fn().mockResolvedValue(null) },
    question: { findMany: vi.fn().mockResolvedValue([]) },
    contestSection: { findMany: vi.fn().mockResolvedValue([]) },
  } satisfies ListeningTranscriptReviewDb;
}

describe("authorized Listening transcript review loaders", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("LISTENING_LEARNER_ENABLED", "1"); });
  afterEach(() => vi.unstubAllEnvs());

  it("does not read or disclose transcripts when learner Listening is disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const db = createDb();
    expect(await getPracticeListeningTranscriptReviews({ submissionId: "s", userId: "u" }, db)).toEqual([]);
    expect(await getDiagnosticListeningTranscriptReviews({ attemptId: "a", userId: "u" }, db)).toEqual([]);
    expect(await getContestListeningTranscriptReviews({ attemptId: "a", contestId: "c", userId: "u" }, db)).toEqual([]);
    expect(db.submission.findFirst).not.toHaveBeenCalled();
    expect(db.diagnosticAttempt.findFirst).not.toHaveBeenCalled();
    expect(db.contestAttempt.findFirst).not.toHaveBeenCalled();
  });

  it("returns the exact safe DTO for an owned persisted practice submission", async () => {
    const db = createDb();
    db.submission.findFirst.mockResolvedValue({
      id: "submission-1",
      userId: "user-1",
      problemId: "problem-1",
      status: "ACCEPTED",
      submissionAnswers: [{ questionId: "question-1" }],
    });
    db.question.findMany.mockResolvedValue([
      publishedQuestion("question-1", "problem-1"),
    ]);

    const result = await getPracticeListeningTranscriptReviews(
      { submissionId: "submission-1", userId: "user-1" },
      db,
    );

    expect(result).toEqual([{
      partLabel: "Part 1",
      languageTag: "en",
      transcript: "Speaker A: Hello.\nSpeaker B: Hi.",
    }]);
    expect(JSON.stringify(result)).not.toMatch(
      /assetRef|evidenceRef|rights|answer|correct|byteLength|durationMs|attribution/i,
    );
    expect(db.submission.findFirst).toHaveBeenCalledWith({
      where: { id: "submission-1", userId: "user-1" },
      select: {
        status: true,
        problemId: true,
        submissionAnswers: {
          select: { questionId: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
    });
    expect(db.question.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["question-1"] },
        problemId: "problem-1",
        type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] },
        contentStatus: "PUBLISHED",
        problem: { contentStatus: "PUBLISHED" },
      },
      select: {
        id: true,
        problemId: true,
        type: true,
        contentStatus: true,
        metadata: true,
        problem: { select: { contentStatus: true } },
      },
    });
  });

  it("keeps the archived transcript for the owner’s finished independent practice only", async () => {
    const db = createDb();
    db.submission.findFirst.mockResolvedValue({
      status: "ACCEPTED",
      problemId: "problem-1",
      submissionAnswers: [{ questionId: "q-1" }, { questionId: "q-unpublished" }],
    });
    db.question.findMany.mockResolvedValue([
      { ...publishedQuestion("q-1", "problem-1"), contentStatus: "ARCHIVED", problem: { contentStatus: "ARCHIVED" } },
      { ...publishedQuestion("q-unpublished", "problem-1"), contentStatus: "NEEDS_REVIEW", problem: { contentStatus: "ARCHIVED" } },
    ]);

    const request = { submissionId: "s-1", userId: "owner", archivedPractice: true };
    await expect(getPracticeListeningTranscriptReviews(request, db)).resolves.toEqual([{
      partLabel: "Part 1", languageTag: "en", transcript: "Speaker A: Hello.\nSpeaker B: Hi.",
    }]);
    expect(db.submission.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: "s-1", userId: "owner", mode: { in: ["SINGLE_PROBLEM", "RANDOM_PRACTICE"] },
        problem: { contentStatus: "ARCHIVED" },
      },
    }));
    expect(db.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        contentStatus: { in: ["PUBLISHED", "ARCHIVED"] }, problem: { contentStatus: "ARCHIVED" },
      }),
    }));

    db.submission.findFirst.mockResolvedValueOnce(null);
    await expect(getPracticeListeningTranscriptReviews({ ...request, userId: "another-learner" }, db)).resolves.toEqual([]);
    expect(db.question.findMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["missing", null],
    ["foreign", null],
    ["incomplete", {
      id: "submission-1",
      userId: "user-1",
      problemId: "problem-1",
      status: "IN_PROGRESS",
      submissionAnswers: [{ questionId: "question-1" }],
    }],
  ])("fails closed for a %s practice submission", async (_label, submission) => {
    const db = createDb();
    db.submission.findFirst.mockResolvedValue(submission);

    await expect(getPracticeListeningTranscriptReviews(
      { submissionId: "submission-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
    expect(db.question.findMany).not.toHaveBeenCalled();
  });

  it("requires an owned finalized diagnostic attempt with completedAt", async () => {
    const db = createDb();
    db.diagnosticAttempt.findFirst.mockResolvedValue({
      id: "attempt-1",
      userId: "user-1",
      status: "COMPLETED",
      completedAt,
      recommendationJson: { questionIds: ["question-2", "question-1"] },
    });
    db.question.findMany.mockResolvedValue([
      publishedQuestion(
        "question-1",
        "problem-1",
        listeningMetadata("/media/listening/pilot-001/second-v1.mp3"),
      ),
      publishedQuestion("question-2", "problem-2"),
    ]);

    const result = await getDiagnosticListeningTranscriptReviews(
      { attemptId: "attempt-1", userId: "user-1" },
      db,
    );

    expect(result.map((item) => item.transcript)).toEqual([
      "Speaker A: Hello.\nSpeaker B: Hi.",
      "Speaker A: Hello.\nSpeaker B: Hi.",
    ]);
    expect(db.diagnosticAttempt.findFirst).toHaveBeenCalledWith({
      where: { id: "attempt-1", userId: "user-1" },
      select: {
        status: true,
        completedAt: true,
        recommendationJson: true,
      },
    });
    expect(db.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: ["question-2", "question-1"] } }),
    }));
  });

  it.each([
    ["foreign or missing", null],
    ["in progress", { status: "IN_PROGRESS", completedAt, recommendationJson: { questionIds: ["question-1"] } }],
    ["missing completion timestamp", { status: "COMPLETED", completedAt: null, recommendationJson: { questionIds: ["question-1"] } }],
    ["missing recorded IDs", { status: "NEEDS_REVIEW", completedAt, recommendationJson: null }],
  ])("fails closed for a diagnostic attempt that is %s", async (_label, attempt) => {
    const db = createDb();
    db.diagnosticAttempt.findFirst.mockResolvedValue(attempt);

    await expect(getDiagnosticListeningTranscriptReviews(
      { attemptId: "attempt-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
    expect(db.question.findMany).not.toHaveBeenCalled();
  });

  it("reads only persisted contest problem and section question IDs after submission", async () => {
    const db = createDb();
    db.contestAttempt.findFirst.mockResolvedValue({
      id: "attempt-1",
      contestId: "contest-1",
      userId: "user-1",
      status: "SUBMITTED",
      submittedAt: completedAt,
      answersJson: {
        version: 1,
        problems: [{
          problemId: "problem-1",
          results: [{ questionId: "problem-question-1" }],
        }],
        sectionResults: [{
          sectionId: "section-1",
          results: [{ questionId: "section-question-1" }],
        }],
      },
    });
    db.question.findMany.mockResolvedValue([
      publishedQuestion("problem-question-1", "problem-1"),
    ]);
    db.contestSection.findMany.mockResolvedValue([
      contestSection(
        "section-1",
        listeningMetadata("/media/listening/pilot-001/section-v1.mp3"),
      ),
    ]);

    const result = await getContestListeningTranscriptReviews(
      { attemptId: "attempt-1", contestId: "contest-1", userId: "user-1" },
      db,
    );

    expect(result).toHaveLength(2);
    expect(db.contestAttempt.findFirst).toHaveBeenCalledWith({
      where: {
        id: "attempt-1",
        contestId: "contest-1",
        userId: "user-1",
      },
      select: { status: true, submittedAt: true, answersJson: true },
    });
    expect(db.question.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [{ id: { in: ["problem-question-1"] }, problemId: "problem-1" }],
      }),
    }));
    expect(db.contestSection.findMany).toHaveBeenCalledWith({
      where: {
        contestId: "contest-1",
        OR: [{
          id: "section-1",
          questions: {
            some: {
              id: { in: ["section-question-1"] },
              type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] },
            },
          },
        }],
      },
      select: {
        id: true,
        contestId: true,
        skillType: true,
        metadata: true,
        questions: {
          where: {
            id: { in: ["section-question-1"] },
            type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] },
          },
          select: { id: true, type: true },
        },
      },
    });
  });

  it.each([
    ["foreign or missing", null],
    ["in progress", { status: "IN_PROGRESS", submittedAt: completedAt, answersJson: {} }],
    ["missing submission timestamp", { status: "LATE", submittedAt: null, answersJson: {} }],
    ["missing persistence", { status: "NEEDS_REVIEW", submittedAt: completedAt, answersJson: null }],
  ])("fails closed for a contest attempt that is %s", async (_label, attempt) => {
    const db = createDb();
    db.contestAttempt.findFirst.mockResolvedValue(attempt);

    await expect(getContestListeningTranscriptReviews(
      { attemptId: "attempt-1", contestId: "contest-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
    expect(db.question.findMany).not.toHaveBeenCalled();
    expect(db.contestSection.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ["question", "ARCHIVED", "PUBLISHED"],
    ["problem", "PUBLISHED", "NEEDS_REVIEW"],
  ])("does not disclose an unavailable %s", async (_label, questionStatus, problemStatus) => {
    const db = createDb();
    db.submission.findFirst.mockResolvedValue({
      status: "WRONG_ANSWER",
      problemId: "problem-1",
      submissionAnswers: [{ questionId: "question-1" }],
    });
    db.question.findMany.mockResolvedValue([{
      ...publishedQuestion("question-1", "problem-1"),
      contentStatus: questionStatus,
      problem: { contentStatus: problemStatus },
    }]);

    await expect(getPracticeListeningTranscriptReviews(
      { submissionId: "submission-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
  });

  it("deduplicates an identical asset and preserves first-recorded asset order", async () => {
    const db = createDb();
    db.diagnosticAttempt.findFirst.mockResolvedValue({
      status: "NEEDS_REVIEW",
      completedAt,
      recommendationJson: { questionIds: ["q-b", "q-a", "q-b-copy"] },
    });
    const firstAsset = listeningMetadata("/media/listening/pilot-001/first-v1.mp3");
    const secondAsset = listeningMetadata("/media/listening/pilot-001/second-v1.mp3");
    firstAsset.listening.partLabel = "First";
    secondAsset.listening.partLabel = "Second";
    db.question.findMany.mockResolvedValue([
      publishedQuestion("q-a", "p-a", secondAsset),
      publishedQuestion("q-b-copy", "p-b", structuredClone(firstAsset)),
      publishedQuestion("q-b", "p-b", firstAsset),
    ]);

    await expect(getDiagnosticListeningTranscriptReviews(
      { attemptId: "attempt-1", userId: "user-1" },
      db,
    )).resolves.toEqual([
      { partLabel: "First", languageTag: "en", transcript: "Speaker A: Hello.\nSpeaker B: Hi." },
      { partLabel: "Second", languageTag: "en", transcript: "Speaker A: Hello.\nSpeaker B: Hi." },
    ]);
  });

  it.each([
    ["partLabel", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.partLabel = "Part 2"; }],
    ["byteLength", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.audio.byteLength = 2_457_601; }],
    ["durationMs", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.audio.durationMs = 92_001; }],
    ["transcript", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.transcript.text = "Different transcript."; }],
    ["languageTag", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.transcript.languageTag = "en-GB"; }],
    ["attribution", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.attribution.displayText = "Different attribution."; }],
    ["rights classification", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.rights.classification = "COMMISSIONED"; }],
    ["rights evidence", (metadata: ReturnType<typeof listeningMetadata>) => { metadata.listening.rights.evidenceRef = "rights:listening/other/v1"; }],
  ])("fails the complete repeated-asset group on conflicting %s", async (_label, mutate) => {
    const db = createDb();
    db.submission.findFirst.mockResolvedValue({
      status: "PARTIAL",
      problemId: "problem-1",
      submissionAnswers: [{ questionId: "q-1" }, { questionId: "q-2" }],
    });
    const conflicting = listeningMetadata();
    mutate(conflicting);
    db.question.findMany.mockResolvedValue([
      publishedQuestion("q-1", "problem-1"),
      publishedQuestion("q-2", "problem-1", conflicting),
    ]);

    await expect(getPracticeListeningTranscriptReviews(
      { submissionId: "submission-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
  });

  it("fails an unavailable repeated-asset group and never invokes inherited or accessor fields", async () => {
    let getterCalls = 0;
    const invalidAudio = Object.create(listeningMetadata().listening.audio) as Record<string, unknown>;
    invalidAudio.assetRef = "/media/listening/pilot-001/dialogue-01-v1.mp3";
    Object.defineProperty(invalidAudio, "mimeType", {
      enumerable: true,
      get() {
        getterCalls += 1;
        throw new Error("must not run");
      },
    });
    const invalid = listeningMetadata();
    invalid.listening.audio = invalidAudio as typeof invalid.listening.audio;
    const db = createDb();
    db.submission.findFirst.mockResolvedValue({
      status: "NEEDS_REVIEW",
      problemId: "problem-1",
      submissionAnswers: [{ questionId: "q-1" }, { questionId: "q-2" }],
    });
    db.question.findMany.mockResolvedValue([
      publishedQuestion("q-1", "problem-1"),
      publishedQuestion("q-2", "problem-1", invalid),
    ]);

    await expect(getPracticeListeningTranscriptReviews(
      { submissionId: "submission-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
    expect(getterCalls).toBe(0);
  });

  it("rejects accessor-backed recorded IDs without invoking a throwing getter", async () => {
    let getterCalls = 0;
    const recommendationJson = Object.create({ questionIds: ["inherited-question"] });
    Object.defineProperty(recommendationJson, "questionIds", {
      enumerable: true,
      get() {
        getterCalls += 1;
        throw new Error("must not run");
      },
    });
    const db = createDb();
    db.diagnosticAttempt.findFirst.mockResolvedValue({
      status: "COMPLETED",
      completedAt,
      recommendationJson,
    });

    await expect(getDiagnosticListeningTranscriptReviews(
      { attemptId: "attempt-1", userId: "user-1" },
      db,
    )).resolves.toEqual([]);
    expect(getterCalls).toBe(0);
    expect(db.question.findMany).not.toHaveBeenCalled();
  });
});
