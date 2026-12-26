import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ListeningPractice } from "./ListeningPractice";
import type { ClientProblem, ClientQuestion, Option, SubmissionResultPayload } from "@/lib/problem-types";
import { projectListeningPresentation } from "@/lib/questions/listening-contract";

const audio = {
  version: 1,
  audio: { assetRef: "/media/listening/sample-v1.mp3", availability: "AVAILABLE", mimeType: "audio/mpeg", byteLength: 800_000, durationMs: 60_000 },
  unavailableBehavior: "BLOCK_PROBLEM",
  internalExamSourceNote: "Đề luyện HSG THPT – Internal note",
  sourceNote: "Internal note",
  examOrigin: "Internal origin",
};

function makeQuestion(id: string, type: ClientQuestion["type"], prompt: string, practiceFormat?: string, options: Option[] = [], exerciseGroup?: string): ClientQuestion {
  return {
    id, type, prompt, difficulty: "C1", skillType: "LISTENING", options,
    passage: null, keyword: null, rootWord: null, targetSentence: null, lineNumber: null, orderIndex: Number(id),
    problemTitle: null, audioUrl: null, sectionType: null, triosSentences: null, writingRubric: null,
    listeningPresentation: projectListeningPresentation({ listening: { ...audio, practiceFormat, exerciseGroup } }, options, type),
  };
}

const problem = { id: "listening", questionType: "LISTENING_SHORT_ANSWER", statement: "Answer the questions.", instructions: null } satisfies Pick<ClientProblem, "id" | "questionType" | "statement" | "instructions">;
const transcript = "These are the spoken words from the finalized review.";
const explanation = "A saved explanation for the review.";
const scope = "gym-listening";

function reviewFor(questions: ClientQuestion[], releaseTranscript = false): SubmissionResultPayload {
  return {
    submissionId: "saved", status: "ACCEPTED", score: questions.length, total: questions.length,
    answers: questions.map(({ id, prompt, options }) => ({
      questionId: id, isCorrect: true, feedback: "Chính xác.",
      studentAnswer: options?.length ? options[0].id : "spoken response",
      correctOptionId: options?.[0]?.id,
      correctAnswer: options?.[0]?.id ?? "spoken response",
      presentation: { prompt, options: options ?? [], passage: null, rootWord: null }, explanation,
    })),
    listeningTranscripts: releaseTranscript ? [{ partLabel: null, languageTag: "en", transcript }] : [],
  };
}

function render(questions: ClientQuestion[], options: { statement?: string; review?: SubmissionResultPayload } = {}) {
  return renderToStaticMarkup(<ListeningPractice problem={{ ...problem, statement: options.statement ?? problem.statement }}
    questions={questions} highlightScope={scope} onChange={() => {}} review={options.review} />);
}

function split(html: string) {
  const start = html.indexOf('data-listening-split');
  const right = html.indexOf('class="exam-pane exam-questions');
  expect(start).toBeGreaterThan(-1);
  expect(right).toBeGreaterThan(start);
  return { left: html.slice(start, right), right: html.slice(right) };
}

