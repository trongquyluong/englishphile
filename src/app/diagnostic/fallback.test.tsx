import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type TestQuestion = {
  id: string;
  type: string;
  skillType: string;
  difficulty: string;
  rootWord: string | null;
  options: unknown;
  answer: unknown;
  prompt: string;
  metadata: unknown;
  orderIndex: number;
  contentStatus: string;
  problem: { contentStatus: string; isDiagnosticEligible: boolean; diagnosticWeight: number; skillType?: string; questionType?: string; questions?: Array<{ skillType: string; type: string; metadata: unknown }> };
};
type QuestionWhere = {
  contentStatus: string;
  problem: { contentStatus: string; isDiagnosticEligible?: boolean };
  skillType?: { in: string[] };
  type?: { in: string[] };
  id?: { notIn?: string[] };
  OR?: Array<{ type: string; skillType: string | { in: string[] } }>;
  AND?: Array<{ problem?: { is?: { questions?: { none?: unknown } } } }>;
};

const mocks = vi.hoisted(() => ({
  questions: [] as TestQuestion[],
  existing: null as Record<string, unknown> | null,
  create: vi.fn(),
  redirect: vi.fn(),
  txQuestions: vi.fn(),
  txProblems: vi.fn(),
  activeCandidateReads: 0,
  candidateReadTransactions: 0,
  writeWhileCandidateReadActive: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "learner" }) }));
vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: async () => ({ status: "allowed" }),
  RATE_LIMITS: { DIAGNOSTIC_START: () => ({}), DIAGNOSTIC_SUBMIT: () => ({}) },
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/prisma", async () => {
  const { emulateProblemAvailabilityQuery } = await import("@/lib/listening-learner-test-support");
  const findCandidates = async ({ where, take, cursor }: { where: QuestionWhere; take?: number; cursor?: { id: string } }) => {
      const rows = mocks.questions.filter((q) =>
      q.contentStatus === where.contentStatus && q.problem.contentStatus === where.problem.contentStatus &&
      (!where.problem.isDiagnosticEligible || q.problem.isDiagnosticEligible) &&
      (!where.skillType || where.skillType.in.includes(q.skillType)) &&
      (!where.type || where.type.in.includes(q.type)) &&
      (!where.OR || where.OR.some((entry) => entry.type === q.type && (typeof entry.skillType === "string" ? entry.skillType === q.skillType : entry.skillType.in.includes(q.skillType)))) &&
      (!where.id?.notIn || !where.id.notIn.includes(q.id)) &&
      (!where.AND?.some((part) => part.problem?.is?.questions?.none) || (
        (q.problem.skillType ?? q.skillType) !== "LISTENING" && !(q.problem.questionType ?? q.type).startsWith("LISTENING_") &&
        (q.problem.questions ?? [q]).every((child) => child.skillType !== "LISTENING" && !child.type.startsWith("LISTENING_") && child.metadata === null)
      )),
      );
      const offset = cursor ? rows.findIndex((q) => q.id === cursor.id) + 1 : 0;
      return rows.slice(offset, take === undefined ? undefined : offset + take)
        .map((q) => ({ ...q, problem: { ...q.problem, _count: { questions: q.problem.questions?.length ?? 1 } } }));
    };
  return {
  prisma: {
    problem: { groupBy: async () => [] },
    question: { findMany: findCandidates },
    diagnosticAttempt: {
      findFirst: async () => mocks.existing,
      count: async () => 0,
    },
    $transaction: async (fn: (tx: unknown) => unknown, options?: { isolationLevel?: string }) => {
      if (options?.isolationLevel === "RepeatableRead") {
        mocks.activeCandidateReads += 1;
        mocks.candidateReadTransactions += 1;
        try { return await fn({ question: { findMany: findCandidates } }); }
        finally { mocks.activeCandidateReads -= 1; }
      }
      if (mocks.activeCandidateReads > 0) mocks.writeWhileCandidateReadActive = true;
      return fn({
      $queryRaw: async () => [],
      question: { findMany: mocks.txQuestions },
      problem: { findMany: emulateProblemAvailabilityQuery(mocks.txProblems) },
      diagnosticAttempt: { findFirst: async () => mocks.existing, create: mocks.create },
      });
    },
  },
};
});

