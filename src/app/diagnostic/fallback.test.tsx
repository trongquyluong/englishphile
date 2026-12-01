import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type TestQuestion = {
  id: string;
  type: string;
  skillType: string;
  difficulty: string;
  rootWord: string | null;
  orderIndex: number;
  contentStatus: string;
  problem: { contentStatus: string; isDiagnosticEligible: boolean; diagnosticWeight: number };
};
type QuestionWhere = {
  contentStatus: string;
  problem: { contentStatus: string; isDiagnosticEligible?: boolean };
  skillType?: { in: string[] };
  type?: { in: string[] };
  id?: { notIn?: string[] };
};

const mocks = vi.hoisted(() => ({
  questions: [] as TestQuestion[],
  existing: null as Record<string, unknown> | null,
  create: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "learner" }) }));
vi.mock("@/lib/security/rate-limit", () => ({
  checkConfiguredRateLimit: async () => ({ status: "allowed" }),
  RATE_LIMITS: { DIAGNOSTIC_START: () => ({}), DIAGNOSTIC_SUBMIT: () => ({}) },
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    problem: { groupBy: async () => [] },
    question: { findMany: async ({ where, take }: { where: QuestionWhere; take?: number }) => mocks.questions.filter((q) =>
      q.contentStatus === where.contentStatus && q.problem.contentStatus === where.problem.contentStatus &&
      (!where.problem.isDiagnosticEligible || q.problem.isDiagnosticEligible) &&
      (!where.skillType || where.skillType.in.includes(q.skillType)) &&
      (!where.type || where.type.in.includes(q.type)) &&
      (!where.id?.notIn || !where.id.notIn.includes(q.id)),
    ).slice(0, take) },
    diagnosticAttempt: {
      findFirst: async () => mocks.existing,
      count: async () => 0,
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn({
      $queryRaw: async () => [],
      diagnosticAttempt: { findFirst: async () => mocks.existing, create: mocks.create },
    }),
  },
}));

import DiagnosticPage from "@/app/diagnostic/page";
import { startDiagnosticAction } from "@/app/diagnostic/actions";
import { createDiagnosticAttempt, isDiagnosticSelectionReady, selectDiagnosticQuestions } from "@/lib/diagnostic";

const now = new Date("2026-08-24T00:00:00Z");
const attempt = { id: "attempt-1", status: "IN_PROGRESS", startedAt: now, completedAt: null, score: null, total: null, estimatedLevel: null, createdAt: now, updatedAt: now };
function question(id: string, type = "MCQ", skillType = "MULTIPLE_CHOICE", eligible = false) {
  return { id, type, skillType, difficulty: "B2", rootWord: null, orderIndex: 1, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED", isDiagnosticEligible: eligible, diagnosticWeight: 1 } };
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
    mocks.questions = [];
    mocks.existing = null;
    mocks.create.mockReset().mockResolvedValue(attempt);
    mocks.redirect.mockReset().mockImplementation((target: string) => { throw new Error(`redirect:${target}`); });
  });

  it("offers and creates an attempt from eligible-short published fallback questions", async () => {
    mocks.questions = sparseBank(12);
    expect(await html()).toContain("Làm bài kiểm tra đầu vào");
    expect(await createDiagnosticAttempt("learner")).toMatchObject({ id: "attempt-1" });
    expect(mocks.create.mock.calls[0][0].data.recommendationJson.questionIds).toHaveLength(12);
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
