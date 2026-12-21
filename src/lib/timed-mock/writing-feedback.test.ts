import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countWords } from "@/lib/writing-grader-shared";
import { writingParagraphs } from "@/lib/writing-task";
import { contestWritingPayload, gradeContestWriting } from "./grading";
import { formatMockWritingPoints } from "./paper";
import { projectMockReview } from "./review";
import { scoreMock, writingTasks } from "./scoring";
import { testMockPaper } from "./test-paper";
import { decodeContestWriting, needsContestWritingRetry, projectWritingFeedback } from "./writing-feedback";
import type { WritingTaskMetadata } from "./writing-task";

vi.mock("server-only", () => ({}));

const paper = testMockPaper();
const letter = paper.sections.at(-1)!.questions[1];
const choice = paper.sections.at(-1)!.questions[2];
if (letter.type !== "writing" || choice.type !== "writing") throw Error("Missing test tasks");

const text = "I’d start a roof garden.\r\n\r\nWe can use rain-water. We can use rain-water.";
const answers = {
  letter: { choice: "", text: "Dear Principal,\nOur science club would like to borrow the empty greenhouse.\nYours faithfully,\nMai" },
  "long-task": { choice: "story", text },
};

const letterSpec: WritingTaskMetadata = {
  title: "Thư gửi hiệu trưởng", genre: "letter", audience: "Hiệu trưởng", register: "Trang trọng",
  length: { kind: "target", min: 80, max: 100 },
  requirements: [
    { id: "purpose", label: "Nêu mục đích", required: true },
    { id: "plan", label: "Nêu kế hoạch sử dụng", required: true },
  ],
};
letter.writingTask = letterSpec;
choice.choices[0].writingTask = {
  title: "Lựa chọn 1 · Truyện", genre: "story", opening: "I’d start a roof garden.",
  length: { kind: "range", min: 200, max: 250 },
  requirements: [{ id: "opening", label: "Dùng câu mở bắt buộc", required: true }],
  scoreStep: 0.5,
};
choice.choices[1].writingTask = {
  title: "Lựa chọn 2 · Bài nghị luận", genre: "essay", length: { kind: "minimum", min: 250 },
  requirements: [{ id: "stance", label: "Nêu lập trường", required: true }],
};
const tasks = writingTasks(paper, answers).tasks;

function output() {
  return { criteria: {
    letter: {
      criteria: { content: { score: 15, comment: "Thư nêu mục đích nhưng thiếu kế hoạch." } },
      requirements: { purpose: { status: "met", comment: "Mục đích xuất hiện ở dòng hai." },
        plan: { status: "missing", comment: "Chưa có thời điểm sử dụng." } },
      summary: "Thêm thời điểm và người phụ trách.",
      strengths: [{ comment: "Nêu lời đề nghị trực tiếp.", evidence: { paragraphId: 2, excerpt: "borrow the empty greenhouse" } }],
      annotations: [{ kind: "improvement", criterionId: "content", requirementId: "plan",
        evidence: { paragraphId: 2, excerpt: "borrow the empty greenhouse" },
        reason: "Nêu ngày và giờ mượn sau lời đề nghị.", revision: "borrow the greenhouse on Friday afternoon" }],
      revisionPlan: ["Thêm lịch mượn sau câu đề nghị."],
    },
    "long-task:story": {
      criteria: { content: { score: 23, comment: "Lựa chọn của nhân vật đã rõ." } },
      requirements: { opening: { status: "met", comment: "Giữ nguyên câu mở bắt buộc." } },
      summary: "Phát triển hệ quả của lựa chọn.",
      strengths: [] as Array<{ comment: string; evidence: { paragraphId: number; excerpt: string } }>,
      annotations: [{ kind: "improvement", criterionId: "content", evidence: { paragraphId: 2, excerpt: "We can use rain-water." },
        reason: "Thêm một hành động của nhân vật.", revision: "I dragged a barrel under the drainpipe." }],
      revisionPlan: ["Nêu nhân vật làm gì sau khi chọn dùng nước mưa."],
    },
  } };
}

