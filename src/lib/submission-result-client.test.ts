import { describe, expect, it } from "vitest";
import { parseSubmissionResult } from "@/lib/submission-result-client";

const answer = (id: string, isCorrect: boolean | null) => ({ questionId: id, isCorrect, feedback: "Kết quả" });
describe("submission result consistency", () => {
  it.each([
    { status: "ACCEPTED", score: 0, total: 1, answers: [answer("q", false)] },
    { status: "WRONG_ANSWER", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "PARTIAL", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "ACCEPTED", score: 1, total: 1.5, answers: [answer("q", true)] },
    { status: "NEEDS_REVIEW", score: 1, total: 1, answers: [answer("q", true)] },
    { status: "ACCEPTED", score: 1, total: 1, answers: [answer("q", null)] },
  ])("rejects inconsistent results %#", (result) => {
    expect(() => parseSubmissionResult(result, ["q"])).toThrow();
  });

  it("accepts correctly counted mixed manual-neutral results", () => {
    const result = { status: "NEEDS_REVIEW", score: 1, total: 2, answers: [answer("a", true), answer("b", false), answer("c", null)] };
    expect(parseSubmissionResult(result, ["a", "b", "c"]).status).toBe("NEEDS_REVIEW");
  });
});
