import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getQuestions: vi.fn(), score: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "learner-1" }) }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }), RATE_LIMITS: { DIAGNOSTIC_SUBMIT: () => ({}) } }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/diagnostic", () => ({ getDiagnosticQuestionsForAttempt: mocks.getQuestions, getLatestDiagnosticAttempt: vi.fn(), scoreDiagnosticAttempt: mocks.score, DIAGNOSTIC_UNAVAILABLE_MESSAGE: "Không khả dụng" }));

import DiagnosticStartPage from "@/app/diagnostic/start/page";
import { submitDiagnosticAction } from "@/app/diagnostic/actions";

const parts = ["A", "B", "C", "D"].map((id) => ({ id, text: `Part ${id}` }));
function fixture(id: string, type: string, options: unknown = parts) {
  return { id, type, options, skillType: type === "WORD_FORMATION" ? "WORD_FORMATION" : "MULTIPLE_CHOICE", difficulty: "B2", prompt: "Choose the answer", passage: null, rootWord: type === "WORD_FORMATION" ? "CREATE" : null, keyword: null, targetSentence: null, lineNumber: null, orderIndex: 0, problemTitle: "Problem", audioUrl: null, sectionType: null, triosSentences: null, writingRubric: null, listeningPresentation: null };
}
async function page(question: { id: string }) {
  mocks.getQuestions.mockResolvedValue({ attempt: { status: "IN_PROGRESS" }, questions: [question], sections: [{ id: "core", title: "Use of English", description: "Practice", questionIds: [question.id] }] });
  return renderToStaticMarkup(await DiagnosticStartPage({ searchParams: Promise.resolve({ attempt: "attempt-1" }) }));
}

describe("diagnostic question controls and submitted answers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation((url: string) => { throw new Error(`redirect:${url}`); });
  });

  it("renders Error Identification parts and correction and submits their object", async () => {
    const html = await page(fixture("error-1", "ERROR_IDENTIFICATION"));
    expect(html.match(/name="answer:error-1:part"/g)).toHaveLength(4);
    expect(html).toContain('value="B"');
    expect(html).toContain('name="answer:error-1:correction"');
    expect(html).not.toContain('name="answer:error-1"');
    const form = new FormData();
    form.set("attemptId", "attempt-1");
    form.set("answer:error-1:part", "B");
    form.set("answer:error-1:correction", "fixed");
    await expect(submitDiagnosticAction(form)).rejects.toThrow("redirect:/diagnostic/result?attempt=attempt-1");
    expect(mocks.score).toHaveBeenCalledWith("attempt-1", "learner-1", { "error-1": { part: "B", correction: "fixed" } });
  });

  it.each(["OPEN_CLOZE", "WORD_FORMATION"])("renders %s as text despite stray options", async (type) => {
    const html = await page(fixture("text-1", type));
    expect(html).toContain('name="answer:text-1"');
    expect(html).not.toContain('type="radio"');
    const form = new FormData();
    form.set("attemptId", "attempt-1");
    form.set("answer:text-1", "written answer");
    await expect(submitDiagnosticAction(form)).rejects.toThrow("redirect:/diagnostic/result?attempt=attempt-1");
    expect(mocks.score).toHaveBeenCalledWith("attempt-1", "learner-1", { "text-1": "written answer" });
  });

  it("preserves pronunciation target spans and submits the selected option", async () => {
    const options = ["A", "B", "C", "D"].map((id) => ({ id, text: "word", targetSpan: { start: 1, end: 2 } }));
    const html = await page(fixture("pron-1", "PRONUNCIATION_ODD_ONE_OUT", options));
    expect(html).toContain('name="answer:pron-1"');
    expect(html).toContain('class="underline decoration-2 underline-offset-4">o</span>');
    const form = new FormData();
    form.set("attemptId", "attempt-1");
    form.set("answer:pron-1", "B");
    await expect(submitDiagnosticAction(form)).rejects.toThrow("redirect:/diagnostic/result?attempt=attempt-1");
    expect(mocks.score).toHaveBeenCalledWith("attempt-1", "learner-1", { "pron-1": "B" });
  });

  it("retains MCQ selection and submits the selected option", async () => {
    const html = await page(fixture("mcq-1", "MCQ"));
    expect(html.match(/name="answer:mcq-1"/g)).toHaveLength(4);
    const form = new FormData();
    form.set("attemptId", "attempt-1");
    form.set("answer:mcq-1", "C");
    await expect(submitDiagnosticAction(form)).rejects.toThrow("redirect:/diagnostic/result?attempt=attempt-1");
    expect(mocks.score).toHaveBeenCalledWith("attempt-1", "learner-1", { "mcq-1": "C" });
  });

  it("retains Listening media and submits its selected option", async () => {
    const listening = { ...fixture("listen-1", "LISTENING_MCQ"), listeningPresentation: { state: "READY", src: "/media/listening/pilot-001/dialogue-01-v1.mp3", mimeType: "audio/mpeg", durationMs: 92000, partLabel: "Part 1", attributionText: "Produced by Englishphile.", transcriptPolicy: "AFTER_SUBMISSION", transcript: null } };
    const html = await page(listening);
    expect(html).toContain("/media/listening/pilot-001/dialogue-01-v1.mp3");
    expect(html.match(/name="answer:listen-1"/g)).toHaveLength(4);
    const form = new FormData();
    form.set("attemptId", "attempt-1");
    form.set("answer:listen-1", "B");
    await expect(submitDiagnosticAction(form)).rejects.toThrow("redirect:/diagnostic/result?attempt=attempt-1");
    expect(mocks.score).toHaveBeenCalledWith("attempt-1", "learner-1", { "listen-1": "B" });
  });
});
