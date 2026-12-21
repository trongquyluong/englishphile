import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countWords } from "@/lib/writing-grader-shared";
import { truncateAtWordBoundary } from "@/lib/writing-task";
import { contestWritingPayload, gradeContestWriting } from "./grading";
import { projectMockReview } from "./review";
import { scoreMock, writingTasks } from "./scoring";
import { testMockPaper } from "./test-paper";
import { decodeContestProofreading, decodeContestWriting, projectWritingFeedback } from "./writing-feedback";
import { scoreWritingBands, writingBands } from "./writing-scoring";

vi.mock("server-only", () => ({}));

const basic = "Young people can help keep the culture of their hometown alive. First, there is several simple things we can do. We can ask older people tell us stories about the village and learning how to cook local dishes. We can put these stories in the internet so friends can read them at home. We can also make nice videos about traditionnal games and share them with people from other places. Our school can ask students takes part in a culture day. Students can bring old photos, teach a song, or show visitors how to make a small toy. At home, each family have a chance to talk about what they did in the past. This is a very good way to learn from our grandparents. In the end, even small actions at home can help keep local customs familiar to children for many years to come.";
const clean = "Preserving local culture begins with giving young people a reason to practise it. A school might pair pupils with experienced craftspeople and invite each pair to document how an object is made. Recording the process would preserve techniques that a finished object alone cannot explain. With permission, the pupils could publish a short bilingual account, crediting the artisan and explaining when the object is used. The account would reach readers beyond the village, while the workshop would give local children a chance to learn by doing. Heritage also needs room to change. A dance performed at a school festival can remain recognisable even if a younger generation chooses a different arrangement. Asking elders which elements carry meaning helps pupils make that choice responsibly. By combining accurate records with regular participation, schools can keep traditions available to future generations and give those generations a voice in deciding how the traditions continue in ways they find meaningful.";
const highestBands = { task: "excellent", coherence: "natural_varied", vocabulary: "c1_precise", grammar: "clean_varied" };
const comments = {
  summary: "Bài viết đề xuất các cách giữ gìn văn hóa địa phương.",
  task: "Bài triển khai ý qua các hoạt động ở trường và tại nhà.",
  coherence: "Các ý nối theo trình tự dễ theo dõi.",
  vocabulary: "Một số cụm từ có thể diễn đạt cụ thể hơn.",
  grammar: "Rà lại sự hòa hợp chủ vị trong từng câu.",
};
const languageErrors = [
  { quote: "there is several", category: "grammar", severity: "major", reason: "Chủ ngữ thực ở số nhiều.", fix: "there are several" },
  { quote: "ask older people tell", category: "grammar", severity: "major", reason: "Sau tân ngữ cần động từ có to.", fix: "ask older people to tell" },
  { quote: "and learning how", category: "grammar", severity: "major", reason: "Dùng dạng song song với động từ trước.", fix: "and learn how" },
  { quote: "in the internet", category: "grammar", severity: "major", reason: "Dùng giới từ on trong cụm này.", fix: "on the internet" },
  { quote: "traditionnal games", category: "spelling", severity: "major", reason: "Traditional chỉ có một chữ n ở phần cuối.", fix: "traditional games" },
  { quote: "students takes part", category: "grammar", severity: "major", reason: "Chủ ngữ số nhiều cần động từ take.", fix: "students take part" },
  { quote: "each family have", category: "grammar", severity: "major", reason: "Each family là chủ ngữ số ít.", fix: "each family has" },
];

