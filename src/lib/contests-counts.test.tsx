vi.mock("server-only", () => ({}));

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getContestPlayableCounts } from "@/lib/contests";
import { ContestSubmitBar, computeRemainingContestSeconds } from "@/components/contests/ContestSubmitBar";

vi.mock("react-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-dom")>();
  return { ...actual, useFormStatus: () => ({ pending: false }) };
});

describe("getContestPlayableCounts", () => {
  it("counts playable questions across problem-backed contests (Contest Chuyên: 5 bài / 20 câu)", () => {
    const counts = getContestPlayableCounts({
      problems: [
        { section: "Use of English", problem: { questions: [1, 2, 3, 4] } },
        { section: "Use of English", problem: { questions: [1, 2, 3, 4] } },
        { section: "Use of English", problem: { questions: [1, 2, 3, 4] } },
        { section: "Use of English", problem: { questions: [1, 2, 3, 4] } },
        { section: "Reading", problem: { questions: [1, 2, 3, 4] } },
      ],
      sections: [],
    });

    expect(counts.problemCount).toBe(5);
    expect(counts.sectionCount).toBe(0);
    expect(counts.totalQuestions).toBe(20);
    expect(counts.sectionSummaries).toEqual([
      { key: "problem:Use of English", title: "Use of English", problemCount: 4, questionCount: 16, detail: "4 bài · 16 câu" },
      { key: "problem:Reading", title: "Reading", problemCount: 1, questionCount: 4, detail: "1 bài · 4 câu" },
    ]);
  });

  it("counts standalone section-based contests accurately", () => {
    const counts = getContestPlayableCounts({
      problems: [],
      sections: [
        { id: "sec-1", title: "Listening Part 1", questions: [1, 2, 3, 4, 5, 6] },
        { id: "sec-2", title: "Reading Part 2", questions: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      ],
    });

    expect(counts.problemCount).toBe(0);
    expect(counts.sectionCount).toBe(2);
    expect(counts.totalQuestions).toBe(15);
    expect(counts.sectionSummaries.map((s) => `${s.title}: ${s.detail}`)).toEqual([
      "Listening Part 1: 6 câu",
      "Reading Part 2: 9 câu",
    ]);
  });

  it("combines problem-backed and standalone section questions in mixed contests", () => {
    const counts = getContestPlayableCounts({
      problems: [
        { section: "Use of English", problem: { questions: [1, 2, 3, 4, 5] } },
        { section: "Reading", problem: { questions: [1, 2, 3] } },
      ],
      sections: [
        { id: "sec-extra", title: "Listening Extra", questions: [1, 2, 3, 4, 5, 6, 7] },
      ],
    });

    expect(counts.problemCount).toBe(2);
    expect(counts.sectionCount).toBe(1);
    expect(counts.problemQuestionCount).toBe(8);
    expect(counts.sectionQuestionCount).toBe(7);
    expect(counts.totalQuestions).toBe(15);
  });
});

describe("ContestSubmitBar deterministic timer hydration", () => {
  it("renders identical SSR markup for the same initialNowMs without depending on Date.now()", () => {
    const startedAt = "2026-12-04T12:00:00.000Z";
    const initialNowMs = new Date("2026-12-04T12:05:15.000Z").getTime();

    expect(computeRemainingContestSeconds(new Date(startedAt).getTime(), 30, initialNowMs)).toBe(24 * 60 + 45);

    const htmlA = renderToStaticMarkup(
      <ContestSubmitBar returnHref="/contests/contest-chuyen-mo-man" startedAt={startedAt} durationMinutes={30} initialNowMs={initialNowMs} />,
    );
    const htmlB = renderToStaticMarkup(
      <ContestSubmitBar returnHref="/contests/contest-chuyen-mo-man" startedAt={startedAt} durationMinutes={30} initialNowMs={initialNowMs} />,
    );
    expect(htmlA).toBe(htmlB);
    expect(htmlA).toContain("24:45");
  });
});