describe("Listening Gym workspace", () => {
  it("keeps the full Wave passage and directions on the left with numbered inputs on the right", () => {
    const questions = [makeQuestion("1","LISTENING_SHORT_ANSWER","Chỗ trống (1)","GAP_FILLING"),
      makeQuestion("2","LISTENING_SHORT_ANSWER","Chỗ trống (2)","GAP_FILLING")];
    const statement = "Complete the notes.\n\nThe booking costs (1) ______.\n\nThe deposit is {{2}}.";
    const { left, right } = split(render(questions,{ statement }));
    expect(left).toContain("Complete the notes.");
    expect(left.replace(/<[^>]*>/g, "")).toContain("The booking costs (1) ______.");
    expect(left.replace(/<[^>]*>/g, "")).toContain("The deposit is (2) ______.");
    expect(left.match(/data-listening-blank/g)).toHaveLength(2);
    expect(left.indexOf("data-listening-player")).toBeLessThan(left.indexOf("data-listening-passage"));
    expect(left).toContain("data-passage-flow");
    expect(left).not.toContain("data-practice-question");
    expect(right).not.toMatch(/The booking|The deposit|Complete the notes/);
    expect(right).toContain('id="listening-answer-1"');
    expect(right).toContain('id="listening-answer-2"');
    expect(right).toContain('aria-label="Đi đến câu hỏi"');
  });

  it("moves legacy notes embedded in stems without moving the answer fields", () => {
    const choice = makeQuestion("1","LISTENING_MCQ","Choose the object.","MULTIPLE_CHOICE",["A","B","C"].map(id=>({id,text:id})),"MULTIPLE_CHOICE");
    const note = makeQuestion("2","LISTENING_SHORT_ANSWER","The number of objects is _____.",undefined,[],"NOTES_ONE_WORD");
    const { left, right } = split(render([choice,note]));
    expect(left.replace(/<[^>]*>/g, "")).toContain("The number of objects is (2) ______.");
    expect(left).toContain("Complete the notes with ONE WORD");
    expect(left).toContain("Choose the best answer.");
    expect(right).not.toContain("Choose the best answer.");
    expect(right).not.toContain("number of objects");
    expect(right).toContain("Choose the object.");
    expect(right).toContain('id="listening-answer-2"');
  });

  it("renders the shared A–H bank once on the left and keeps answer IDs on the right in both modes", () => {
    const options = [..."ABCDEFGH"].map(id => ({ id, text: `Choice text ${id}` }));
    const questions = [1,2].map(id=>makeQuestion(String(id),"LISTENING_MCQ",`Prompt ${id}`,"MATCHING",options));
    for (const html of [render(questions),render(questions,{review:reviewFor(questions)})]) {
      const { left, right } = split(html);
      expect(left.match(/Choice text H/g)).toHaveLength(1);
      expect(left).toContain("Các lựa chọn để ghép");
      expect(right).not.toContain("Choice text H");
      expect(right).toContain("Prompt 2");
      expect(right).toContain("Đi đến câu hỏi");
      expect(html).not.toContain("Transcript");
    }
    expect(render(questions)).toContain('<option value="H">H</option>');
  });

  it.each(["MULTIPLE_CHOICE","TRUE_FALSE","TRUE_FALSE_NOT_GIVEN","SHORT_ANSWER"])("keeps %s in one column unless the saved review has a transcript", (format) => {
    const options = format === "TRUE_FALSE" ? [{id:"A",text:"TRUE"},{id:"B",text:"FALSE"}] :
      format === "TRUE_FALSE_NOT_GIVEN" ? [{id:"A",text:"TRUE"},{id:"B",text:"FALSE"},{id:"C",text:"NOT GIVEN"}] :
      format === "SHORT_ANSWER" ? [] : ["A","B","C"].map(id=>({id,text:`Choice ${id}`}));
    const questions = [makeQuestion("1", options.length ? "LISTENING_MCQ" : "LISTENING_SHORT_ANSWER","Question without shared notes.",format,options)];
    for (const html of [render(questions),render(questions,{review:reviewFor(questions)})]) {
      expect(html).toContain('data-listening-layout="single"');
      expect(html).toContain("max-w-[820px]");
      expect(html).not.toContain("data-listening-split");
      expect(html).not.toContain(transcript);
      expect(html).not.toContain('role="tab"');
      expect(html).not.toMatch(/Internal note|Internal origin|sourceNote|examOrigin/);
      expect(html.indexOf("data-listening-player")).toBeLessThan(html.indexOf("Question without shared notes."));
    }
    const { left, right } = split(render(questions,{review:reviewFor(questions,true)}));
    expect(left).toContain("data-listening-player");
    expect(left).toContain(transcript);
    expect(left).not.toContain('role="tab"');
    expect(right).toContain(explanation);
    expect(right).not.toContain(transcript);
  });

  it("shows exercise and transcript tabs for saved gap fill, with the exercise initially selected", () => {
    const questions = [makeQuestion("1","LISTENING_SHORT_ANSWER","Chỗ trống (1)","GAP_FILLING")];
    const statement = "Complete the notes.\n\nThe booking costs (1) ______.";
    const noTranscript = render(questions,{statement,review:reviewFor(questions)});
    expect(noTranscript).not.toContain('role="tab"');
    const { left, right } = split(render(questions,{statement,review:reviewFor(questions,true)}));
    expect(left).toMatch(/role="tab" aria-selected="true"[^>]+>Đề bài/);
    expect(left).toMatch(/role="tab" aria-selected="false"[^>]+>Transcript/);
    expect(left).toContain(transcript);
    expect(right).toContain(explanation);
    expect(right).not.toContain(transcript);
  });
});
