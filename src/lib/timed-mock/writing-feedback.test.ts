import { beforeEach, describe, expect, it, vi } from "vitest";
import { countWords } from "@/lib/writing-grader-shared";
import { writingParagraphs } from "@/lib/writing-task";
import { contestWritingPayload, gradeContestWriting } from "./grading";
import { formatMockWritingPoints } from "./paper";
import { projectMockReview } from "./review";
import { scoreMock, writingTasks } from "./scoring";
import { testMockPaper } from "./test-paper";
import { contestWritingSchema, decodeContestWriting, projectWritingFeedback } from "./writing-feedback";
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
      annotations: [{ kind: "error", criterionId: "content", requirementId: "plan", reason: "Nêu ngày và giờ mượn sau lời đề nghị." }],
      revisionPlan: ["Thêm lịch mượn sau câu đề nghị."],
    },
    "long-task:story": {
      criteria: { content: { score: 23, comment: "Lựa chọn của nhân vật đã rõ." } },
      requirements: { opening: { status: "met", comment: "Giữ nguyên câu mở bắt buộc." } },
      summary: "Phát triển hệ quả của lựa chọn.",
      strengths: [],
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
    expect(decode({ criteria: { ...value.criteria, "long-task:story": { ...story, summary: "v".repeat(121) } } })).toBeNull();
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
    expect(contestWritingSchema(tasks, false, true).safeParse(output()).success).toBe(true);
    expect(contestWritingSchema(tasks, false, true).safeParse(linked).success).toBe(false);
    expect(decode(linked)![1].feedback?.data.annotations).toEqual([]);
    expect(projectWritingFeedback(grades[0].feedback, tasks[0], "different-paper", grades[0].criteria)).toBeNull();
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