function fixture(text: string, scoreStep: 0.1 | 0.25 | 0.5 | 1 = 0.1) {
  const paper = testMockPaper();
  const item = paper.sections.at(-1)!.questions[2];
  if (item.type !== "writing") throw Error("Missing Writing fixture");
  item.points = 15;
  item.rubric = [
    { id: "task-fulfillment", label: "Hoàn thành đề và phát triển ý", max: 4.5, anchors: "Develop relevant ideas." },
    { id: "organization", label: "Mạch lạc và liên kết", max: 3.5, anchors: "Link relevant ideas." },
    { id: "lexical-resource", label: "Vốn từ vựng", max: 3.5, anchors: "Use precise vocabulary." },
    { id: "grammar-accuracy", label: "Ngữ pháp và độ chính xác", max: 3.5, anchors: "Use accurate structures." },
  ];
  item.choices[0].writingTask = {
    title: "Bài viết", genre: "paragraph", opening: "Young people",
    length: { kind: "target", min: 130, max: 180 }, scoreStep,
    requirements: [{ id: "response", label: "Trả lời đề", required: true }],
  };
  const answers = { "long-task": { choice: "story", text } };
  const [task] = writingTasks(paper, answers).tasks;
  return { paper, task, answers };
}

function reply(bands = highestBands, errors = languageErrors.slice(0, 0)) {
  return {
    errors, improvements: [] as { quote: string; reason: string; fix: string }[],
    strengths: [] as { quote: string; reason: string }[], bands, comments: { ...comments },
    revisionPlan: ["Kiểm tra động từ trong từng câu."],
  };
}

function decode(f: ReturnType<typeof fixture>, data: ReturnType<typeof reply>) {
  const payload = { tasks: { "long-task:story": data } };
  const proofread = decodeContestProofreading(payload, [f.task])!;
  return decodeContestWriting(payload, [f.task], f.paper.version, false, "test-model", proofread)!.grades[0];
}

