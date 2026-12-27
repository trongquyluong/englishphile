import { describe, expect, it } from "vitest";
import { questionPromptForGym } from "@/lib/problems/practice-copy";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { isSentenceRewrite, normalizeCatalogFilters } from "@/lib/gym/catalog";
import { gymSetIssue } from "@/lib/gym/publication";
import { validateErrorIdentificationContract } from "@/lib/questions/error-identification-contract";
import { transformationFrame, transformationGap } from "@/lib/questions/transformation-presentation";

describe("Gym exam mode", () => {
  it("counts actual answer slots and keeps a single writing prompt", () => {
    const questions = Array.from({ length: 7 }, () => ({ type: "OPEN_CLOZE" as const }));
    expect(gymSetIssue("THCS", [...questions, { type: "OPEN_CLOZE", metadata: { isExample: true } }])).toContain("8 đến 10");
    expect(gymSetIssue("THCS", [...questions, { type: "OPEN_CLOZE" }])).toBeUndefined();
    expect(gymSetIssue("THPT", [{ type: "WRITING_PROMPT" }])).toBeUndefined();
    const listeningQuestions = Array.from({ length: 4 }, () => ({ type: "LISTENING_MCQ" as const }));
    expect(gymSetIssue("THPT", listeningQuestions)).toBeUndefined();
    expect(gymSetIssue("THPT", listeningQuestions.slice(1))).toContain("4 đến 15");
    expect(gymSetIssue("THPT", [...questions, { type: "TRIOS_GAPPED_SENTENCES" }])).toContain("Trios");
    expect(gymSetIssue("THCS", [...questions, { type: "TRIOS_GAPPED_SENTENCES" }])).toBeUndefined();
  });

  it("resets a stale filter without dropping a valid format", () => {
    expect(normalizeCatalogFilters(
      { level: "THPT", format: ["trios", "mcq"], difficulty: ["hard"], genre: [], page: 4 },
      new Set(["mcq"]), new Set(),
    )).toEqual({ level: "THPT", format: ["mcq"], difficulty: ["hard"], genre: [], page: 1 });
  });

  it("keeps a saved full sentence compatible with a fixed blank", () => {
    const detail = transformationFrame("The group postponed the meeting.\nKhung câu: The group _____ until Friday.", null);
    expect(detail.original).toBe("The group postponed the meeting.");
    expect(detail.blank).toEqual({ prefix: "The group ", suffix: " until Friday." });
    expect(transformationGap("The group put off the meeting until Friday.", detail.blank!)).toBe("put off the meeting");
    expect(isSentenceRewrite({ type: "SHORT_ANSWER", prompt: "they / go / yesterday" }, "SENTENCE_TRANSFORMATION")).toBe(false);
    expect(isSentenceRewrite({ type: "SHORT_ANSWER", targetSentence: "The group _____ until Friday." }, "SENTENCE_TRANSFORMATION")).toBe(true);
  });

  it("removes the verified MCQ 18 case note and retains other context", () => {
    const stem = "Many visitors ____ part in the tour for the first time.";
    const note = "Case note: A later library bus.\nThe bus stops outside the sports hall.\n\n";
    expect(questionPromptForGym("xl001-mcq-b2-02", note + stem)).toBe(stem);
    const necessary = "Case note: A formal complaint.\nThe letter is addressed to the headteacher.\n\n" + stem;
    expect(questionPromptForGym("xl001-mcq-b2-02", necessary)).toContain("addressed to the headteacher");
  });

  it("rejects inconsistent error segments and requires both a valid choice and a valid correction", () => {
    const options = [
      { id: "A", text: "Not only " }, { id: "B", text: "he solved " },
      { id: "C", text: "the puzzle " }, { id: "D", text: "on time." },
    ];
    const answer = { correctPart: "B", correction: "did he solve / did he manage to solve" };
    const question = { type: "ERROR_IDENTIFICATION" as const, options, answer, explanation: null };
    const prompt = "Not only he solved the puzzle on time.";
    expect(validateErrorIdentificationContract(options, answer, prompt).valid).toBe(true);
    expect(validateErrorIdentificationContract([...options].reverse(), answer, prompt).valid).toBe(false);
    expect(validateErrorIdentificationContract(options, answer, "A different sentence.").valid).toBe(false);
    for (const input of [{ correction: "did he solve" }, { part: "A", correction: "did he solve" }, { part: "B", correction: "solved" }]) {
      expect(checkQuestionAnswer(question, input).isCorrect).toBe(false);
    }
    expect(checkQuestionAnswer(question, { part: "B", correction: "did he manage to solve" }).isCorrect).toBe(true);
  });
});
