import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { parseFile } from "music-metadata";
import { describe, expect, it } from "vitest";
import { ListeningPractice, collectListeningAssets } from "@/components/questions/ListeningPractice";
import { clampListeningSeek } from "@/components/questions/ListeningPracticePlayer";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { toLearnerQuestionDTO } from "@/lib/dto/learner-question";
import { listeningKeyForReview } from "@/lib/problems/listening-review";
import { normalizeJsonPayload } from "@/lib/import/validation";
import { isReadyListeningPresentation, validateListeningMCQAnswerContract } from "./listening-contract";

const directory = "content-packs/listening-practice-001/";
const readJson = (name: string) => JSON.parse(readFileSync(directory + name, "utf8"));
const manifest = readJson("manifest.json") as { files: { file: string }[] };
const evidence = readJson("rights-evidence.json") as {
  records: {
    practiceSlug: string;
    questionCueSourceSeconds: { question: number; start: number; end: number }[];
    media: { repositoryPath: string; durationMs: number; byteLength: number; sha256: string };
  }[];
};

describe("Listening Practice 001", () => {
  it.each(manifest.files)("validates, scores and renders one player for $file", async ({ file }) => {
    const { issues, payload } = normalizeJsonPayload(readJson(file));
    expect(issues).toEqual([]);
    expect(payload?.problems).toHaveLength(1);
    const [problem] = payload!.problems;
    expect(problem.questions).toHaveLength(10);
    expect(problem.questions.filter(({ type }) => type === "LISTENING_SHORT_ANSWER")).toHaveLength(3);
    const ready = problem.questions.map((question, index) => {
      const answer = question.answer as { correctOptionId?: string; acceptedAnswers?: string[] };
      expect(listeningKeyForReview(question)).toBeTruthy();
      const keys = answer.acceptedAnswers?.includes("CO2") ? [...answer.acceptedAnswers, "CO₂"] : answer.acceptedAnswers ?? [answer.correctOptionId];
      for (const key of keys) {
        expect(checkQuestionAnswer({ ...question, explanation: question.explanation ?? null, answer: question.answer as never }, key).isCorrect).toBe(true);
      }
      expect(checkQuestionAnswer({ ...question, explanation: question.explanation ?? null, answer: question.answer as never }, "").isCorrect).toBe(false);
      return toLearnerQuestionDTO({
        ...question, options: question.options, metadata: question.metadata, id: "question-" + index, passage: "TRANSCRIPT_SHOULD_STAY_PRIVATE",
        rootWord: null, keyword: null, targetSentence: null, lineNumber: null,
      });
    });
    expect(new Set(ready.map(({ listeningPresentation }) =>
      isReadyListeningPresentation(listeningPresentation) ? listeningPresentation.exerciseGroup : null,
    )).size).toBe(3);
    const html = renderToStaticMarkup(createElement(ListeningPractice, {
      questions: ready, answers: {}, onChange: () => {}, highlightScope: problem.slug,
    }));
    expect(html.match(/<audio\b/g)).toHaveLength(1);
    expect(html.match(/Nguồn âm thanh/g)).toHaveLength(1);
    expect(html).not.toMatch(/TRANSCRIPT_SHOULD_STAY_PRIVATE|acceptedAnswers|correctOptionId|listeningKey/);
    expect(ready.every(({ passage, listeningPresentation }) =>
      passage === null && isReadyListeningPresentation(listeningPresentation) && listeningPresentation.transcript === null,
    )).toBe(true);
    const original = evidence.records.find(({ practiceSlug }) => practiceSlug === problem.slug)!;
    expect(original.questionCueSourceSeconds).toHaveLength(10);
    const { media } = original;
    const bytes = readFileSync(media.repositoryPath);
    expect(bytes.byteLength).toBe(media.byteLength);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(media.sha256);
    expect(Math.round((await parseFile(media.repositoryPath)).format.duration! * 1_000)).toBe(media.durationMs);
  });

  it("keeps only valid True/False pairs and confines seeking to the track", () => {
    expect(validateListeningMCQAnswerContract([{ id: "A", text: "TRUE" }, { id: "B", text: "FALSE" }], { correctOptionId: "B" }).valid).toBe(true);
    expect(validateListeningMCQAnswerContract([{ id: "A", text: "FALSE" }, { id: "B", text: "FALSE" }], { correctOptionId: "B" }).valid).toBe(false);
    expect(clampListeningSeek(-10, 156)).toBe(0);
    expect(clampListeningSeek(200, 156)).toBe(156);
    expect(clampListeningSeek(30, Number.NaN)).toBe(0);
  });

  it("rejects conflicting descriptors for the same recording", () => {
    const { payload } = normalizeJsonPayload(readJson(manifest.files[0].file));
    const source = payload!.problems[0].questions[0];
    const question = toLearnerQuestionDTO({
      ...source, options: source.options, metadata: source.metadata, id: "first", passage: null, rootWord: null, keyword: null, targetSentence: null, lineNumber: null,
    });
    if (!isReadyListeningPresentation(question.listeningPresentation)) throw new Error("Expected a ready fixture");
    const second = { ...question, id: "second", listeningPresentation: { ...question.listeningPresentation, durationMs: 60_000 } };
    const assets = collectListeningAssets([question, second]);
    expect(assets.assets).toEqual([]);
    expect(assets.conflicts.has(second.listeningPresentation.src)).toBe(true);
  });
});
