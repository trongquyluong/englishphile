import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedContest } from "@/lib/import/excel-contest-parser";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  updateSection: vi.fn(),
  revalidate: vi.fn(),
  redirect: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT"); }),
}));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/admin/contest-mutations", () => ({
  archiveContestAtomically: vi.fn(),
  createContestQuestion: vi.fn(),
  createContestSection: vi.fn(),
  createContestSectionWithQuestions: vi.fn(),
  deleteContestQuestion: vi.fn(),
  deleteContestSection: vi.fn(),
  getContestPublishErrors: vi.fn(),
  publishContestAtomically: vi.fn(),
  updateContestQuestion: vi.fn(),
  updateContestSection: mocks.updateSection,
}));
vi.mock("@/lib/admin/mutation-locks", () => ({
  ADMIN_RESOURCE_UNAVAILABLE: "Tài nguyên không tồn tại hoặc không còn khả dụng.",
  lockContestForAdminMutation: vi.fn(),
}));

import {
  importContestFromParsedAction,
  updateSectionAction,
} from "@/app/admin/contests-builder/actions";

function listeningSectionForm() {
  const form = new FormData();
  form.set("contestId", "contest-a");
  form.set("sectionId", "section-a");
  form.set("title", "Listening");
  form.set("skillType", "LISTENING");
  form.set("orderIndex", "2");
  form.set("audioUrl", "/legacy/repair.mp3");
  form.set("transcript", "LEGACY_REPAIR_TRANSCRIPT");
  form.set("assetRef", "/media/listening/pilot-001/dialogue-01-v1.mp3");
  form.set("availability", "AVAILABLE");
  form.set("mimeType", "audio/mpeg");
  form.set("byteLength", "2457600");
  form.set("durationMs", "92000");
  form.set("transcriptText", "Canonical transcript");
  form.set("transcriptLanguageTag", "en");
  form.set("transcriptPolicy", "AFTER_SUBMISSION");
  form.set("attributionText", "Produced by Englishphile.");
  form.set("rightsClassification", "OWNED");
  form.set("evidenceRef", "rights:listening/pilot-001/dialogue-01/v1");
  form.set("unavailableBehavior", "BLOCK_PROBLEM");
  return form;
}

function legacySpreadsheetContest(): ParsedContest {
  return {
    info: {
      title: "Legacy Listening import",
      description: null,
      visibility: "PUBLIC",
      accessCode: null,
      startAt: null,
      endAt: null,
      durationMinutes: 120,
    },
    sections: [{
      sectionId: "listening-1",
      orderIndex: 0,
      sectionType: "LISTENING",
      title: "Listening",
      instructions: null,
      questionCount: 1,
      totalPoints: 1,
      audioUrl: "/legacy/audio.mp3",
      transcriptAdminOnly: "LEGACY_SPREADSHEET_TRANSCRIPT",
      passageText: null,
      essayType: null,
      targetWordCount: null,
      notes: null,
    }],
    questions: [{
      sectionId: "listening-1",
      questionId: "question-1",
      orderIndex: 0,
      questionType: "LISTENING_MCQ",
      prompt: "What do you hear?",
      optionA: "One",
      optionB: "Two",
      optionC: "Three",
      optionD: null,
      correctAnswer: "A",
      acceptedAnswers: null,
      rootWord: null,
      points: 1,
      explanation: null,
      notes: null,
    }],
  };
}

describe("standalone contest Listening admin actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ id: "admin-a", role: "ADMIN", email: "admin@example.test" });
    mocks.redirect.mockImplementation(() => { throw new Error("NEXT_REDIRECT"); });
    mocks.updateSection.mockResolvedValue({ ok: true, contestId: "contest-a" });
  });

  it("saves canonical metadata separately from unchanged legacy repair hints", async () => {
    await expect(updateSectionAction(listeningSectionForm())).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.updateSection).toHaveBeenCalledWith(
      "contest-a",
      "section-a",
      expect.objectContaining({
        audioUrl: "/legacy/repair.mp3",
        transcript: "LEGACY_REPAIR_TRANSCRIPT",
        metadata: {
          listening: expect.objectContaining({
            version: 1,
            audio: expect.objectContaining({
              assetRef: "/media/listening/pilot-001/dialogue-01-v1.mp3",
              byteLength: 2457600,
            }),
            transcript: expect.objectContaining({ text: "Canonical transcript" }),
          }),
        },
      }),
      "admin-a",
    );
  });

  it("imports spreadsheet Listening values only into legacy DRAFT repair fields", async () => {
    const sectionCreate = vi.fn().mockResolvedValue({ id: "section-a" });
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "admin-a", email: "admin@example.test", role: "ADMIN" }]),
      contest: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "contest-a" }),
      },
      contestSection: { create: sectionCreate },
      contestQuestion: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    mocks.transaction.mockImplementation(async (callback) => callback(tx));

    await expect(importContestFromParsedAction(legacySpreadsheetContest())).resolves.toEqual({
      ok: true,
      contestId: "contest-a",
    });

    expect(tx.contest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "DRAFT" }),
    });
    const sectionData = sectionCreate.mock.calls[0][0].data;
    expect(sectionData).toMatchObject({
      skillType: "LISTENING",
      audioUrl: "/legacy/audio.mp3",
      transcript: "LEGACY_SPREADSHEET_TRANSCRIPT",
    });
    expect(sectionData).not.toHaveProperty("metadata");
    expect(JSON.stringify(sectionData)).not.toContain("metadata.listening");
  });
});