const decode = (value: unknown) => decodeContestWriting(value, tasks, paper.version, false, "test-model");

const errorSamples = [
  ["Students wants to help", "Students want to help"],
  ["They join in and learning", "They join in and learn"],
  ["They ask friends help", "They ask friends to help"],
  ["in the internet", "on the internet"],
  ["a traditionnal story", "a traditional story"],
  ["He record an interview", "He records an interview"],
  ["She explained it clear", "She explained it clearly"],
  ["yesterday and publish it", "yesterday and published it"],
];

function calibrationFixture(errorCount: number, words = 150) {
  const exam = testMockPaper();
  const question = exam.sections.at(-1)!.questions[2];
  if (question.type !== "writing") throw Error("Missing calibration task");
  question.points = 15;
  question.rubric = [
    { id: "content", label: "Phát triển ý", max: 8, anchors: "Assess relevant examples." },
    { id: "grammar-accuracy", label: "Ngữ pháp & độ chính xác", max: 7, anchors: "Assess grammar and accuracy." },
  ];
  const snippets = errorSamples.slice(0, errorCount);
  const sentences = snippets.map(([excerpt]) => `${excerpt}.`).join(" ");
  const response = sentences + " words".repeat(words - countWords(sentences));
  const submission = { "long-task": { choice: "story", text: response } };
  const task = writingTasks(exam, submission).tasks[0];
  const body = {
    annotations: snippets.map(([excerpt, revision]) => ({
      criterionId: "grammar-accuracy", kind: "error", evidence: { paragraphId: 1, excerpt },
      reason: "Sửa dạng từ để phù hợp với cấu trúc câu.", revision,
    })),
    criteria: {
      content: { score: 8, comment: "Bài có ví dụ về cách chia sẻ câu chuyện." },
      "grammar-accuracy": { score: 7, comment: "Bài dùng các dạng câu với chủ ngữ khác nhau." },
    },
    summary: "Kiểm tra từng câu trước khi nộp bài.",
    requirements: { response: { status: "met", comment: "Bài có câu trả lời theo đề." } },
    strengths: [],
    revisionPlan: ["Kiểm tra dạng động từ trong từng câu."],
  };
  return { exam, submission, task, body, decode: (integerPoints = false) =>
    decodeContestWriting({ criteria: { "long-task:story": body } }, [task], exam.version, integerPoints, "test-model")! };
}

describe("contest Writing score calibration", () => {
  it.each([
    [0, 7], [1, 7], [2, 7], [3, 5], [4, 5], [5, 4], [6, 4], [7, 3.3], [8, 3.3],
  ])("uses the grammar ceiling for %i errors and keeps the total in sync", (errorCount, score) => {
    const { exam, submission, task, decode } = calibrationFixture(errorCount);
    const grades = decode();
    expect(grades[0].criteria.map(item => item.score)).toEqual([8, score]);
    expect(grades[0].feedback?.data.criteria["grammar-accuracy"].score).toBe(score);
    const result = scoreMock(exam, submission, grades);
    expect(result).toMatchObject({ pending: null, total: 8 + score });
    expect(projectMockReview(exam, submission, result, true).items[task.id]).toMatchObject({
      points: 8 + score, feedback: { criteria: [expect.objectContaining({ id: "content" }), expect.objectContaining({ id: "grammar-accuracy" })] },
    });
  });

  it.each([[99, 7], [100, 5], [220, 5], [221, 7]])("uses actual response length (%i words)", (words, score) => {
    const { decode } = calibrationFixture(3, words);
    const grade = decode()[0];
    expect(grade.feedback?.wordCount).toBe(words);
    expect(grade.criteria[1].score).toBe(score);
  });

  it("respects the paper's score step and leaves a score already below the ceiling intact", () => {
    const { task, body, decode } = calibrationFixture(7);
    expect(decode(true)[0].criteria[1].score).toBe(3);
    task.description.scoreStep = 0.25;
    expect(decode()[0].criteria[1].score).toBe(3.25);
    body.criteria["grammar-accuracy"].score = 2.75;
    expect(decode()[0].criteria[1].score).toBe(2.75);
  });

  it("counts only distinct verified errors and leaves previously saved grades intact", () => {
    const { task, exam, body, decode } = calibrationFixture(1);
    const [first] = body.annotations;
    body.annotations.push(first, { ...first, kind: "improve", revision: "Students are willing to help" },
      { ...first, evidence: { paragraphId: 1, excerpt: "Not in the response" } });
    const [grade] = decode();
    expect(grade.criteria[1].score).toBe(7);
    expect(grade.feedback?.data.annotations.map(note => note.kind)).toEqual(["error", "improve"]);

    const saved = calibrationFixture(3);
    const [dense] = saved.decode();
    dense.criteria[1].score = 7;
    dense.feedback!.data.criteria["grammar-accuracy"].score = 7;
    expect(projectWritingFeedback(dense.feedback, saved.task, saved.exam.version, dense.criteria)?.annotations).toHaveLength(3);
    expect(projectWritingFeedback(grade.feedback, task, exam.version, grade.criteria)?.annotations).toHaveLength(2);
  });
});

