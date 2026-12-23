import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ findMany: vi.fn(), findFirst: vi.fn(), query: vi.fn(), write: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  contest: { findMany: db.findMany, findFirst: db.findFirst },
  $queryRaw: db.query,
  problem: { create: db.write, createMany: db.write, upsert: db.write },
  question: { create: db.write, createMany: db.write, upsert: db.write },
} }));

import { getContestProjection, getContestPractice, getContestPracticeIndex } from "./contest-projection.server";
import { projectContestPapers, toLearnerContestPractice } from "./contest-projection";
import { objectiveProjectionFixture, projectionFixture } from "./contest-projection.fixture";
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
    const archive = projectionFixture("THCS");
    db.query.mockImplementation((parts: TemplateStringsArray) => parts.join("").includes("string_agg")
      ? Promise.resolve([{ version: "unit-archive" }])
      : Promise.resolve([{ ...archive, paper: archive.timedMockPaper!.paper }]));
    db.findFirst.mockResolvedValue(archive);
    expect((await getContestPracticeIndex()).some(card => card.id === entries[0].id)).toBe(true);
    const entry = (await getContestPractice(entries[0].id))!;
    expect(db.query.mock.calls.filter(([parts]) => parts.join("").includes("jsonb_strip_nulls"))).toHaveLength(1);
    expect(db.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: archive.id, status: "ENDED", visibility: "PUBLIC" }),
    }));
    const sql = db.query.mock.calls[1][0].join("");
    expect(sql).not.toMatch(/'variants'|'explanation'|'key'/);
    const learner = toLearnerContestPractice(entry);
    expect(JSON.stringify(learner)).not.toMatch(/examOrigin|tỉnh thử nghiệm|archive-thcs|SECRET-EXPLANATION|"key":/);
    expect(db.write).not.toHaveBeenCalled();
  });

  it("scores only the requested practice group and rejects stale, blank or foreign answers", () => {
    const [mcq, wordForm, rewrite] = projectContestPapers([projectionFixture("THCS")]).practice;
    const revision = toLearnerContestPractice(mcq).revision;
    expect(gradeContestPractice(mcq, revision, { "q-1": "a" })).toMatchObject({ grade: { score: 1, max: 1, items: { "q-1": { status: "correct" } } } });
    expect(gradeContestPractice(mcq, revision, { "q-1": "b" })).toMatchObject({ grade: { score: 0, items: { "q-1": { status: "incorrect" } } } });
    expect(gradeContestPractice(wordForm, toLearnerContestPractice(wordForm).revision, { "q-1": " IMPORTANCE  " })).toMatchObject({ grade: { score: 1, max: 2 } });
    expect(gradeContestPractice(rewrite, toLearnerContestPractice(rewrite).revision, { "q-1": "Seen her since May." })).toMatchObject({ grade: { score: 1, max: 1 } });
    expect(gradeContestPractice(mcq, revision, {})).toHaveProperty("error");
    expect(gradeContestPractice(mcq, revision, { "q-2": "a" })).toHaveProperty("error");
    expect(gradeContestPractice(mcq, "stale", { "q-1": "a" })).toHaveProperty("error");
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
    expect(projectContestPapers([legacy]).practice.map(entry => entry.level)).toEqual(["THCS", "THCS", "THCS"]);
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


  it.each(["THCS", "THPT"] as const)("covers whole Reading and Use of English sections for %s", level => {
    const fixture = objectiveProjectionFixture(level);
    const { practice } = projectContestPapers([fixture]);
    expect(practice.filter(entry => entry.bank === "use-of-english").map(entry => entry.format))
      .toEqual(["mcq", "wordForm", "transformation", "pronunciation", "prepositions"]);
    const [entry] = practice.filter(entry => entry.bank === "reading");
    const learner = toLearnerContestPractice(entry);
    expect(learner).toMatchObject({
      title: `[${level}] Reading – Reading Comprehension 1`,
      section: {
        groups: [{ first: 1, last: 1, instructions: "Choose the best title." }, { first: 2, last: 2, instructions: "Use no more than two words." }],
        questions: [{ id: "q-1", number: 9 }, { id: "q-2", number: 10, wordLimit: 2 }],
      },
    });
    for (const practice of projectContestPapers([fixture]).practice) {
      const json = JSON.stringify(toLearnerContestPractice(practice));
      expect(json).not.toMatch(/examOrigin|Sở GD&ĐT|Kỳ thi thử nghiệm|2025–2026|archive-thc|archive-thp|example.invalid|acceptedKeys|variants|"key":/);
    }
    const answer = gradeContestPractice(entry, learner.revision, { "q-1": "b", "q-2": " WIDER  GRASS. " });
    expect(answer.grade).toMatchObject({ score: 5, max: 5, items: { "q-1": { status: "correct" }, "q-2": { status: "correct" } } });
    expect(JSON.stringify(answer.grade)).not.toMatch(/examOrigin|Kỳ thi thử nghiệm|2025–2026/);
    expect(gradeContestPractice(entry, learner.revision, { "q-2": "wide grass strips" }).grade)
      .toMatchObject({ score: 0, items: { "q-2": { status: "incorrect" } } });
    const edited = structuredClone(entry);
    const question = edited.paper.sections[0].questions[1];
    if (question.type !== "text") throw new Error("Expected a text item");
    question.variants = ["vegetation"];
    expect(gradeContestPractice(edited, learner.revision, { "q-2": "grass" })).toHaveProperty("error");
  });

  it.each([
    ["reading", "comprehension", "grass"],
    ["use-of-english", "wordForm", "importance"],
  ] as const)("keeps the source attribution out of %s taking data and grading responses", (bank, format, answer) => {
    const fixture = objectiveProjectionFixture("THPT");
    const paper = fixture.timedMockPaper!.paper as MockPaper;
    const section = paper.sections.find(item => item.id === (bank === "reading" ? "field-notes" : "word-formation"))!;
    const question = section.questions.find(item => item.type === "text")!;
    const title = fixture.title.toLowerCase().replaceAll(" ", "  ");
    question.prompt += ` (${title} / ${fixture.sourceName!.toLowerCase()})`;
    question.explanation = `Graded rationale (${title} / ${fixture.sourceName!.toLowerCase()} / ${fixture.slug} / ${paper.source.url})`;
    const entry = projectContestPapers([fixture]).practice.find(item => item.bank === bank && item.format === format)!;
    const learner = toLearnerContestPractice(entry);
    const taking = JSON.stringify(learner);
    const keys = bank === "reading" ? { "q-2": answer } : { "q-1": answer };
    const submitted = gradeContestPractice(entry, learner.revision, keys);
    const review = JSON.stringify(submitted.grade);
    expect(taking).not.toMatch(/examOrigin|kỳ thi thử nghiệm|sở gd&đt|archive-thpt|example\.invalid|"(?:key|acceptedKeys|variants|explanation)":/iu);
    expect(review).toContain("Graded rationale");
    expect(review).toContain(answer);
    expect(review).not.toMatch(/examOrigin|kỳ thi thử nghiệm|sở gd&đt|archive-thpt|example\.invalid/iu);
  });

  it.each([
    ["Guided Cloze", "Điền từ có lựa chọn", "choice", "guidedCloze"],
    ["Open Cloze", "Điền một từ", "text", "openCloze"],
    ["Gapped Text", "Ghép câu vào đoạn văn", "choice", "gappedText"],
    ["Matching", "Match each paragraph with the best heading.", "choice", "matchingTfng"],
    ["True / False / Not Given", "", "choice", "matchingTfng"],
    ["Sentence Arrangement", "Xếp câu theo thứ tự", "choice", "sentenceArrangement"],
    ["Short Answer", "Answer the questions in two words.", "text", "shortAnswer"],
  ] as const)("classifies %s", (title, instructions, type, expected) => {
    const row = objectiveProjectionFixture("THCS");
    const paper = row.timedMockPaper!.paper as MockPaper;
    const section = paper.sections.find(section => section.category === "READING")!;
    section.id = "exercise";
    section.title = title;
    section.instructions = instructions;
    delete section.subjectGroups;
    const omitted = section.questions.find(question => question.type !== type)!;
    section.questions = section.questions.filter(question => question.type === type);
    paper.registration!.originalQuestions! -= 1;
    paper.registration!.originalPoints! -= omitted.points;
    expect(projectContestPapers([row]).practice.find(entry => entry.bank === "reading")?.format).toBe(expected);
  });

  it("finds retired catalog entries only for historical review", () => {
    const slug = "hsg-writing-thcs-repair-workshop-v1";
    expect(getWritingPromptBySlug(slug)?.sourceTitle).toBe("Buổi học sửa đồ ở trường");
    expect(isReviewOnlyWritingPrompt(slug)).toBe(true);
    expect(projectContestPapers([projectionFixture("THCS")]).writing.some(item => item.slug === slug)).toBe(false);
  });
});
