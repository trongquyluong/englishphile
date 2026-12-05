import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProblemHeader } from "@/components/problems/ProblemHeader";
import {
  formatProblemDisplayTitle,
  getProblemDisplayTypeLabel,
  getPublicSourceAttribution,
} from "@/lib/problems/presentation";
import type { ClientProblem } from "@/lib/problem-types";

function makeProblem(overrides: Partial<ClientProblem> = {}): ClientProblem {
  return {
    id: "prob-1",
    title: "Guided Cloze · HSG: The public archive’s private shortlist",
    slug: "public-archive-private-shortlist",
    skillType: "GUIDED_CLOZE",
    questionType: "GUIDED_CLOZE",
    difficulty: "HSG",
    contentStatus: "PUBLISHED",
    statement: "Read the text carefully and choose the best word for each gap.",
    instructions: null,
    estimatedMinutes: 12,
    acceptanceRate: 0.72,
    sourceCollection: { name: "Opening Launch Batch" },
    problemTopics: [
      { topic: { name: "Collocations", slug: "collocations" } },
      { topic: { name: "Discourse", slug: "discourse" } },
    ],
    questions: [
      {
        id: "q1",
        type: "GUIDED_CLOZE",
        skillType: "GUIDED_CLOZE",
        difficulty: "HSG",
        prompt: "Gap 1",
        passage: null,
        options: [],
        rootWord: null,
        keyword: null,
        targetSentence: null,
        lineNumber: null,
        orderIndex: 0,
        problemTitle: null,
        audioUrl: null,
        sectionType: null,
        triosSentences: null,
        writingRubric: null,
        listeningPresentation: null,
      },
    ],
    ...overrides,
  };
}

describe("problem presentation helpers", () => {
  it("chooses one informative type label from skillType and questionType", () => {
    expect(getProblemDisplayTypeLabel("GUIDED_CLOZE", "GUIDED_CLOZE")).toBe("Guided Cloze");
    expect(getProblemDisplayTypeLabel("COLLOCATIONS", "MCQ")).toBe("Collocations");
    expect(getProblemDisplayTypeLabel("PHRASAL_VERBS", "MCQ")).toBe("Phrasal Verbs");
    expect(getProblemDisplayTypeLabel("USE_OF_ENGLISH", "WORD_FORMATION")).toBe("Word Formation");
    expect(getProblemDisplayTypeLabel("LISTENING", "LISTENING_MCQ")).toBe("Listening MCQ");
  });

  it("strips imported leading type+difficulty prefix while preserving other titles", () => {
    expect(
      formatProblemDisplayTitle({
        title: "Guided Cloze · HSG: The public archive’s private shortlist",
        skillType: "GUIDED_CLOZE",
        questionType: "GUIDED_CLOZE",
        difficulty: "HSG",
      }),
    ).toBe("The public archive’s private shortlist");

    expect(
      formatProblemDisplayTitle({
        title: "HSG - Guided Cloze - The public archive’s private shortlist",
        skillType: "GUIDED_CLOZE",
        questionType: "GUIDED_CLOZE",
        difficulty: "HSG",
      }),
    ).toBe("The public archive’s private shortlist");

    expect(
      formatProblemDisplayTitle({
        title: "Collocations (Chuyên): Academic verb phrases",
        skillType: "COLLOCATIONS",
        questionType: "MCQ",
        difficulty: "CHUYEN",
      }),
    ).toBe("Academic verb phrases");

    expect(
      formatProblemDisplayTitle({
        title: "Guided Cloze: The quiet power of routines",
        skillType: "GUIDED_CLOZE",
        questionType: "GUIDED_CLOZE",
        difficulty: "CHUYEN",
      }),
    ).toBe("Guided Cloze: The quiet power of routines");
  });

  it("hides internal import batch source names and keeps real public sources", () => {
    expect(getPublicSourceAttribution({ name: "Opening Launch Batch" })).toBeNull();
    expect(getPublicSourceAttribution({ name: "Manual" })).toBeNull();
    expect(getPublicSourceAttribution({ name: "Content Pack 002" })).toBeNull();
    expect(getPublicSourceAttribution({ name: "Đề thi chuyên Anh PTNK 2024" })).toBe(
      "Đề thi chuyên Anh PTNK 2024",
    );
  });
});

describe("ProblemHeader", () => {
  it("renders at most two primary labels, strips repeated prefix, hides topic chips and batch names", () => {
    const html = renderToStaticMarkup(<ProblemHeader problem={makeProblem()} />);

    expect(html.match(/Guided Cloze/g)).toHaveLength(1);
    expect(html.match(/HSG/g)).toHaveLength(1);
    expect(html).toContain("The public archive’s private shortlist");
    expect(html).not.toContain("Collocations");
    expect(html).not.toContain("Discourse");
    expect(html).not.toContain("Opening Launch Batch");
    expect(html).toContain("1 câu");
    expect(html).toContain("12 phút");
  });

  it("keeps one useful type label when skillType differs from questionType and shows real public source", () => {
    const html = renderToStaticMarkup(
      <ProblemHeader
        problem={makeProblem({
          title: "Collocations · Chuyên: Academic register choices",
          skillType: "COLLOCATIONS",
          questionType: "MCQ",
          difficulty: "CHUYEN",
          sourceCollection: { name: "Đề thi chuyên Anh PTNK 2024" },
        })}
      />,
    );

    expect(html.match(/Collocations/g)).toHaveLength(1);
    expect(html.match(/Chuyên/g)).toHaveLength(1);
    expect(html).not.toContain("Trắc nghiệm");
    expect(html).toContain("Academic register choices");
    expect(html).toContain("Nguồn:");
    expect(html).toContain("Đề thi chuyên Anh PTNK 2024");
  });
});
