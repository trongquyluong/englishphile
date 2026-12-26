import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  getContestListeningTranscriptReviews,
  getDiagnosticListeningTranscriptReviews,
  practiceSnapshotTranscripts,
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

function snapshot(questionId: string, listeningMetadataValue: unknown = listeningMetadata()) {
  return { questionId, reviewSnapshot: { version: 1, revision: questionId, listening: true, listeningMetadata: listeningMetadataValue } };
}

function createDb() {
  return {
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
    expect(practiceSnapshotTranscripts("ACCEPTED", [snapshot("q")])).toEqual([]);
    expect(await getDiagnosticListeningTranscriptReviews({ attemptId: "a", userId: "u" }, db)).toEqual([]);
    expect(await getContestListeningTranscriptReviews({ attemptId: "a", contestId: "c", userId: "u" }, db)).toEqual([]);
    expect(db.diagnosticAttempt.findFirst).not.toHaveBeenCalled();
    expect(db.contestAttempt.findFirst).not.toHaveBeenCalled();
  });

  it("projects only saved listening metadata and never includes its private fields", () => {
    const result = practiceSnapshotTranscripts("ACCEPTED", [snapshot("q")]);
    expect(result).toEqual([{
      partLabel: "Part 1", languageTag: "en", transcript: "Speaker A: Hello.\nSpeaker B: Hi.",
    }]);
    expect(JSON.stringify(result)).not.toMatch(/assetRef|evidenceRef|rights|answer|correct|byteLength|durationMs|attribution/i);
    expect(practiceSnapshotTranscripts("IN_PROGRESS", [snapshot("q")])).toEqual([]);
    expect(practiceSnapshotTranscripts("ACCEPTED", [{ questionId: "legacy", reviewSnapshot: null }])).toEqual([]);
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
  ])("fails the complete repeated-asset group on conflicting %s", (_label, mutate) => {
    const conflicting = listeningMetadata();
    mutate(conflicting);
    expect(practiceSnapshotTranscripts("PARTIAL", [snapshot("q-1"), snapshot("q-2", conflicting)])).toEqual([]);
  });

  it("hides an absent transcript and shows the reviewed text when supplied for the same recording", () => {
    const present = listeningMetadata();
    const missing = { listening: { ...present.listening, transcript: null } };
    expect(practiceSnapshotTranscripts("PARTIAL", [snapshot("q-1", missing)])).toEqual([]);
    expect(practiceSnapshotTranscripts("PARTIAL", [snapshot("q-1", missing), snapshot("q-2", present)])).toEqual([
      { partLabel: present.listening.partLabel, languageTag: "en", transcript: present.listening.transcript.text },
    ]);
  });

  it("fails an unavailable repeated-asset group and never invokes inherited or accessor fields", () => {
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
    expect(practiceSnapshotTranscripts("NEEDS_REVIEW", [snapshot("q-1"), snapshot("q-2", invalid)])).toEqual([]);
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