describe("deterministic Timed Mock Writing", () => {
  it("scores a 146-word B1 response with seven verified errors at 9.3/15", () => {
    const f = fixture(basic);
    expect(countWords(f.task.text)).toBe(146);
    const grade = decode(f, reply({ task: "strong", coherence: "mechanical_basic", vocabulary: "b1_simple", grammar: "noticeable_errors" }, languageErrors));
    expect(grade.criteria.map(item => item.score)).toEqual([3.6, 2.2, 2, 1.5]);
    expect(grade.feedback?.data.annotations).toHaveLength(7);
    const result = scoreMock(f.paper, f.answers, [grade]);
    expect(result.total).toBe(9.3);
    expect(result.total).toBe(grade.criteria.reduce((sum, item) => sum + Math.round(item.score * 100), 0) / 100);
    expect(projectMockReview(f.paper, f.answers, result, true).items["long-task"].feedback?.wordCount).toBe(146);
    f.task.rubric.forEach(criterion => { criterion.max *= 10; });
    f.task.description.scoreStep = 1;
    expect(decode(f, reply({ task: "strong", coherence: "mechanical_basic", vocabulary: "b1_simple", grammar: "noticeable_errors" }, languageErrors))
      .criteria.reduce((sum, item) => sum + item.score, 0)).toBe(93);
  });

  it.each([false, true])("keeps a 155-word C1 response at 14.0/15 (isolated minor slip: %s)", withSlip => {
    const f = fixture(withSlip ? clean.replace("a short bilingual account", "an short bilingual account") : clean);
    expect(countWords(f.task.text)).toBe(155);
    const grade = decode(f, reply(highestBands, withSlip ? [
      { quote: "an short bilingual", category: "grammar", severity: "minor", reason: "Dùng a trước âm phụ âm.", fix: "a short bilingual" },
    ] : []));
    expect(grade.criteria.map(item => item.score)).toEqual([4.2, 3.2, 3.3, 3.3]);
    expect(scoreMock(f.paper, f.answers, [grade]).total).toBeCloseTo(14);
  });

  it("keeps clean B2 vocabulary in its own band despite a single minor spelling slip", () => {
    const f = fixture(clean.replace("short bilingual account", "short bilingual acount"));
    const grade = decode(f, reply({ ...highestBands, vocabulary: "b2_solid" }, [
      { quote: "short bilingual acount", category: "spelling", severity: "minor", reason: "Thêm chữ c trong account.", fix: "short bilingual account" },
    ]));
    expect(grade.criteria.map(item => item.score)).toEqual([4.2, 3.2, 2.7, 3.3]);
    expect(scoreMock(f.paper, f.answers, [grade]).total).toBe(13.4);
  });

  it.each([[0.1, 1.7, 2.2], [0.25, 1.75, 2.25], [0.5, 1.5, 2], [1, 1, 2]] as const)(
    "rounds to step %s and never rounds above either grammar ceiling", (step, fiveErrors, threeErrors) => {
      const f = fixture(basic, step);
      const minor = languageErrors.map(item => ({ ...item, severity: "minor" }));
      for (const [count, expected] of [[5, fiveErrors], [3, threeErrors]]) {
        const scan = decodeContestProofreading({ tasks: { "long-task:story": reply(highestBands, minor.slice(0, count)) } }, [f.task])!;
        const errors = scan.get("long-task:story")!.errors;
        expect(scoreWritingBands(f.task, writingBands.parse(highestBands), errors, 146, false)[3].score).toBe(expected);
      }
    },
  );

  it("penalizes density more strongly as verified major errors accumulate", () => {
    const f = fixture(basic);
    const scores = [1, 2, 3, 5, 7].map(count => decode(f, reply(highestBands, languageErrors.slice(0, count))).criteria[3].score);
    expect(scores).toEqual([3.3, 2.9, 2.2, 1.5, 1.5]);
  });

  it("adjusts only task coverage for a response far below or above the target length", () => {
    const normal = decode(fixture(clean), reply()).criteria;
    for (const wordCount of [75, 375]) {
      const shortOrLong = decode(fixture("text ".repeat(wordCount)), reply()).criteria;
      expect(shortOrLong[0].score).toBeLessThan(normal[0].score);
      expect(shortOrLong.slice(1)).toEqual(normal.slice(1));
    }
    const minimum = fixture("text ".repeat(375));
    minimum.task.description.length = { kind: "minimum", min: 130 };
    expect(decode(minimum, reply()).criteria).toEqual(normal);
  });

  it("preserves criterion IDs and maxima while grouping language and mechanics by type", () => {
    const f = fixture(clean);
    f.task.rubric[1].id = "coherence-cohesion";
    f.task.rubric[3].id = "language-use";
    f.task.rubric.push({ id: "mechanics", label: "Chính tả và dấu câu", max: 1, anchors: "Check mechanics." });
    const grade = decode(f, reply());
    expect(grade.criteria.map(({ id, score }) => [id, score])).toEqual([
      ["task-fulfillment", 4.2], ["coherence-cohesion", 3.2], ["lexical-resource", 3.3], ["language-use", 3.3], ["mechanics", 0.9],
    ]);
  });

  it("locates normalized quotes in the original text and discards fabricated, ambiguous and duplicate spans", () => {
    const f = fixture("Context first.\n\nI’d call it “our\t garden”. There is several choices.\nA repeated line.\nA repeated line.");
    const data = reply(highestBands, [
      { ...languageErrors[0], quote: "There is several", severity: "minor" },
      { ...languageErrors[0], quote: "There is several", severity: "major" },
      { ...languageErrors[0], quote: "a fabricated phrase" },
      { ...languageErrors[0], quote: "A repeated line" },
    ]);
    data.improvements.push({ quote: "There is several", reason: "Cụm này đang dùng sai.", fix: "There are several" },
      { quote: "I'd call it \"our garden\"", reason: "Có thể dùng cách giới thiệu cụ thể hơn.", fix: "I’d call it our community garden" });
    data.strengths.push({ quote: "several choices", reason: "Câu có ví dụ." });
    const grade = decode(f, data);
    const review = projectWritingFeedback(grade.feedback, f.task, f.paper.version, grade.criteria)!;
    expect(review.annotations.map(item => item.kind)).toEqual(["error", "improve"]);
    const quote = review.annotations[1].evidence!;
    expect(quote.paragraphId).toBe(2);
    expect(f.task.text.slice(quote.span!.start, quote.span!.end)).toBe("I’d call it “our\t garden”");
  });

  it("prioritizes major errors and caps visible notes without ignoring hidden verified errors", () => {
    const f = fixture(basic);
    const samples = languageErrors.map((item, index) => ({ ...item, severity: index < 2 ? "minor" : "major" }));
    const data = reply(highestBands, samples);
    data.improvements.push({ quote: "a very good way", reason: "Dùng cách nói cụ thể hơn.", fix: "an effective approach" });
    data.strengths.push({ quote: "give local children", reason: "Có ví dụ." });
    const paragraph = decode(f, data);
    expect(paragraph.feedback?.data.annotations.map(item => item.kind)).toEqual([
      "error", "error", "error", "error", "error", "error", "error", "improve",
    ]);
    expect(paragraph.feedback?.data.annotations[0].evidence?.excerpt).toBe("and learning how");
    f.task.description.genre = "letter";
    const letter = decode(f, data);
    expect(letter.feedback?.data.annotations).toHaveLength(6);
    expect(letter.criteria).toEqual(paragraph.criteria);
  });

  it("projects previously saved detailed feedback and leaves its scores intact", () => {
    const f = fixture(basic);
    const grade = decode(f, reply(highestBands, languageErrors));
    const previous = {
      ...grade.feedback, promptVersion: "contest-writing-v2",
      data: { ...grade.feedback!.data, requirements: { response: { status: "partial", comment: "Cần phát triển thêm ý." } },
        annotations: [{ criterionId: "task-fulfillment", kind: "improvement", requirementId: "response", reason: "Thêm ví dụ về nhà trường." }] },
    };
    const review = projectWritingFeedback(previous, f.task, f.paper.version, grade.criteria);
    expect(review?.annotations).toMatchObject([{ kind: "improve", requirementId: "response", evidence: null }]);
    expect(review?.requirements[0].status).toBe("partial");
    expect(projectWritingFeedback(previous, f.task, "different-paper", grade.criteria)).toBeNull();
  });

  it("truncates Vietnamese at word and punctuation boundaries, including a long unbroken token", () => {
    const original = "Các bạn nên tham gia lễ hội, rồi ghi lại điều đã học.";
    expect(truncateAtWordBoundary(original, original.indexOf("hội") + 2)).toBe("Các bạn nên tham gia lễ");
    expect(truncateAtWordBoundary(original, original.indexOf(",") + 1)).toBe("Các bạn nên tham gia lễ hội,");
    expect(truncateAtWordBoundary("chữ".repeat(400), 260)).toBe("");
    const data = reply(highestBands, [{ ...languageErrors[0], reason: original.repeat(20) }]);
    data.comments.summary = original.repeat(15);
    data.comments.task = original.repeat(15);
    data.revisionPlan = [" ", "Một", "Hai", "Ba", "Bốn"];
    const f = fixture(basic);
    const grade = decode(f, data);
    expect(grade.feedback?.data.summary).toBe(truncateAtWordBoundary(data.comments.summary, 320));
    expect(grade.feedback?.data.criteria["task-fulfillment"].comment).toBe(truncateAtWordBoundary(data.comments.task, 260));
    expect(grade.feedback?.data.annotations[0].reason).toBe(truncateAtWordBoundary(data.errors[0].reason, 260));
    expect(grade.feedback?.data.revisionPlan).toEqual(["Một", "Hai", "Ba"]);
  });
});