import DiagnosticPage from "@/app/diagnostic/page";
import { startDiagnosticAction } from "@/app/diagnostic/actions";
import { createDiagnosticAttempt, isDiagnosticSelectionReady, selectDiagnosticQuestions } from "@/lib/diagnostic";

const now = new Date("2026-08-24T00:00:00Z");
const attempt = { id: "attempt-1", status: "IN_PROGRESS", startedAt: now, completedAt: null, score: null, total: null, estimatedLevel: null, createdAt: now, updatedAt: now };
function question(id: string, type = "MCQ", skillType = "MULTIPLE_CHOICE", eligible = false) {
  return { id, type, skillType, difficulty: "B2", rootWord: null, orderIndex: 1, contentStatus: "PUBLISHED", options: [{ id: "A", text: "First" }, { id: "B", text: "Second" }, { id: "C", text: "Third" }], answer: { correctOptionId: "A" }, prompt: "Choose an answer", metadata: { listening: { version: 1, partLabel: "Part 1", audio: { assetRef: "/media/listening/pilot-001/dialogue-01-v1.mp3", availability: "AVAILABLE", mimeType: "audio/mpeg", byteLength: 2457600, durationMs: 92000 }, transcript: { text: "Transcript", languageTag: "en", availabilityPolicy: "AFTER_SUBMISSION" }, attribution: { displayText: "Produced by Englishphile." }, rights: { classification: "OWNED", evidenceRef: "rights:listening/pilot-001/dialogue-01/v1" }, unavailableBehavior: "BLOCK_PROBLEM" } }, problem: { contentStatus: "PUBLISHED", isDiagnosticEligible: eligible, diagnosticWeight: 1 } };
}
function sparseBank(count: number) {
  return Array.from({ length: count }, (_, index) => index < 8
    ? question(`mcq-${index}`)
    : question(`reading-${index}`, "READING_MCQ", "READING"));
}
async function html() {
  return renderToStaticMarkup(await DiagnosticPage({ searchParams: Promise.resolve({}) }));
}

