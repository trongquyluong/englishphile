import { describe, expect, it } from "vitest";
import { parseSavedSubmissionResult, parseSubmissionResult } from "@/lib/submission-result-client";

const answer = (id: string, isCorrect: boolean | null, explanation?: string) => ({
  questionId: id,
  isCorrect,
  feedback: "Kết quả",
  ...(explanation !== undefined ? { explanation } : {}),
});
describe("submission result consistency", () => {
  it.each([
    { status: "ACCEPTED", score: 0, total: 1, answers: [answer("q", false)] },
    { status: "WRONG_ANSWER", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "PARTIAL", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "ACCEPTED", score: 1, total: 1.5, answers: [answer("q", true)] },
    { status: "NEEDS_REVIEW", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "ACCEPTED", score: 1, total: 1, answers: [answer("q", null)] },
    { status: "ACCEPTED", score: 1, total: 1, answers: [answer("q", true, "   ")] },
    { status: "ACCEPTED", score: 1, total: 1, answers: [answer("q", true, "x".repeat(4001))] },
  ])("rejects inconsistent results %#", (result) => {
    expect(() => parseSubmissionResult(result, ["q"])).toThrow();
  });

  it("accepts correctly counted mixed manual-neutral results and authored explanations", () => {
    const result = {
      status: "NEEDS_REVIEW",
      score: 1,
      total: 2,
      answers: [answer("a", true, "Giải thích câu A."), answer("b", false), answer("c", null)],
    };
    const parsed = parseSubmissionResult(result, ["a", "b", "c"]);
    expect(parsed.status).toBe("NEEDS_REVIEW");
    expect(parsed.answers[0].explanation).toBe("Giải thích câu A.");
    expect(parsed.answers[1].explanation).toBeUndefined();
  });

  it("validates reopened saved submissions without requiring full problem question IDs", () => {
    const parsed = parseSavedSubmissionResult({
      submissionId: "sub-saved-1",
      status: "ACCEPTED",
      score: 1,
      total: 1,
      answers: [answer("q-subset", true, "Giải thích đã biên soạn.")],
      listeningTranscripts: [],
    });
    expect(parsed.submissionId).toBe("sub-saved-1");
    expect(parsed.answers[0].explanation).toBe("Giải thích đã biên soạn.");
    expect(() =>
      parseSavedSubmissionResult({
        status: "ACCEPTED",
        score: 1,
        total: 1,
        answers: [answer("q-subset", true)],
      }),
    ).toThrow();
  });
});