describe("Timed Mock Writing provider contract", () => {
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


  const envelope = (value: unknown) => Response.json({ result: { response: JSON.stringify(value) } });
  const taskKey = "long-task:story";
  const proofreading = (errors: typeof languageErrors = [], improvements: ReturnType<typeof reply>["improvements"] = []) =>
    ({ tasks: { [taskKey]: { errors, improvements } } });
  const assessment = (bands = highestBands) => ({ tasks: { [taskKey]: {
    bands, strengths: [], comments, revisionPlan: ["Kiểm tra động từ trong từng câu."],
  } } });
  const withPracticeBands = { task: "strong", coherence: "mechanical_basic", vocabulary: "b1_simple", grammar: "few_errors" };

  it("sends two independent schemas and passes only verified errors into the assessment", async () => {
    const f = fixture(basic);
    const [payload] = contestWritingPayload([f.task]);
    expect(payload).toMatchObject({ id: taskKey, response: basic, openingMatches: true, wordCount: 146, genre: "paragraph" });
    expect(payload.prompt).toContain("Tell the story");
    expect(payload.prompt).not.toContain("Explain who");
    const falseError = { ...languageErrors[0], quote: "fabricated example" };
    const request = vi.fn().mockResolvedValueOnce(envelope(proofreading([...languageErrors, falseError])))
      .mockResolvedValueOnce(envelope(assessment(withPracticeBands)));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn();
    const [grade] = await gradeContestWriting([f.task], f.paper, authorize);
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
    const [proofreadRequest, assessRequest] = request.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
    const proofreadFields = proofreadRequest.response_format.json_schema.properties.tasks.properties[taskKey].properties;
    const assessFields = assessRequest.response_format.json_schema.properties.tasks.properties[taskKey].properties;
    expect(Object.keys(proofreadFields)).toEqual(["errors", "improvements"]);
    expect(proofreadFields.errors.maxItems).toBe(10);
    expect(proofreadFields.improvements.maxItems).toBe(3);
    expect(Object.keys(assessFields)).toEqual(["strengths", "bands", "comments", "revisionPlan"]);
    expect(JSON.stringify(assessFields)).not.toMatch(/"score"|"paragraphId"|"start"|"end"/);
    const [input] = JSON.parse(assessRequest.messages[1].content);
    expect(input).toMatchObject({ wordCount: 146, errorCount: 7 });
    expect(input.verifiedErrors).toEqual(languageErrors.map(({ quote, fix, category, severity }) => ({ quote, fix, category, severity })));
    expect(assessRequest.messages[0].content).toContain('do not choose');
    expect(grade.feedback?.data.annotations).toHaveLength(7);
  });

  it.each([false, true])("recovers seven highlights and 9.3/15 after an empty or wholly unverified scan (fabricated: %s)", async fabricated => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const f = fixture(basic);
    const first = fabricated ? [{ ...languageErrors[0], quote: "missing from the submission" }] : [];
    const recovered = proofreading(languageErrors);
    const request = vi.fn()
      .mockResolvedValueOnce(envelope(proofreading(first, [{ quote: "make nice videos", reason: "Diễn đạt cụ thể hơn.", fix: "produce short documentaries" }])))
      .mockResolvedValueOnce(Response.json({ result: { response: "```json\n" + JSON.stringify(recovered) + "\n```" } }))
      .mockResolvedValueOnce(envelope(assessment(withPracticeBands)));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn();
    const grades = await gradeContestWriting([f.task], f.paper, authorize);
    expect(request).toHaveBeenCalledTimes(3);
    expect(authorize).toHaveBeenCalledTimes(2);
    const retry = JSON.parse(String(request.mock.calls[1][1].body));
    expect(retry).not.toHaveProperty("response_format");
    expect(retry.messages[0].content).toContain("Recheck clause by clause");
    const result = scoreMock(f.paper, f.answers, grades);
    const feedback = projectMockReview(f.paper, f.answers, result, true).items["long-task"].feedback!;
    expect(feedback.annotations.filter(note => note.kind === "error" && note.evidence?.span)).toHaveLength(7);
    expect(feedback.annotations.filter(note => note.kind === "improve")).toHaveLength(1);
    expect(result.total).toBe(9.3);
    expect(result.total).toBe(grades[0].criteria.reduce((sum, item) => sum + Math.round(item.score * 100), 0) / 100);
    expect(info).toHaveBeenCalledExactlyOnceWith("[contest-writing]", expect.objectContaining({
      event: "two-pass-result", pass1ErrorsRaw: 7, pass1ErrorsVerified: 7, pass1Retried: true,
      pass1Model: expect.any(String), pass2Model: expect.any(String), finalTotal: 9.3, maxTotal: 15,
      bands: [{ ...withPracticeBands, grammar: "noticeable_errors" }],
    }));
    expect(JSON.stringify(info.mock.calls)).not.toContain(languageErrors[0].quote);
    expect(JSON.stringify(info.mock.calls)).not.toContain(languageErrors[0].fix);
  });

  it.each([false, true])("preserves 14.0/15 across both passes for clean C1 Writing (minor slip: %s)", async minor => {
    const f = fixture(minor ? clean.replace("a short bilingual account", "an short bilingual account") : clean);
    const verified = minor ? [
      { ...languageErrors[0], quote: "an short bilingual", severity: "minor", fix: "a short bilingual" },
    ] : [];
    const request = vi.fn().mockResolvedValueOnce(envelope(proofreading(verified)));
    if (!minor) request.mockResolvedValueOnce(envelope(proofreading()));
    request.mockResolvedValueOnce(envelope(assessment()));
    vi.stubGlobal("fetch", request);
    const grades = await gradeContestWriting([f.task], f.paper);
    expect(request).toHaveBeenCalledTimes(minor ? 2 : 3);
    expect(scoreMock(f.paper, f.answers, grades).total).toBe(14);
    expect(grades[0].feedback?.data.annotations).toHaveLength(minor ? 1 : 0);
  });

  it("retries only the long essay in a mixed submission with an empty first scan", async () => {
    const f = fixture(basic);
    const short = { ...f.task, id: "letter", optionId: null, text: "Dear Principal, could we hold a school workshop?" };
    const empty = { errors: [], improvements: [] };
    const assess = assessment();
    const request = vi.fn().mockResolvedValueOnce(envelope({ tasks: { letter: empty, [taskKey]: empty } }))
      .mockResolvedValueOnce(envelope(proofreading(languageErrors)))
      .mockResolvedValueOnce(envelope({ tasks: { ...assess.tasks, letter: assess.tasks[taskKey] } }));
    vi.stubGlobal("fetch", request);
    const grades = await gradeContestWriting([short, f.task], f.paper);
    expect(grades).toHaveLength(2);
    const retry = JSON.parse(String(request.mock.calls[1][1].body));
    expect(JSON.parse(retry.messages[1].content).map((task: { id: string }) => task.id)).toEqual([taskKey]);
    expect(grades.map(grade => grade.feedback?.data.annotations.length)).toEqual([0, 7]);
  });

  it("does not accept numerical marks or attempt a numerical fallback", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = fixture(basic);
    const wrong = { tasks: { [taskKey]: { bands: { ...highestBands, task: 4.5 } } } };
    const request = vi.fn().mockResolvedValueOnce(envelope(proofreading(languageErrors))).mockResolvedValueOnce(envelope(wrong));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn();
    await expect(gradeContestWriting([f.task], f.paper, authorize)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
  });

  it("does not bypass authorization or move to assessment on an invalid text retry", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = fixture(basic);
    const request = vi.fn().mockResolvedValueOnce(envelope(proofreading())).mockResolvedValueOnce(envelope({}));
    vi.stubGlobal("fetch", request);
    const authorize = vi.fn();
    await expect(gradeContestWriting([f.task], f.paper, authorize)).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    expect(request).toHaveBeenCalledTimes(2);
    expect(authorize).toHaveBeenCalledTimes(1);
  });

  it("retains the explicit legacy flag for operational rollback", async () => {
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "0");
    const f = fixture(clean);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(envelope({
      criteria: { "long-task": { "task-fulfillment": 4, organization: 3, "lexical-resource": 3, "grammar-accuracy": 3 } },
    })));
    const [grade] = await gradeContestWriting([f.task], f.paper);
    expect(grade.criteria.map(item => item.score)).toEqual([4, 3, 3, 3]);
  });
});