describe("contest Writing feedback validation", () => {
  it("uses the snapshot, isolates choices and computes the same word count independently", () => {
    const [first, second] = contestWritingPayload(tasks, false);
    expect(first).toMatchObject({ genre: "letter", audience: "Hiệu trưởng", length: { kind: "target", min: 80, max: 100 } });
    expect(second.prompt).toContain("Tell the story");
    expect(second.prompt).not.toMatch(/Explain who|school garden/);
    expect(second.openingMatches).toBe(true);
    expect(contestWritingPayload(writingTasks(paper, { ...answers, "long-task": { choice: "story", text: "A different opening." } }).tasks, false)[1].openingMatches).toBe(false);
    expect(contestWritingPayload(writingTasks(paper, { ...answers, "long-task": { choice: "essay", text: "I disagree with the plan." } }).tasks, false)[1])
      .toMatchObject({ optionId: "essay", genre: "essay", length: { kind: "minimum", min: 250 } });
    expect(second.wordCount).toBe(countWords(text));
    expect(countWords(" \r\nI’d buy 2 well-made pens. ")).toBe(5);
    expect([79, 80, 100, 101, 199, 200, 249, 250, 251].map(n => countWords("word ".repeat(n))))
      .toEqual([79, 80, 100, 101, 199, 200, 249, 250, 251]);
    expect(writingTasks(paper, { letter: { choice: "", text: " \r\n" } }).tasks).toEqual([]);
    expect(scoreMock(paper, { "long-task": { choice: "unknown", text } })).toMatchObject({ pending: "selection", total: null });
  });

  it("validates together, keeps points, and projects only verified evidence with safe positions", () => {
    const grades = decode(output())!;
    const result = scoreMock(paper, answers, grades);
    const review = projectMockReview(paper, answers, result, true);
    expect(result).toMatchObject({ total: 38, max: 200, pending: null });
    const feedback = review.items.letter.feedback!;
    const evidence = feedback.strengths[0].evidence;
    expect(answers.letter.text.slice(evidence.span!.start, evidence.span!.end)).toBe(evidence.excerpt);
    expect(review.items["long-task"].feedback?.annotations[0].evidence).toMatchObject({ paragraphId: 2, span: null });
    expect(JSON.stringify(review)).not.toMatch(/test-model|rubricVersion|promptVersion|schemaVersion/);
    expect(review.items["long-task"].answer).toEqual(answers["long-task"]);
    expect(writingParagraphs(text)[1].start).toBe(text.indexOf("We can"));
    expect(formatMockWritingPoints(23, 10)).toBe("2,3");
    expect(formatMockWritingPoints(30, 10)).toBe("3,0");
    expect(formatMockWritingPoints(10, 10)).toBe("1,0");
    const legacy = grades.map(({ id, criteria }) => ({ id, criteria }));
    expect(projectMockReview(paper, answers, scoreMock(paper, answers, legacy), true).items["long-task"])
      .toMatchObject({ grade: legacy[1], points: 23, status: "graded", feedback: undefined });
  });

  it("keeps older schemaVersion 2 requirement notes readable and requires a quote and revision for new notes", () => {
    const grades = decode(output())!;
    const stored = grades[0].feedback!;
    const historical = { ...stored, data: { ...stored.data, annotations: [{
      criterionId: "content", kind: "error", requirementId: "plan", reason: "Nêu thời điểm dự kiến.",
    }] } };
    expect(projectWritingFeedback(historical, tasks[0], paper.version, grades[0].criteria)?.annotations)
      .toMatchObject([{ requirementId: "plan", evidence: null, revision: null }]);
    const incoming = output();
    Object.assign(incoming.criteria.letter.annotations[0], { revision: null });
    expect(decode(incoming)?.[0].feedback?.data.annotations).toEqual([]);
  });

  it("resolves smart quotes and spacing to original offsets and keeps valid saved notes alongside damaged ones", () => {
    const original = "I’d call it “our\t garden”.\n\nWe can use rain-water.";
    const localTasks = writingTasks(paper, { ...answers, "long-task": { choice: "story", text: original } }).tasks;
    const value = output();
    const story = value.criteria["long-task:story"];
    story.annotations[0].evidence = { paragraphId: 1, excerpt: `I'd call it "our   garden"` };
    const grade = decodeContestWriting(value, localTasks, paper.version, false, "test-model")![1];
    const data = grade.feedback!.data;
    const [good] = data.annotations;
    expect(good.evidence?.excerpt).toBe("I’d call it “our\t garden”");
    data.annotations.push({ ...good, evidence: { paragraphId: 1, excerpt: "a nonexistent quote" } },
      { ...good, criterionId: "invalid" }, { ...good, requirementId: "invalid" });
    data.strengths.push({ comment: "Ví dụ cụ thể.", evidence: { paragraphId: 2, excerpt: "use rain-water" } },
      { comment: "Dẫn chứng sai.", evidence: { paragraphId: 2, excerpt: "water the roof" } });
    const feedback = projectWritingFeedback(grade.feedback, localTasks[1], paper.version, grade.criteria)!;
    expect(feedback.annotations).toHaveLength(1);
    const quote = feedback.annotations[0].evidence!;
    expect(original.slice(quote.span!.start, quote.span!.end)).toBe(quote.excerpt);
    expect(feedback.strengths).toHaveLength(1);
  });

  it("retains later errors ahead of improvements when over the annotation limit", () => {
    const { body, decode } = calibrationFixture(6);
    const [first] = body.annotations;
    body.annotations.unshift(...Array.from({ length: 4 }, () => ({ ...first, kind: "improve" })));
    expect(decode()[0].feedback?.data.annotations.map(note => note.kind)).toEqual([
      "error", "error", "error", "error", "error", "error", "improve", "improve",
    ]);
  });

  it.each([
    ["negative", -1, 0], ["above max", 31, 30], ["wrong step", 22.3, 22.5], ["NaN", NaN, null],
  ])("normalizes a %s score when numeric and finite", (_name, score, expected) => {
    const value = output();
    value.criteria["long-task:story"].criteria.content.score = score;
    const grades = decode(value);
    if (expected === null) expect(grades).toBeNull();
    else expect(grades?.[1].criteria[0].score).toBe(expected);
  });

  it("uses the selected task and the trusted rubric, keeping optional fields independent", () => {
    const value = output();
    const story = value.criteria["long-task:story"];
    expect(decode({ criteria: { letter: value.criteria.letter } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, unknown: story } })).toHaveLength(2);
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, criteria: {} } } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, requirements: {} } } })?.[1].feedback?.data.requirements).toEqual({});
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, optionId: "essay" } } })?.[1].feedback?.data.optionId).toBe("story");
    expect(decode({ criteria: { letter: value.criteria.letter, "long-task:essay": story } })).toBeNull();
    story.annotations[0].evidence.excerpt = "borrow the empty greenhouse";
    const safe = decode(value)!;
    expect(safe[1].feedback?.data.annotations).toEqual([]);
    expect(JSON.stringify(safe[1])).not.toContain("borrow the empty greenhouse");
    const linked = output();
    const quote = linked.criteria["long-task:story"].annotations[0];
    Object.assign(quote, { paragraphId: 999 });
    const grades = decode(linked)!;
    expect(grades[1].feedback?.data.annotations).toMatchObject([{ requirementId: null, paragraphId: 2 }]);
    Object.assign(quote, { requirementId: "not-a-requirement" });
    expect(decode(linked)![1].feedback?.data.annotations).toEqual([]);
    Object.assign(quote, { requirementId: null });
    quote.criterionId = "not-a-criterion";
    expect(decode(linked)![1].feedback?.data.annotations).toEqual([]);
    expect(projectWritingFeedback(grades[0].feedback, tasks[0], "different-paper", grades[0].criteria)).toBeNull();
  });

  it("clips long strings at word boundaries and keeps the first valid entries within each limit", () => {
    const longText = (size: number) => `bài viết ${"a".repeat(size - 9)} tiếp theo`;
    const excerpt = longText(160);
    const expandedTasks = writingTasks(paper, { ...answers, "long-task": { choice: "story", text: `${text}\n${excerpt}` } }).tasks;
    const value = output();
    const story = value.criteria["long-task:story"];
    story.summary = longText(259);
    story.criteria.content.comment = longText(220);
    story.requirements.opening.comment = longText(180);
    story.annotations = Array.from({ length: 10 }, () => ({
      ...story.annotations[0], evidence: { paragraphId: 3, excerpt },
      reason: longText(239), revision: longText(220),
    }));
    story.strengths = Array.from({ length: 3 }, () => ({
      comment: longText(180), evidence: { paragraphId: 3, excerpt },
    }));
    story.strengths[0].evidence = { paragraphId: 1, excerpt: "not in the response" };
    story.revisionPlan = [" ", ...Array.from({ length: 4 }, () => longText(180))];
    value.criteria.letter.annotations = Array.from({ length: 8 }, () => value.criteria.letter.annotations[0]);

    const grades = decodeContestWriting(value, expandedTasks, paper.version, false, "test-model")!;
    expect(grades[0].feedback?.data.annotations).toHaveLength(6);
    const feedback = projectWritingFeedback(grades[1].feedback, expandedTasks[1], paper.version, grades[1].criteria)!;
    expect(feedback.annotations).toHaveLength(8);
    expect(feedback.strengths).toHaveLength(2);
    expect(feedback.revisionPlan).toHaveLength(3);
    expect(feedback.summary).toBe(longText(259).slice(0, 259));
    expect(feedback.criteria[0].comment).toBe(longText(220).slice(0, 220));
    expect(feedback.requirements[0].comment).toBe(longText(180).slice(0, 180));
    expect(feedback.annotations[0]).toMatchObject({ reason: longText(239).slice(0, 239), revision: longText(220).slice(0, 220),
      evidence: { excerpt: excerpt.slice(0, 160) } });
    expect(feedback.strengths[0].comment).toBe(longText(180).slice(0, 180));
    expect(feedback.revisionPlan[0]).toBe(longText(180).slice(0, 180));
  });

  it("drops unknown or missing kinds and discards praise on a sentence marked erroneous", () => {
    const value = output();
    const story = value.criteria["long-task:story"];
    for (const kind of ["unknown", undefined]) {
      expect(decode({ criteria: { ...value.criteria,
        "long-task:story": { ...story, annotations: [{ ...story.annotations[0], kind }] },
      } })?.[1].feedback?.data.annotations).toEqual([]);
    }
    story.annotations = [
      { ...story.annotations[0], kind: "error" },
      { ...story.annotations[0], kind: "praise" },
      { ...story.annotations[0], kind: "praise", evidence: { paragraphId: 1, excerpt: "start a roof garden" } },
    ];
    const grades = decode(value)!;
    expect(grades[1].feedback?.data.annotations.map(note => note.kind)).toEqual(["error", "praise"]);
    expect(grades[1].feedback?.data.annotations[1].evidence?.paragraphId).toBe(1);
    expect(needsContestWritingRetry(grades)).toBe(false);
  });
});

