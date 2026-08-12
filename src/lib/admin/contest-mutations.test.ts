import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({ transaction: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: database.transaction } }));

import {
  createContestSection,
  createContestSectionWithQuestions,
  createContestQuestion,
  deleteContestQuestion,
  deleteContestSection,
  getContestPublishErrors,
  publishContestAtomically,
  updateContestQuestion,
  updateContestSection,
} from "@/lib/admin/contest-mutations";
import { ADMIN_RESOURCE_UNAVAILABLE } from "@/lib/admin/mutation-locks";
import { ContentAdminTransactionAuthorizationError } from "@/lib/auth/content-admin-transaction";

function questionInput() {
  return {
    orderIndex: 0,
    type: "MCQ" as const,
    prompt: "Choose the answer.",
    optionsJson: [{ id: "A", text: "Answer" }],
    answerJson: { correctOptionId: "A" },
    points: 1,
  };
}

function listeningMetadata(assetRef = "/media/listening/pilot-001/dialogue-01-v1.mp3") {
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

function listeningQuestion(type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER" = "LISTENING_MCQ") {
  return type === "LISTENING_MCQ"
    ? {
        id: "question-a",
        type,
        prompt: "What does the speaker say?",
        optionsJson: [
          { id: "A", text: "Hello" },
          { id: "B", text: "Goodbye" },
          { id: "C", text: "Thanks" },
        ],
        answerJson: { correctOptionId: "A" },
      }
    : {
        id: "question-a",
        type,
        prompt: "What word do you hear?",
        optionsJson: null,
        answerJson: { acceptedAnswers: ["hello"] },
      };
}

function contestWithListening(overrides: Record<string, unknown> = {}) {
  return {
    id: "contest-a",
    title: "Listening contest",
    startsAt: null,
    endsAt: null,
    durationMinutes: 120,
    sections: [{
      id: "section-a",
      title: "Listening",
      skillType: "LISTENING",
      audioUrl: null,
      transcript: null,
      metadata: listeningMetadata(),
      questions: [listeningQuestion()],
    }],
    ...overrides,
  } as never;
}

function transactionWith(overrides: Record<string, unknown> = {}) {
  let resourceRows: Array<{ id: string }> = [{ id: "contest-a" }];
  const tx = {
    $queryRaw: vi.fn().mockImplementation(async (query: unknown) => {
      const sql = Array.isArray(query)
        ? query.join("?")
        : Array.isArray((query as { strings?: unknown[] })?.strings)
          ? (query as { strings: unknown[] }).strings.join("?")
          : String(query);
      return sql.includes('FROM "User"')
        ? [{ id: "admin-a", email: "admin@example.test", role: "ADMIN" }]
        : resourceRows;
    }),
    contestSection: {
      create: vi.fn().mockResolvedValue({ id: "section-a" }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      findFirst: vi.fn().mockResolvedValue({ id: "section-a" }),
    },
    contestQuestion: {
      create: vi.fn().mockResolvedValue({ id: "question-a" }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    contest: {
      findUnique: vi.fn().mockResolvedValue({ status: "DRAFT" }),
      update: vi.fn().mockResolvedValue({ id: "contest-a" }),
    },
    ...overrides,
  };
  Object.assign(tx, { setResourceRows: (rows: Array<{ id: string }>) => { resourceRows = rows; } });
  database.transaction.mockImplementation(async (callback) => callback(tx));
  return tx;
}

describe("contest admin parent binding (production helpers with mocked Prisma transaction)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts a section only when the scoped update matches Contest A", async () => {
    const tx = transactionWith();
    const result = await updateContestSection("contest-a", "section-a", {
      title: "Section A",
      skillType: "READING",
      orderIndex: 0,
    }, "admin-a");
    expect(result.ok).toBe(true);
    expect(tx.contestSection.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "section-a", contestId: "contest-a" },
    }));
  });

  it("rejects a Contest B section without mutating it through Contest A", async () => {
    const tx = transactionWith();
    tx.contestSection.updateMany.mockResolvedValue({ count: 0 });
    tx.contestSection.deleteMany.mockResolvedValue({ count: 0 });
    const result = await updateContestSection("contest-a", "section-b", {
      title: "Foreign",
      skillType: "READING",
      orderIndex: 0,
    }, "admin-a");
    expect(result).toEqual({ ok: false, message: ADMIN_RESOURCE_UNAVAILABLE });
    expect(await deleteContestSection("contest-a", "section-b", "admin-a")).toEqual({ ok: false, message: ADMIN_RESOURCE_UNAVAILABLE });
  });

  it("scopes question update and delete through Question -> Section -> Contest", async () => {
    const tx = transactionWith();
    expect((await updateContestQuestion("contest-a", "question-a", questionInput(), "admin-a")).ok).toBe(true);
    expect(tx.contestQuestion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "question-a", section: { contestId: "contest-a" } },
    }));

    expect((await deleteContestQuestion("contest-a", "question-a", "admin-a")).ok).toBe(true);
    expect(tx.contestQuestion.deleteMany).toHaveBeenCalledWith({
      where: { id: "question-a", section: { contestId: "contest-a" } },
    });
  });

  it("performs no question mutation for a cross-parent ID and uses the same public result as missing", async () => {
    const crossTx = transactionWith();
    crossTx.contestQuestion.updateMany.mockResolvedValue({ count: 0 });
    crossTx.contestQuestion.deleteMany.mockResolvedValue({ count: 0 });
    const crossParent = await updateContestQuestion("contest-a", "question-b", questionInput(), "admin-a");
    const crossDelete = await deleteContestQuestion("contest-a", "question-b", "admin-a");

    const missingTx = transactionWith();
    (missingTx as typeof missingTx & { setResourceRows(rows: Array<{ id: string }>): void }).setResourceRows([]);
    const missing = await updateContestQuestion("contest-missing", "question-missing", questionInput(), "admin-a");

    expect(crossParent).toEqual(missing);
    expect(crossParent).toEqual({ ok: false, message: ADMIN_RESOURCE_UNAVAILABLE });
    expect(crossDelete).toEqual({ ok: false, message: ADMIN_RESOURCE_UNAVAILABLE });
    expect(missingTx.contestQuestion.updateMany).not.toHaveBeenCalled();
  });

  it("rejects question creation under a section from another contest", async () => {
    const tx = transactionWith();
    tx.contestSection.findFirst.mockResolvedValue(null);
    const result = await createContestQuestion("contest-a", "section-b", questionInput(), "admin-a");
    expect(result).toEqual({ ok: false, message: ADMIN_RESOURCE_UNAVAILABLE });
    expect(tx.contestQuestion.create).not.toHaveBeenCalled();
  });

  it("denies a downgraded principal before contest lookup or child mutation", async () => {
    const tx = transactionWith();
    tx.$queryRaw.mockResolvedValue([]);
    await expect(updateContestSection("contest-a", "section-a", {
      title: "Section A",
      skillType: "READING",
      orderIndex: 0,
    }, "deleted-admin")).rejects.toBeInstanceOf(ContentAdminTransactionAuthorizationError);
    expect(tx.contestSection.updateMany).not.toHaveBeenCalled();
  });

  it("publishes a valid contest from the locked validation snapshot", async () => {
    const tx = transactionWith();
    tx.contest.findUnique.mockResolvedValue({
      id: "contest-a",
      title: "Contest",
      startsAt: null,
      sections: [{
        id: "section-a",
        title: "Section",
        skillType: "READING",
        audioUrl: null,
        questions: [{ id: "question-a", type: "MCQ", prompt: "Prompt", optionsJson: [{ id: "A" }], answerJson: { correctOptionId: "A" } }],
      }],
    });
    const result = await publishContestAtomically("contest-a", "admin-a", new Date("2026-01-01T00:00:00Z"));
    expect(result).toEqual({ ok: true, contestId: "contest-a", status: "LIVE" });
    expect(tx.contest.update).toHaveBeenCalledWith({ where: { id: "contest-a" }, data: { status: "LIVE" } });
  });

  it("does not represent an invalid locked snapshot as a successful publish", async () => {
    const tx = transactionWith();
    tx.contest.findUnique.mockResolvedValue({ id: "contest-a", title: "Contest", startsAt: null, sections: [] });
    const result = await publishContestAtomically("contest-a", "admin-a");
    expect(result.ok).toBe(false);
    expect(tx.contest.update).not.toHaveBeenCalled();
  });

  it("rejects every standalone child mutation after the contest leaves DRAFT", async () => {
    const tx = transactionWith();
    tx.contest.findUnique.mockResolvedValue({ status: "LIVE" });
    const sectionInput = { title: "Section", skillType: "READING" as const, orderIndex: 0 };

    const results = await Promise.all([
      createContestSection("contest-a", sectionInput, "admin-a"),
      createContestSectionWithQuestions("contest-a", sectionInput, [], "admin-a"),
      updateContestSection("contest-a", "section-a", sectionInput, "admin-a"),
      deleteContestSection("contest-a", "section-a", "admin-a"),
      createContestQuestion("contest-a", "section-a", questionInput(), "admin-a"),
      updateContestQuestion("contest-a", "question-a", questionInput(), "admin-a"),
      deleteContestQuestion("contest-a", "question-a", "admin-a"),
    ]);

    expect(results).toEqual(Array.from({ length: 7 }, () => ({
      ok: false,
      message: "Chỉ có thể sửa section và câu hỏi khi contest ở trạng thái bản nháp.",
    })));
    expect(tx.contestSection.updateMany).not.toHaveBeenCalled();
    expect(tx.contestSection.deleteMany).not.toHaveBeenCalled();
    expect(tx.contestQuestion.create).not.toHaveBeenCalled();
    expect(tx.contestQuestion.updateMany).not.toHaveBeenCalled();
    expect(tx.contestQuestion.deleteMany).not.toHaveBeenCalled();
  });

  it("accepts complete canonical MCQ and short-answer Listening contracts", () => {
    const contest = contestWithListening();
    (contest as { sections: Array<{ questions: unknown[] }> }).sections[0].questions.push(
      listeningQuestion("LISTENING_SHORT_ANSWER"),
    );
    expect(getContestPublishErrors(contest)).toEqual([]);
  });

  it.each([
    ["version", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening, "version"); }],
    ["assetRef", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.audio, "assetRef"); }],
    ["availability", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.audio, "availability"); }],
    ["mimeType", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.audio, "mimeType"); }],
    ["byteLength", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.audio, "byteLength"); }],
    ["durationMs", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.audio, "durationMs"); }],
    ["transcript text", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.transcript, "text"); }],
    ["language tag", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.transcript, "languageTag"); }],
    ["transcript policy", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.transcript, "availabilityPolicy"); }],
    ["attribution", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.attribution, "displayText"); }],
    ["rights classification", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.rights, "classification"); }],
    ["rights evidence", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening.rights, "evidenceRef"); }],
    ["unavailable behavior", (metadata: ReturnType<typeof listeningMetadata>) => { Reflect.deleteProperty(metadata.listening, "unavailableBehavior"); }],
  ])("blocks a Listening section missing required descriptor field %s", (_label, mutate) => {
    const metadata = listeningMetadata();
    mutate(metadata);
    const contest = contestWithListening();
    (contest as { sections: Array<{ metadata: unknown }> }).sections[0].metadata = metadata;
    expect(getContestPublishErrors(contest)).not.toEqual([]);
  });

  it.each(["UNAVAILABLE", "ARCHIVED"])("blocks media availability %s", (availability) => {
    const metadata = listeningMetadata();
    metadata.listening.audio.availability = availability;
    const contest = contestWithListening();
    (contest as { sections: Array<{ metadata: unknown }> }).sections[0].metadata = metadata;
    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain("AVAILABLE");
  });

  it("uses a fixed Vietnamese blocker for legacy-only Listening repair data", () => {
    const contest = contestWithListening();
    Object.assign((contest as { sections: Array<Record<string, unknown>> }).sections[0], {
      metadata: null,
      audioUrl: "/legacy/audio.mp3",
      transcript: "LEGACY_TRANSCRIPT_SENTINEL",
    });
    const serialized = JSON.stringify(getContestPublishErrors(contest));
    expect(serialized).toContain("Dữ liệu Listening cũ không phải bằng chứng xuất bản");
    expect(serialized).not.toContain("LEGACY_TRANSCRIPT_SENTINEL");
    expect(serialized).not.toContain("/legacy/audio.mp3");
  });

  it("enforces the canonical MCQ answer/options contract", () => {
    const contest = contestWithListening();
    const question = (contest as { sections: Array<{ questions: Array<Record<string, unknown>> }> }).sections[0].questions[0];
    question.optionsJson = [{ id: "A", text: "Only one" }];
    question.answerJson = { correctOptionId: "D" };
    const messages = getContestPublishErrors(contest).map((error) => error.message).join(" ");
    expect(messages).toContain("3 hoặc 4");
    expect(messages).toContain("correctOptionId");
  });

  it("enforces the canonical short-answer accepted-answer contract", () => {
    const contest = contestWithListening();
    (contest as { sections: Array<{ questions: unknown[] }> }).sections[0].questions = [{
      ...listeningQuestion("LISTENING_SHORT_ANSWER"),
      answerJson: { accepted: ["legacy alias"] },
    }];
    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain("acceptedAnswers");
  });

  it.each([
    ["generic MCQ", {
      id: "question-generic-mcq",
      type: "MCQ",
      prompt: "Generic MCQ must not be accepted in Listening.",
      optionsJson: [{ id: "A", text: "Answer" }],
      answerJson: { correctOptionId: "A" },
    }],
    ["generic short answer", {
      id: "question-generic-short",
      type: "SHORT_ANSWER",
      prompt: "Generic short answer must not be accepted in Listening.",
      optionsJson: null,
      answerJson: { acceptedAnswers: ["answer"] },
    }],
    ["unsupported question type", {
      id: "question-writing",
      type: "WRITING_PROMPT",
      prompt: "Writing must not be accepted in Listening.",
      optionsJson: null,
      answerJson: null,
    }],
  ])("blocks %s inside a LISTENING section", (_label, question) => {
    const contest = contestWithListening();
    (contest as { sections: Array<{ questions: unknown[] }> }).sections[0].questions = [question];

    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain(
      "Section Listening chỉ chấp nhận LISTENING_MCQ hoặc LISTENING_SHORT_ANSWER",
    );
  });

  it("blocks conflicting canonical descriptors that reuse one assetRef", () => {
    const conflicting = listeningMetadata();
    conflicting.listening.transcript.text = "A different transcript for the same bytes.";
    const contest = contestWithListening();
    (contest as { sections: Array<Record<string, unknown>> }).sections.push({
      id: "section-b",
      title: "Listening B",
      skillType: "LISTENING",
      audioUrl: null,
      transcript: null,
      metadata: conflicting,
      questions: [{ ...listeningQuestion(), id: "question-b" }],
    });
    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain(
      "cùng assetRef nhưng descriptor không đồng nhất",
    );
  });

  it("compares validated descriptor fields exactly instead of trimming them through form projection", () => {
    const first = listeningMetadata();
    first.listening.transcript.text = "Line";
    const second = listeningMetadata();
    second.listening.transcript.text = " Line ";
    const contest = contestWithListening();
    (contest as { sections: Array<Record<string, unknown>> }).sections[0].metadata = first;
    (contest as { sections: Array<Record<string, unknown>> }).sections.push({
      id: "section-b",
      title: "Listening B",
      skillType: "LISTENING",
      audioUrl: null,
      transcript: null,
      metadata: second,
      questions: [{ ...listeningQuestion(), id: "question-b" }],
    });

    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain(
      "cùng assetRef nhưng descriptor không đồng nhất",
    );
  });

  it("preserves the existing shallow validation behavior for non-Listening contests", () => {
    const contest = contestWithListening();
    Object.assign((contest as { sections: Array<Record<string, unknown>> }).sections[0], {
      title: "Reading",
      skillType: "READING",
      metadata: null,
      questions: [{ id: "question-a", type: "MCQ", prompt: "Prompt", optionsJson: [{ id: "A" }], answerJson: { correctOptionId: "A" } }],
    });
    expect(getContestPublishErrors(contest)).toEqual([]);
  });

  it("fails closed when a Listening question is placed in a differently labelled section", () => {
    const contest = contestWithListening();
    Object.assign((contest as { sections: Array<Record<string, unknown>> }).sections[0], {
      skillType: "READING",
      metadata: null,
    });
    expect(getContestPublishErrors(contest).map((error) => error.message).join(" ")).toContain(
      "metadata.listening",
    );
  });

  it("rechecks incomplete Listening metadata after the contest lock and never activates it", async () => {
    const tx = transactionWith();
    const lockedSnapshot = contestWithListening();
    (lockedSnapshot as { sections: Array<{ metadata: unknown }> }).sections[0].metadata = { listening: { version: 1 } };
    tx.contest.findUnique.mockResolvedValue(lockedSnapshot);

    const result = await publishContestAtomically("contest-a", "admin-a");

    expect(result).toMatchObject({ ok: false, validationErrors: expect.any(Array) });
    expect(tx.contest.findUnique).toHaveBeenCalledAfter(tx.$queryRaw);
    expect(tx.contest.update).not.toHaveBeenCalled();
  });

  it("allows incomplete canonical Listening repair only while the locked contest is DRAFT", async () => {
    const tx = transactionWith();
    tx.contest.findUnique.mockResolvedValue({ status: "DRAFT" });
    const input = {
      title: "Listening",
      skillType: "LISTENING" as const,
      orderIndex: 0,
      metadata: { listening: { version: 1 } },
    };

    expect((await updateContestSection("contest-a", "section-a", input, "admin-a")).ok).toBe(true);
    tx.contest.findUnique.mockResolvedValue({ status: "LIVE" });
    expect(await updateContestSection("contest-a", "section-a", input, "admin-a")).toEqual({
      ok: false,
      message: "Chỉ có thể sửa section và câu hỏi khi contest ở trạng thái bản nháp.",
    });
  });
});
