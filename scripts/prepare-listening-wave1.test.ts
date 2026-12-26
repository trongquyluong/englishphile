import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { gymSetIssue } from "@/lib/gym/publication";
import { projectListeningPresentation, validateListeningMCQAnswerContract, validateListeningMetadata } from "@/lib/questions/listening-contract";
import { readListeningWave1 } from "./prepare-listening-wave1";

const pack = process.env.LISTENING_WAVE1_PACK;

describe("Listening Wave 1", () => {
  it("scores a matching answer without relaxing the default MCQ bounds", () => {
    const options = [..."ABCDEFG"].map(id => ({ id, text: `Choice ${id}` }));
    const answer = { correctOptionId: "G" };
    const metadata = { listening: { practiceFormat: "MATCHING" } };
    expect(validateListeningMCQAnswerContract(options, answer).valid).toBe(false);
    const question = { type: "LISTENING_MCQ" as const, answer, options, metadata, explanation: null };
    expect(checkQuestionAnswer(question, "  g ").isCorrect).toBe(true);
    expect(checkQuestionAnswer(question, "F").isCorrect).toBe(false);
  });

  it("retains whole listening sections with five or fifteen questions", () => {
    const item = { type: "LISTENING_SHORT_ANSWER" as const };
    for (const count of [5, 8, 10, 15]) expect(gymSetIssue("THCS", Array(count).fill(item))).toBeUndefined();
    for (const count of [4, 16]) expect(gymSetIssue("THPT", Array(count).fill(item))).toContain("5 đến 15");
  });

  it.skipIf(!pack)("checks all 19 imported exercises, all audio bytes, and all 140 answer keys", async () => {
    const { payload, assets, exercises } = await readListeningWave1(pack!);
    expect(new Set(payload.problems.map(problem => problem.slug)).size).toBe(19);
    expect(payload.problems.filter(problem => problem.topics[0] === "THCS")).toHaveLength(11);
    expect(payload.problems.filter(problem => problem.topics[0] === "THPT")).toHaveLength(8);
    expect(payload.problems.flatMap(problem => problem.questions)).toHaveLength(140);
    expect(JSON.stringify(payload)).not.toMatch(/"sourceNote"|"examOrigin"/);
    for (const [problemIndex, problem] of payload.problems.entries()) {
      const source = exercises[problemIndex];
      const { metadata, options, type } = problem.questions[0];
      const { assetRef } = metadata.listening.audio;
      expect(metadata.listening.internalExamSourceNote).toBe(assets[problemIndex].sourceNote);
      expect(validateListeningMetadata(metadata), problem.slug).toEqual([]);
      const presentation = projectListeningPresentation(metadata, options, type);
      expect(presentation, problem.slug).toMatchObject({ state: "READY", attributionText: null, transcriptPolicy: null });
      expect(JSON.stringify(presentation)).not.toMatch(/sourceNote|internalExamSourceNote|examOrigin/);
      const file = await readFile(path.join(process.cwd(), "public", assetRef.slice(1)));
      expect(createHash("sha256").update(file).digest("hex"), problem.slug).toBe(assets[problemIndex].sha256);
      expect(gymSetIssue(source.level, problem.questions), problem.slug).toBeUndefined();
      for (const [questionIndex, question] of problem.questions.entries()) {
        const original = source.questions[questionIndex];
        const gradable = { ...question, explanation: question.explanation ?? null };
        const label = source.taskType === "true_false" || source.taskType === "true_false_not_given"
          ? String.fromCharCode(65 + (original.options ?? []).findIndex(option => option.label === original.answer)) : original.answer;
        const expected = [...new Set([label, ...(original.acceptedAnswers ?? [])])];
        for (const variant of expected) {
          expect(checkQuestionAnswer(gradable, `  ${variant.toUpperCase()}  `).isCorrect, `${problem.slug} #${original.number}`).toBe(true);
        }
        expect(checkQuestionAnswer(gradable, "   ").isCorrect).toBe(false);
        expect(checkQuestionAnswer(gradable, "ZZZ invalid ZZZ").isCorrect).toBe(false);
      }
    }
  });
});