describe("contest Writing fallback", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", undefined);
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-account");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "test-token");
    vi.stubEnv("CLOUDFLARE_WRITING_MODEL", undefined);
    vi.stubEnv("WRITING_AI_GLOBAL_DAILY_LIMIT", "15");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends annotations before scores and parses a Workers AI response in that order", async () => {
    const { task, exam, body } = calibrationFixture(3);
    expect(Object.keys(body).slice(0, 3)).toEqual(["annotations", "criteria", "summary"]);
    const response = JSON.stringify({ criteria: { "long-task:story": body } });
    const request = vi.fn(async (_url: string, init: RequestInit) => {
      const payload = JSON.parse(String(init.body));
      expect(payload.max_tokens).toBe(4_200);
      const taskFields = payload.response_format.json_schema.properties.criteria.properties["long-task:story"].properties;
      expect(Object.keys(taskFields).slice(0, 3)).toEqual(["annotations", "criteria", "summary"]);
      expect(payload.messages[0].content).toContain("scan every sentence in order");
      return Response.json({ result: { response } });
    });
    vi.stubGlobal("fetch", request);
    const [grade] = await gradeContestWriting([task], exam);
    expect(request).toHaveBeenCalledTimes(1);
    expect(grade.criteria[1].score).toBe(5);
    expect(Object.keys(grade.feedback!.data).slice(0, 3)).toEqual(["summary", "strengths", "annotations"]);
  });

  it("keeps six verified notes, excludes the invented seventh from the cap and completes V2 in one request", async () => {
    const { task, exam, submission, body } = calibrationFixture(6);
    task.rubric[0].max = 4;
    body.criteria.content.score = 4;
    task.rubric.push({ id: "vocabulary", label: "Vốn từ", max: 2, anchors: "Assess vocabulary." },
      { id: "cohesion", label: "Mạch lạc", max: 2, anchors: "Assess linking." });
    Object.assign(body.criteria, {
      vocabulary: { score: 2, comment: "Từ vựng đúng chủ đề." },
      cohesion: { score: 1.96, comment: "Ý được nối theo trình tự." },
    });
    body.annotations.unshift({ ...body.annotations[0], evidence: { paragraphId: 1, excerpt: "not written by the student" } });
    const request = vi.fn(async () => Response.json({ result: { response: JSON.stringify({ criteria: { "long-task:story": body } }) } }));
    vi.stubGlobal("fetch", request);
    const grades = await gradeContestWriting([task], exam);
    expect(request).toHaveBeenCalledTimes(1);
    expect(grades[0].feedback?.data.annotations).toHaveLength(6);
    expect(grades[0].criteria.map(item => item.score)).toEqual([4, 4, 2, 2]);
    expect(scoreMock(exam, submission, grades).total).toBe(12);
  });

  it.each(["malformed JSON", "missing criteria", "length"])("uses one legacy request after %s and authorizes it separately", async kind => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: { response: kind === "malformed JSON" ? "unreadable" : "{}",
        finish_reason: kind === "length" ? "length" : "stop" } }))
      .mockResolvedValueOnce(Response.json({ result: { response: JSON.stringify({ criteria: { letter: { content: 15 }, "long-task": { content: 23 } } }) } }));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn(async () => { expect(request).toHaveBeenCalledTimes(1); });
    const grades = await gradeContestWriting(tasks, paper, authorize);
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(grades.map(grade => grade.criteria[0].score)).toEqual([15, 23]);
    expect(grades.every(grade => !grade.feedback)).toBe(true);
    expect(warn).toHaveBeenCalledWith("[contest-writing]", expect.objectContaining({ event: "legacy-fallback" }));
    if (kind === "length") expect(warn).toHaveBeenCalledWith("[contest-writing]", expect.objectContaining({ finishReason: "length" }));
  });

  it("propagates a provider rate limit after the 8B fallback without another grading request", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn(async () => new Response(null, { status: 429 }));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn();
    await expect(gradeContestWriting(tasks, paper, authorize)).rejects.toMatchObject({ code: "PROVIDER_RATE_LIMITED" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
  });

  it("skips the fallback provider call when its separate authorization is denied", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn().mockResolvedValueOnce(Response.json({ result: { response: "{}" } }));
    vi.stubGlobal("fetch", request);
    const denied = new Error("fallback quota exhausted");
    await expect(gradeContestWriting(tasks, paper, async () => { throw denied; })).rejects.toBe(denied);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])("retries low-scoring praise-only feedback once (repair succeeds: %s)", async corrected => {
    const praiseOnly = output();
    const story = praiseOnly.criteria["long-task:story"];
    story.annotations = [{ ...story.annotations[0], kind: "praise" }];
    expect(needsContestWritingRetry(decode(praiseOnly)!)).toBe(true);
    story.criteria.content.score = 25.5;
    expect(needsContestWritingRetry(decode(praiseOnly)!)).toBe(false);
    story.criteria.content.score = 23;

    const envelope = (value: unknown) => Response.json({ result: { response: JSON.stringify(value) } });
    const request = vi.fn()
      .mockResolvedValueOnce(envelope(praiseOnly))
      .mockResolvedValueOnce(envelope(corrected ? output() : {}));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn(async () => {});
    const grades = await gradeContestWriting(tasks, paper, authorize);
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
    const retry = JSON.parse(String((request.mock.calls[1][1] as RequestInit).body));
    expect(retry.messages[0].content).toContain("Recheck the original text specifically");
    expect(grades[1].feedback?.data.annotations[0].kind).toBe(corrected ? "improve" : "praise");
  });
});

