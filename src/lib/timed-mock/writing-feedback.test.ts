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

  it.each([
    ["negative", -1], ["above max", 31], ["wrong step", 22.3], ["NaN", NaN],
  ])("rejects a %s score", (_name, score) => {
    const value = output();
    value.criteria["long-task:story"].criteria.content.score = score;
    expect(decode(value)).toBeNull();
  });

  it("rejects missing or extra entries, fabricated quotes, wrong option and oversized feedback", () => {
    const value = output();
    const story = value.criteria["long-task:story"];
    expect(decode({ criteria: { letter: value.criteria.letter } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, unknown: story } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, criteria: {} } } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, requirements: {} } } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, optionId: "essay" } } })).toBeNull();
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, summary: "v".repeat(241) } } })).toBeNull();
    expect(decode({ criteria: { letter: value.criteria.letter, "long-task:essay": story } })).toBeNull();
    story.annotations[0].evidence.excerpt = "borrow the empty greenhouse";
    const safe = decode(value)!;
    expect(safe[1].feedback?.data.annotations).toEqual([]);
    expect(JSON.stringify(safe[1])).not.toContain("borrow the empty greenhouse");
    const linked = output();
    const quote = linked.criteria["long-task:story"].annotations[0];
    Object.assign(quote, { requirementId: "opening", paragraphId: 999 });
    const grades = decode(linked)!;
    expect(grades[1].feedback?.data.annotations).toMatchObject([{ requirementId: null, paragraphId: 2 }]);
    quote.criterionId = "not-a-criterion";
    expect(decode(linked)![1].feedback?.data.annotations).toEqual([]);
    expect(projectWritingFeedback(grades[0].feedback, tasks[0], "different-paper", grades[0].criteria)).toBeNull();
  });

  it("accepts expanded text bounds and 8 annotations, with a separate 6-note limit for letters", () => {
    const excerpt = "a".repeat(140);
    const expandedTasks = writingTasks(paper, { ...answers, "long-task": { choice: "story", text: `${text}\n${excerpt}` } }).tasks;
    const value = output();
    const story = value.criteria["long-task:story"];
    story.summary = "a".repeat(240);
    story.criteria.content.comment = "a".repeat(200);
    story.annotations = Array.from({ length: 8 }, () => ({
      ...story.annotations[0], evidence: { paragraphId: 3, excerpt },
      reason: "a".repeat(220), revision: "a".repeat(220),
    }));
    story.strengths = Array.from({ length: 3 }, () => ({
      comment: "Dùng ví dụ cụ thể.", evidence: { paragraphId: 3, excerpt },
    }));
    story.revisionPlan = Array.from({ length: 3 }, () => "a".repeat(180));
    value.criteria.letter.annotations = Array.from({ length: 6 }, () => value.criteria.letter.annotations[0]);
    const validate = (data: unknown) => decodeContestWriting(data, expandedTasks, paper.version, false, "test-model");
    const grades = validate(value)!;
    expect(grades[0].feedback?.data.annotations).toHaveLength(6);
    expect(projectWritingFeedback(grades[1].feedback, expandedTasks[1], paper.version, grades[1].criteria))
      .toMatchObject({ annotations: Array.from({ length: 8 }, () => expect.objectContaining({ evidence: expect.objectContaining({ excerpt }) })),
        strengths: Array.from({ length: 2 }, () => expect.anything()) });
    expect(validate({ criteria: { ...value.criteria,
      "long-task:story": { ...story, annotations: [...story.annotations, story.annotations[0]] } } })).toBeNull();
    expect(validate({ criteria: { ...value.criteria,
      letter: { ...value.criteria.letter, annotations: [...value.criteria.letter.annotations, value.criteria.letter.annotations[0]] } } })).toBeNull();
    const tooLong = [
      { ...story, criteria: { content: { ...story.criteria.content, comment: "a".repeat(201) } } },
      { ...story, annotations: [{ ...story.annotations[0], evidence: { paragraphId: 3, excerpt: "a".repeat(141) } }] },
      { ...story, annotations: [{ ...story.annotations[0], reason: "a".repeat(221) }] },
      { ...story, annotations: [{ ...story.annotations[0], revision: "a".repeat(221) }] },
      { ...story, revisionPlan: ["a".repeat(181)] },
      { ...story, revisionPlan: ["a", "b", "c", "d"] },
      { ...story, strengths: [...story.strengths, story.strengths[0]] },
    ];
    for (const invalid of tooLong) {
      expect(validate({ criteria: { ...value.criteria, "long-task:story": invalid } })).toBeNull();
    }
  });

  it("rejects unknown or missing kinds and discards praise on a sentence marked erroneous", () => {
    const value = output();
    const story = value.criteria["long-task:story"];
    for (const kind of ["unknown", undefined]) {
      expect(decode({ criteria: { ...value.criteria,
        "long-task:story": { ...story, annotations: [{ ...story.annotations[0], kind }] },
      } })).toBeNull();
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

  it.each(["malformed JSON", "invalid schema"])("uses one legacy request after %s and authorizes it separately", async kind => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: { response: kind === "malformed JSON" ? "unreadable" : "{}" } }))
      .mockResolvedValueOnce(Response.json({ result: { response: JSON.stringify({ criteria: { letter: { content: 15 }, "long-task": { content: 23 } } }) } }));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn(async () => { expect(request).toHaveBeenCalledTimes(1); });
    const grades = await gradeContestWriting(tasks, paper, authorize);
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
    expect(grades.map(grade => grade.criteria[0].score)).toEqual([15, 23]);
    expect(grades.every(grade => !grade.feedback)).toBe(true);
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
      .mockResolvedValueOnce(envelope(corrected ? output() : praiseOnly))
      .mockResolvedValueOnce(envelope({ criteria: { letter: { content: 15 }, "long-task": { content: 23 } } }));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn(async () => {});
    const grades = await gradeContestWriting(tasks, paper, authorize);
    expect(request).toHaveBeenCalledTimes(corrected ? 2 : 3);
    expect(authorize).toHaveBeenCalledTimes(corrected ? 1 : 2);
    const retry = JSON.parse(String((request.mock.calls[1][1] as RequestInit).body));
    expect(retry.messages[0].content).toContain("Recheck the original text specifically");
    expect(!!grades[1].feedback).toBe(corrected);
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