describe("diagnostic sparse-bank readiness", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.activeCandidateReads = 0;
    mocks.candidateReadTransactions = 0;
    mocks.writeWhileCandidateReadActive = false;
    mocks.questions = [];
    mocks.existing = null;
    mocks.create.mockReset().mockResolvedValue(attempt);
    mocks.redirect.mockReset().mockImplementation((target: string) => { throw new Error(`redirect:${target}`); });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does not select Listening questions for new attempts while learner access is disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.questions = [question("listening", "LISTENING_MCQ", "LISTENING")];
    expect((await selectDiagnosticQuestions()).questions.map((item) => item.id)).not.toContain("listening");
  });

  it("excludes a candidate whose parent contains a Listening sibling without losing safe fallback", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const safe = sparseBank(13).map((q) => ({ ...q, metadata: null, problem: { ...q.problem, skillType: q.skillType, questionType: q.type, questions: [{ skillType: q.skillType, type: q.type, metadata: null }] } }));
    const mixed = { ...safe[0], id: "mixed", problem: { ...safe[0].problem, questions: [{ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: null }] } };
    mocks.questions = [mixed, ...safe];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((q) => q.id)).not.toContain("mixed");
    expect(isDiagnosticSelectionReady(selection)).toBe(true);
  });

  it("rechecks selected parent content inside creation transaction and creates no stranded attempt", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.questions = sparseBank(12).map((q) => ({ ...q, metadata: null, problem: { ...q.problem, skillType: q.skillType, questionType: q.type, questions: [{ skillType: q.skillType, type: q.type, metadata: null }] } }));
    mocks.txQuestions.mockImplementation(async (query: { where: { id: { in: string[] } } }) => query.where.id.in.map((id) => ({ id, problemId: `p-${id}` })));
    mocks.txProblems.mockImplementation(async (query: { where: { AND: [{ id: { in: string[] } }] } }) => query.where.AND[0].id.in.map((id, index) => ({ id, skillType: index === 0 ? "LISTENING" : "READING", questionType: "READING_MCQ", questions: [] })));
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates an attempt from a safe fallback when Listening is disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.questions = sparseBank(12).map((q) => ({ ...q, metadata: null, problem: { ...q.problem, skillType: q.skillType, questionType: q.type, questions: [{ skillType: q.skillType, type: q.type, metadata: null }] } }));
    mocks.txQuestions.mockImplementation(async (query: { where: { id: { in: string[] } } }) => query.where.id.in.map((id) => ({ id, problemId: `p-${id}` })));
    mocks.txProblems.mockImplementation(async (query: { where: { AND: [{ id: { in: string[] } }] } }) => query.where.AND[0].id.in.map((id) => ({ id, skillType: "READING", questionType: "READING_MCQ", questions: [] })));
    await expect(createDiagnosticAttempt("learner")).resolves.toMatchObject({ id: "attempt-1" });
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.candidateReadTransactions).toBeGreaterThan(0);
    expect(mocks.writeWhileCandidateReadActive).toBe(false);
  });

  it("offers and creates an attempt from eligible-short published fallback questions", async () => {
    mocks.questions = sparseBank(12);
    expect(await html()).toContain("Làm bài kiểm tra đầu vào");
    expect(await createDiagnosticAttempt("learner")).toMatchObject({ id: "attempt-1" });
    expect(mocks.create.mock.calls[0][0].data.recommendationJson.questionIds).toHaveLength(12);
    expect(JSON.stringify(mocks.create.mock.calls[0][0].data)).not.toContain("correctOptionId");
  });

  it("does not offer or create an attempt with only eleven required scored questions", async () => {
    mocks.questions = [...sparseBank(11), question("writing", "WRITING_PROMPT", "WRITING"), question("listening", "LISTENING_MCQ", "LISTENING")];
    expect(await html()).toContain("Bài kiểm tra đang được chuẩn bị");
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("uses published global fallback when optional Listening brings the total to twelve", async () => {
    mocks.questions = [
      ...sparseBank(11),
      question("listening", "LISTENING_MCQ", "LISTENING"),
      question("global-fallback", "MCQ", "GRAMMAR_FOCUS"),
    ];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((item) => item.id)).toContain("listening");
    expect(selection.questions.map((item) => item.id)).toContain("global-fallback");
    expect(isDiagnosticSelectionReady(selection)).toBe(true);
    expect(await html()).toContain("Làm bài kiểm tra đầu vào");
    await expect(createDiagnosticAttempt("learner")).resolves.toMatchObject({ id: "attempt-1" });
    expect(mocks.create.mock.calls[0][0].data.recommendationJson.questionIds).toContain("global-fallback");
  });

  it("does not count repeated selected IDs toward the minimum", async () => {
    mocks.questions = sparseBank(11);
    const selection = await selectDiagnosticQuestions();
    selection.questions.push(selection.questions[0]);
    selection.sections[0].questionIds.push(selection.questions[0].id);
    expect(isDiagnosticSelectionReady(selection)).toBe(false);
  });

  it.each([
    ["missing answer", { answer: {} }],
    ["blank answer", { answer: { correctOptionId: " " } }],
    ["missing options", { options: null }],
    ["answer outside options", { answer: { correctOptionId: "Z" } }],
    ["duplicate option identifiers", { options: [{ id: "A", text: "First" }, { id: " a ", text: "Second" }] }],
  ])("does not admit twelve published MCQs with %s", async (_name, invalid) => {
    mocks.questions = Array.from({ length: 12 }, (_, i) => ({ ...question(`bad-${i}`), ...invalid }));
    const selection = await selectDiagnosticQuestions();
    expect(isDiagnosticSelectionReady(selection)).toBe(false);
    expect(await html()).toContain("Bài kiểm tra đang được chuẩn bị");
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it.each([
    ["WORD_FORMATION", "WORD_FORMATION", { rootWord: "CREATE", answer: { acceptedAnswers: [] } }],
    ["OPEN_CLOZE", "OPEN_CLOZE", { answer: { accepted: [" "] } }],
    ["SENTENCE_TRANSFORMATION", "SENTENCE_TRANSFORMATION", { answer: {} }],
    ["ERROR_IDENTIFICATION", "ERROR_IDENTIFICATION", { answer: { correctPart: "A", correction: "fixed" } }],
  ])("excludes a malformed %s question from scored selection", async (type, skill, invalid) => {
    mocks.questions = [...sparseBank(11), { ...question("malformed", type, skill), ...invalid }];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((item) => item.id)).not.toContain("malformed");
    expect(isDiagnosticSelectionReady(selection)).toBe(false);
  });

  it.each([
    [{ acceptedAnswers: "correct", accepted: [] }],
    [{ correctForm: ["correct"] }],
  ])("rejects text answer aliases that the scorer resolves as empty: %j", async (answer) => {
    mocks.questions = [...sparseBank(11), { ...question("conflict", "OPEN_CLOZE", "OPEN_CLOZE"), answer }];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((item) => item.id)).not.toContain("conflict");
    expect(isDiagnosticSelectionReady(selection)).toBe(false);
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
  });

  it.each([
    ["WORD_FORMATION", "WORD_FORMATION", { rootWord: "CREATE", answer: { accepted: ["creation"] } }],
    ["OPEN_CLOZE", "OPEN_CLOZE", { answer: { acceptedAnswers: ["in"] } }],
    ["SENTENCE_TRANSFORMATION", "SENTENCE_TRANSFORMATION", { answer: { accepted: ["It is possible."] } }],
    ["ERROR_IDENTIFICATION", "ERROR_IDENTIFICATION", { options: ["A", "B", "C", "D"].map((id) => ({ id, text: `Part ${id}` })), answer: { correctPart: "A", correction: "fixed" } }],
  ])("retains usable %s questions", async (type, skill, valid) => {
    mocks.questions = [{ ...question("valid", type, skill), ...valid }];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((item) => item.id)).toContain("valid");
    expect(JSON.stringify(selection)).not.toContain("correctPart");
    expect(JSON.stringify(selection)).not.toContain("acceptedAnswers");
  });

  it.each(["WRITING", "LISTENING"])("does not assign %s MCQs to required English fallback", async (skill) => {
    mocks.questions = Array.from({ length: 12 }, (_, i) => question(`mismatch-${i}`, "MCQ", skill));
    expect(isDiagnosticSelectionReady(await selectDiagnosticQuestions())).toBe(false);
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
  });

  it("prioritizes eligible global fallback before earlier ineligible candidates", async () => {
    mocks.questions = [
      ...Array.from({ length: 25 }, (_, i) => question(`ordinary-${i}`, "MCQ", "GRAMMAR_FOCUS")),
      question("eligible-late", "MCQ", "GRAMMAR_FOCUS", true),
    ];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions[0].id).toBe("eligible-late");
    expect(selection.questions.map((item) => item.id)).toContain("ordinary-0");
    expect(JSON.stringify(selection)).not.toContain("correctOptionId");
  });

  it.each([
    ["empty", []],
    ["optional writing only", [question("writing", "WRITING_PROMPT", "WRITING")]],
    ["optional listening only", [question("listening", "LISTENING_MCQ", "LISTENING")]],
    ["mismatched eligible type", [question("mismatch", "PRONUNCIATION_ODD_ONE_OUT", "MULTIPLE_CHOICE", true)]],
  ])("blocks %s selection in the page and transaction", async (_name, rows) => {
    mocks.questions = rows;
    expect(await html()).toContain("Bài kiểm tra đang được chuẩn bị");
    await expect(createDiagnosticAttempt("learner")).rejects.toThrow();
    expect(mocks.create).not.toHaveBeenCalled();
    await expect(startDiagnosticAction()).rejects.toThrow(/redirect:\/diagnostic\?error=/);
  });

  it("resumes an existing attempt even with an empty bank", async () => {
    mocks.existing = attempt;
    expect(await html()).toContain("Làm tiếp bài đang làm");
    expect(await createDiagnosticAttempt("learner")).toMatchObject({ id: "attempt-1" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("prefers eligible questions to fallback and queries only published content", async () => {
    mocks.questions = [question("fallback"), question("eligible", "MCQ", "MULTIPLE_CHOICE", true), { ...question("draft"), contentStatus: "DRAFT" }];
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((q) => q.id)).toEqual(["eligible", "fallback"]);
  });
});