describe.skipIf(process.env.WRITING_PROVIDER_SMOKE !== "1")("Workers AI synthetic Writing smoke", () => {
  beforeEach(() => {
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
  });

  it("grades two distinct tasks with one request within the existing token and time limits", async () => {
    const start = Date.now();
    const long = ("The council wanted to pave the garden. I asked for a trial before deciding. We agreed to collect rainwater and measure how much the vegetables grew. My friend doubted our plan, so I showed her the water meter. ").repeat(6);
    const synthetic = { ...answers, "long-task": { choice: "story", text: `${text}\n\n${long}` } };
    let measured: { requests: number; outputTokens?: number; finish?: string } = { requests: 0 };
    const fetchReal = globalThis.fetch;
    vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => {
      measured.requests += 1;
      const response = await fetchReal(...args);
      try {
        const data = await response.clone().json();
        measured = { ...measured, outputTokens: data.result?.usage?.completion_tokens, finish: data.result?.finish_reason };
      } catch { /* The application validates provider responses. */ }
      return response;
    });
    try {
      const grades = await gradeContestWriting(writingTasks(paper, synthetic).tasks, paper);
      expect(grades.map(row => row.id)).toEqual(["letter", "long-task"]);
    } finally {
      console.info("Workers AI smoke", { ...measured, durationMs: Date.now() - start });
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
    expect(measured.requests).toBe(1);
  }, 55_000);
});
