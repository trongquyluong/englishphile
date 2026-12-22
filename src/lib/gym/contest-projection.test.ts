import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ findMany: vi.fn(), write: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  contest: { findMany: db.findMany },
  problem: { create: db.write, createMany: db.write, upsert: db.write },
  question: { create: db.write, createMany: db.write, upsert: db.write },
} }));

import { getContestProjection, getContestPractice } from "./contest-projection.server";
import { projectContestPapers, toLearnerContestPractice } from "./contest-projection";
import { projectionFixture } from "./contest-projection.fixture";
import { gradeContestPractice } from "./contest-practice-grading.server";
import { mockPaperSchema, type MockPaper } from "@/lib/timed-mock/paper";
import { writingTasks } from "@/lib/timed-mock/scoring";
import { testMockPaper } from "@/lib/timed-mock/test-paper";
import { hsgMockSlug } from "@/lib/timed-mock/feature";
import { getWritingPromptBySlug, isReviewOnlyWritingPrompt, toPublicWritingPrompt } from "@/lib/writing-prompts";

describe("Contest projection", () => {
  it("splits choices, keeps stable keys and numbering, and explicitly projects the Writing source", () => {
    const junior = projectionFixture("THCS");
    const senior = projectionFixture("THPT");
    const later = { ...projectionFixture("THCS", "later"), createdAt: new Date("2025-02-01") };
    const { writing } = projectContestPapers([later, senior, junior]);
    expect(writing).toEqual(projectContestPapers([junior, later, senior]).writing);
    expect(writing.map(item => item.title)).toEqual([
      "[THCS] Paragraph 1", "[THCS] Letter 1", "[THCS] Story 1", "[THCS] Essay 1",
      "[THPT] Summary 1", "[THPT] Report 1",
      "[THCS] Paragraph 2", "[THCS] Letter 2", "[THCS] Story 2", "[THCS] Essay 2",
    ]);
    expect(writing[2].slug).toBe("contest-writing:archive-thcs:choose:story");
    expect(writing[3].slug).toBe("contest-writing:archive-thcs:choose:essay");
    for (const item of writing) {
      expect(item.examOrigin).toMatch(/Kỳ thi thử nghiệm.*2025–2026.*Sở GD&ĐT tỉnh thử nghiệm/);
      const learner = toPublicWritingPrompt(item);
      expect(learner).not.toHaveProperty("rubric");
      expect(learner).not.toHaveProperty("task");
      expect(JSON.stringify(learner)).not.toContain("HIDDEN-RUBRIC");
    }
  });

  it("reads only public ended archives and exposes neither provenance nor answer keys in practice", async () => {
    db.findMany.mockResolvedValue([projectionFixture("THCS"), projectionFixture("THPT")]);
    const entries = (await getContestProjection()).practice;
    expect(db.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC", timedMockPaper: { isNot: null } }),
    }));
    expect(entries.map(entry => entry.title)).toEqual([
      "[THCS] MCQ 1", "[THCS] Word Formation 1", "[THCS] Sentence Transformation 1",
      "[THPT] MCQ 1", "[THPT] Word Formation 1", "[THPT] Sentence Transformation 1",
    ]);
    const entry = (await getContestPractice(entries[0].id))!;
    const learner = toLearnerContestPractice(entry);
    expect(JSON.stringify(learner)).not.toMatch(/examOrigin|tỉnh thử nghiệm|archive-thcs|SECRET-EXPLANATION|"key":/);
    expect(db.write).not.toHaveBeenCalled();
  });

  it("scores only the requested practice group and rejects stale, blank or foreign answers", () => {
    const [mcq, wordForm, rewrite] = projectContestPapers([projectionFixture("THCS")]).practice;
    const revision = toLearnerContestPractice(mcq).revision;
    expect(gradeContestPractice(mcq, revision, { mcq: "a" })).toMatchObject({ grade: { score: 1, max: 1, items: { mcq: { status: "correct" } } } });
    expect(gradeContestPractice(mcq, revision, { mcq: "b" })).toMatchObject({ grade: { score: 0, items: { mcq: { status: "incorrect" } } } });
    expect(gradeContestPractice(wordForm, revision, { "word-1": " IMPORTANCE  " })).toMatchObject({ grade: { score: 1, max: 2 } });
    expect(gradeContestPractice(rewrite, revision, { "rewrite-1": "Seen her since May." })).toMatchObject({ grade: { score: 1, max: 1 } });
    expect(gradeContestPractice(mcq, revision, {})).toHaveProperty("error");
    expect(gradeContestPractice(mcq, revision, { "rewrite-1": "a" })).toHaveProperty("error");
    expect(gradeContestPractice(mcq, "stale", { mcq: "a" })).toHaveProperty("error");
    expect(db.write).not.toHaveBeenCalled();
  });

  it("classifies cloze and error identification and falls back to contestEducation for legacy papers", () => {
    const row = projectionFixture("THCS");
    const paper = mockPaperSchema.parse(row.timedMockPaper!.paper);
    const [gap] = paper.sections[1].questions;
    if (gap.type !== "text") throw new Error("Invalid fixture");
    paper.sections[0] = { ...paper.sections[0], id: "guided", passage: "We should (1) _____ the meeting.", instructions: "Choose a word for each blank." };
    paper.sections[1] = { ...paper.sections[1], id: "open", title: "Open Cloze", instructions: "Fill the gap.", questions: [
      { ...gap, id: "open-gap", prompt: "He is fond _____ classical music.", variants: ["of"] },
      { type: "correction", id: "mistake", originalNumber: 3, points: 1, prompt: "The students is here.", requireLine: false,
        pairs: [{ mistake: "is", correction: "are" }] },
    ] };
    expect(projectContestPapers([{ ...row, timedMockPaper: { paper } }]).practice.map(entry => entry.format))
      .toEqual(["guidedCloze", "openCloze", "errorId", "transformation"]);
    const legacy = { ...row, slug: hsgMockSlug, timedMockPaper: { paper: testMockPaper(true) } };
    expect(projectContestPapers([legacy]).practice.map(entry => entry.level)).toEqual(["THCS", "THCS"]);
    expect(projectContestPapers([{ ...legacy, slug: "unregistered" }]).practice).toEqual([]);
  });

  it("validates new HSGQG materials and keeps older papers readable", () => {
    const junior = projectionFixture("THCS").timedMockPaper!.paper;
    expect(mockPaperSchema.safeParse(junior).success).toBe(true);
    const senior = mockPaperSchema.parse(projectionFixture("THPT").timedMockPaper!.paper);
    expect(senior.registration?.kind).toBe("HSGQG");
    const tasks = writingTasks(senior, { summary: { text: "Summary.", choice: "" }, report: { text: "Report.", choice: "" } }).tasks;
    expect(tasks[0].source).toMatchObject({ kind: "text", text: expect.stringContaining("native flowers") });
    expect(tasks[1].source).toMatchObject({ kind: "data", rows: expect.arrayContaining([["North", "40", "53", "62"]]) });
    const invalid = structuredClone(senior) as MockPaper;
    const [summary, report] = invalid.sections.at(-1)!.questions;
    if (summary.type !== "writing" || report.type !== "writing") throw new Error("Invalid fixture");
    const table = report.writingTask!.dataTable!;
    table.rows[0].pop();
    expect(mockPaperSchema.safeParse(invalid).success).toBe(false);
    table.rows[0].push(62);
    delete summary.writingTask!.sourceText;
    expect(mockPaperSchema.safeParse(invalid).success).toBe(false);
  });

  it("finds retired catalog entries only for historical review", () => {
    const slug = "hsg-writing-thcs-repair-workshop-v1";
    expect(getWritingPromptBySlug(slug)?.sourceTitle).toBe("Buổi học sửa đồ ở trường");
    expect(isReviewOnlyWritingPrompt(slug)).toBe(true);
    expect(projectContestPapers([projectionFixture("THCS")]).writing.some(item => item.slug === slug)).toBe(false);
  });
});
