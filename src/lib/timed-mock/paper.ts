import { z } from "zod";
import { mockEditions } from "./feature";
import { archiveRegistrationSchema, type ArchiveRegistration } from "./archive-registration";
import { admissionExam } from "./admission-editions";
import { describeMockWritingTask, mockWritingSource, writingTaskMetadata } from "./writing-task";
import { formatMockPoints } from "./points";

export { formatMockPoints } from "./points";

const tenthsFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function formatMockWritingPoints(points: number, scale: number) {
  return scale === 10 ? tenthsFormat.format(points / scale) : formatMockPoints(points, scale);
}

type PaperSettings = { edition?: keyof typeof mockEditions; registration?: ArchiveRegistration };

export function mockPaperSettings(paper: PaperSettings) {
  const { durationMinutes, scoreScale } = paper.registration ?? mockEditions[paper.edition ?? "nghe-an"];
  return { durationMinutes, scoreScale };
}

export function mockOriginalPoints(paper: PaperSettings) {
  if (paper.registration) {
    const { originalPoints, scoreScale } = paper.registration;
    return originalPoints === undefined ? undefined : originalPoints / scoreScale;
  }
  return admissionExam(paper.edition)?.originalMax ??
    (paper.edition === "hung-yen" ? 20 : paper.edition === "da-nang" ? 100 : undefined);
}

export const sections = ["LISTENING", "LEXICO_GRAMMAR", "READING", "WRITING"] as const;
export type MockCategory = typeof sections[number];
export const categoryLabels: Record<MockCategory, string> = {
  LISTENING: "Nghe", LEXICO_GRAMMAR: "Từ vựng và ngữ pháp", READING: "Đọc", WRITING: "Viết",
};
const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const source = z.object({
  url: z.url({ protocol: /^https$/ }), rightsBasis: z.string().trim().min(1).max(500),
});
const base = {
  id: identifier, prompt: z.string().min(1).max(6000), points: z.number().int().positive().max(100_000),
  explanation: z.string().min(1).max(6000).optional(),
  originalNumber: z.number().int().positive().optional(),
};
const choiceOption = z.object({ id: identifier, text: z.string().min(1).max(1000) });
const rubric = z.array(z.object({
  id: identifier, label: z.string().min(1).max(120), max: z.number().int().positive().max(100_000),
  anchors: z.string().min(1).max(5000),
})).min(1).max(10);
const answerVariant = z.string().trim().min(1).max(500);
const alternatives = z.array(answerVariant).min(1).max(30);
const question = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("choice"), choices: z.array(choiceOption).min(2).max(20), key: identifier.optional(), material: z.string().min(1).max(6000).optional(), unscored: z.literal(true).optional(), acceptedKeys: z.array(identifier).min(1).max(20).optional() }),
  z.object({ ...base, type: z.literal("text"), variants: z.array(answerVariant).max(30).default([]), wordLimit: z.number().int().positive().optional(),
    minWords: z.number().int().positive().optional(), requiredWord: z.string().regex(/^[A-Za-z]+$/).optional(),
    gap: z.object({ prefix: z.string().max(1000), suffix: z.string().max(1000) }).optional(),
    partial: z.object({ first: alternatives, second: alternatives }).optional(),
    unscored: z.literal(true).optional(),
  }),
  z.object({ ...base, type: z.literal("correction"), pairs: z.array(z.object({ line: z.number().int().positive().optional(), mistake: z.string(), correction: z.string() })).max(20),
    requireLine: z.boolean(), unscored: z.literal(true).optional(), sourceLine: z.number().int().positive().optional(),
  }),
  z.object({ ...base, type: z.literal("writing"), rubric, modelAnswer: z.string().min(1).max(8000).optional(),
    writingTask: writingTaskMetadata.optional(),
    recommendedWords: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }).optional(), choices: z.array(z.object({ id: identifier, prompt: z.string().min(1).max(6000), instructions: z.string().min(1).max(2000), rubric: rubric.optional(), writingTask: writingTaskMetadata.optional() })).max(4) }),
]);

export const mockPaperSchema = z.object({
  version: identifier,
  registration: archiveRegistrationSchema.optional(),
  archiveIdentity: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  edition: z.custom<Exclude<keyof typeof mockEditions, "nghe-an">>(
    value => typeof value === "string" && value !== "nghe-an" && Object.hasOwn(mockEditions, value),
  ).optional(),
  omittedListeningParts: z.array(z.union([z.literal(1), z.literal(2), z.literal(3)])).max(3).optional(),
  source,
  excludedListening: z.boolean(),
  sections: z.array(z.object({
    id: identifier, category: z.enum(sections), title: z.string().min(1).max(180),
    instructions: z.string().max(3000),
    gymFormat: z.enum(["mcq", "wordForm", "errorId", "guidedCloze", "openCloze"]).optional(),
    passage: z.string().max(18000).optional(),
    wordBank: z.array(z.object({ label: z.string().min(1).max(24), words: z.array(z.string().min(1).max(80)).min(1).max(20) })).min(1).max(10).optional(),
    supplementalPassage: z.string().max(18000).optional(),
    numberedLines: z.array(z.string().min(1).max(1000)).min(2).max(41).optional(),
    sharedOptions: z.array(choiceOption).min(2).max(20).optional(),
    subjectGroups: z.array(z.object({
      first: z.number().int().positive(), last: z.number().int().positive(),
      title: z.string().min(1).max(180), instructions: z.string().min(1).max(3000),
      passage: z.string().min(1).max(18000).optional(),
    })).min(1).max(10).optional(),
    transcript: z.string().trim().min(1).max(18000).optional(),
    audio: source.extend({ playbackUrl: z.union([z.url({ protocol: /^https$/ }), z.string().regex(/^\/media\/listening\/[a-z0-9-]+\/[a-z0-9-]+\.mp3$/)]) }).optional(),
    correctionsInAnyOrder: z.literal(true).optional(),
    questions: z.array(question).min(1).max(40),
  })).min(1).max(20),
}).superRefine((paper, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const questions = paper.sections.flatMap(section => section.questions);
  const admission = admissionExam(paper.edition);
  const registration = paper.registration;
  const duplicate = (ids: string[]) => new Set(ids).size !== ids.length;
  if (duplicate(paper.sections.map(section => section.id)) || duplicate(questions.map(item => item.id))) fail("Duplicate section or question ID");
  const totals = { LISTENING: 0, LEXICO_GRAMMAR: 0, READING: 0, WRITING: 0 };
  for (const section of paper.sections) {
    if (Boolean(section.audio) !== (section.category === "LISTENING")) fail("Each Listening part requires its own recording and rights reference");
    if (section.transcript && !section.audio) fail("A transcript requires a recording");
    if (registration && section.audio && !section.transcript) fail("Phần Nghe cần bản chép lời đã đối chiếu.");
    if (section.correctionsInAnyOrder) {
      const corrections = section.questions.filter(item => item.type === "correction");
      if (corrections.length !== section.questions.length || corrections.some(item => !item.requireLine || item.points !== corrections[0].points)) {
        fail("Unordered corrections must all use numbered lines and the same points");
      }
      const lines = corrections.flatMap(item => [...new Set(item.pairs.map(pair => String(pair.line)))]);
      if (duplicate(lines)) fail("A line may only earn points in one unordered correction key");
      if (corrections.some(item => item.unscored && lines.includes(String(item.sourceLine)))) fail("An unscored correction line cannot have a scored key");
    }
    if (section.numberedLines && (section.numberedLines.length !== section.questions.length + 1 ||
        section.questions.some(item => item.type !== "text"))) fail("Invalid numbered lines");
    if (section.sharedOptions && (duplicate(section.sharedOptions.map(option => option.id)) ||
        section.questions.some(item => item.type !== "choice" ||
          item.choices.map(choice => choice.id).join(",") !== section.sharedOptions!.map(option => option.id).join(",")))) fail("Invalid shared options");
    if (section.subjectGroups) {
      let next = 1;
      for (const group of section.subjectGroups) {
        if (group.first !== next || group.last < group.first) fail("Invalid question group range");
        next = group.last + 1;
      }
      if (next !== section.questions.length + 1) fail("Question groups must cover the section");
    }
    for (const item of section.questions) {
      if (!registration && (item.points > 100 ||
          (item.points > 30 && !(paper.edition === "da-nang" && item.type === "writing")))) {
        fail("Question exceeds supported points");
      }
      totals[section.category] += mockScoredPoints(item);
      if (item.type === "choice") {
        const ids = item.choices.map(choice => choice.id);
        if (duplicate(ids)) fail("Duplicate choice ID");
        if (item.unscored) {
          const allowed = registration || admission?.excludedQuestions?.includes(item.id) || paper.edition === "hai-phong" ||
            (paper.edition === "hung-yen" && ["a2-02", "d1-02"].includes(item.id));
          if (!allowed || item.key || item.acceptedKeys || !item.explanation) fail("Invalid unscored choice");
        } else if (!item.key) {
          fail("Missing selection key");
        } else {
          const keys = item.acceptedKeys ?? [item.key];
          if (duplicate(keys) || !keys.includes(item.key) || keys.some(key => !ids.includes(key))) fail("Invalid selection key");
        }
      }
      if (item.type === "text") {
        if (item.minWords && (!item.wordLimit || item.minWords > item.wordLimit)) fail("Invalid word range");
        if (item.unscored ? !(registration || admission?.excludedQuestions?.includes(item.id)) || item.variants.length > 0 || !item.explanation : item.variants.length === 0) {
          fail("Invalid text key");
        }
        if (item.gap && (!(registration || admission) || section.category !== "WRITING" || !item.gap.prefix.trim() && !item.gap.suffix.trim())) {
          fail("Invalid sentence transformation gap");
        }
        if (item.partial && (paper.edition !== "ptnk-2021-2022" || !item.gap || item.unscored || item.points % 2)) {
          fail("Invalid sentence transformation partial credit");
        }
      }
      if (item.type === "correction") {
        const invalid = item.unscored
          ? !(registration || admission?.excludedQuestions?.includes(item.id)) || !section.correctionsInAnyOrder ||
            item.pairs.length > 0 || !item.explanation || !item.sourceLine
          : !item.pairs.length || item.sourceLine !== undefined ||
            item.pairs.some(pair => !pair.mistake.trim() || !pair.correction.trim() || (item.requireLine && !pair.line));
        if (invalid) fail("Invalid error correction key");
      }
      if (item.type === "writing") {
        if (section.category !== "WRITING" || duplicate(item.choices.map(choice => choice.id))) fail("Invalid Writing task");
        for (const criteria of [item.rubric, ...item.choices.flatMap(choice => choice.rubric ? [choice.rubric] : [])]) {
          if (duplicate(criteria.map(criterion => criterion.id)) || (!registration && criteria.some(criterion => criterion.max > 30)) ||
              criteria.reduce((sum, criterion) => sum + criterion.max, 0) !== item.points) fail("Rubric must add up to task points");
        }
      }
    }
  }
  if (registration) {
    const hasListening = paper.sections.some(section => section.category === "LISTENING");
    if (paper.edition || paper.omittedListeningParts || paper.excludedListening === hasListening) {
      fail("Phân loại đề và phạm vi Nghe không nhất quán.");
    }
    if (paper.sections.some(section => {
      const numbers = section.questions.map(item => item.originalNumber);
      return !section.title.trim() || numbers.some((number, index) =>
        !number || (index > 0 && number <= numbers[index - 1]!)) ||
        section.questions.some(item => !item.prompt.trim() ||
          (item.type === "choice" && item.choices.some(option => !option.text.trim())) ||
          (item.type === "writing" && item.recommendedWords && item.recommendedWords.min > item.recommendedWords.max));
    })) fail("Thiếu tên phần, ngữ liệu câu hỏi, lựa chọn hoặc số câu gốc hợp lệ.");
    const sourcePoints = questions.reduce((sum, item) => sum + item.points, 0);
    const omittedQuestions = registration.omitted.reduce((sum, part) => sum + part.questions, 0);
    const omittedPoints = registration.omitted.reduce((sum, part) => sum + part.points, 0);
    const practice = registration.practiceScoring;
    const consistent = practice
      ? Object.values(totals).reduce((sum, points) => sum + points, 0) === practice.points &&
        questions.length === practice.questions
      : sourcePoints + omittedPoints === registration.originalPoints &&
        questions.length + omittedQuestions === registration.originalQuestions;
    if (!consistent || Object.values(totals).every(total => total === 0)) {
      fail(practice ? "Số câu và điểm luyện phải khớp với các câu trong bản luyện."
        : "Số câu và điểm gốc phải khớp với phần luyện và phần lược.");
    }
    return;
  }
  if (admission) {
    if (!paper.excludedListening || paper.omittedListeningParts ||
        paper.sections.length !== admission.sections.length ||
        admission.sections.some(([id, category, type, count, points, first = 1], index) => {
          const section = paper.sections[index];
          if (!section || section.id !== id || section.category !== category || section.questions.length !== count) return true;

          return section.questions.some((item, position) => {
            const number = first + position;
            return item.type !== type || item.points !== points || item.originalNumber !== number ||
              item.id !== id + "-" + number ||
              (category === "WRITING" && (item.type !== "text" ||
                (admission.writingRange && (!item.gap || !item.requiredWord ||
                  item.minWords !== admission.writingRange[0] || item.wordLimit !== admission.writingRange[1]))));
          });
        })) fail("Invalid admission examination structure or points");
    return;
  }
  if (paper.edition === "hai-phong") {
    const omitted = paper.omittedListeningParts;
    if (!omitted || new Set(omitted).size !== omitted.length || paper.excludedListening !== (omitted.length === 3)) {
      fail("Invalid coverage of Hai Phong Listening parts");
      return;
    }
    const included = ([1, 2, 3] as const).filter(part => !omitted.includes(part));
    const listening = paper.sections.filter(section => section.category === "LISTENING");
    const other = paper.sections.filter(section => section.category !== "LISTENING").flatMap(section => section.questions);
    if (listening.length !== included.length || paper.sections.slice(0, listening.length).some(section => section.category !== "LISTENING") ||
        listening.some((section, index) => section.questions.length !== 5 ||
          section.questions.some((item, position) => item.originalNumber !== (included[index] - 1) * 5 + position + 1)) ||
        other.length !== 65 || other.some((item, index) => item.originalNumber !== index + 16) ||
        paper.sections.some(section => section.category === "WRITING")) fail("Invalid Hai Phong paper structure");
    for (const item of questions) {
      const expectedOptions = item.originalNumber && item.originalNumber >= 6 && item.originalNumber <= 10 ? "ab" : "abcd";
      if (!item.originalNumber || item.id !== `q${String(item.originalNumber).padStart(2, "0")}` ||
          item.type !== "choice" || item.points !== 1 || !item.explanation ||
          (item.unscored && item.originalNumber !== 65) ||
          item.choices.map(option => option.id).join("") !== expectedOptions) fail("Invalid Hai Phong question");
    }
    return;
  }
  if (paper.edition === "hung-yen") {
    const omitted = paper.omittedListeningParts;
    if (!omitted || new Set(omitted).size !== omitted.length || paper.excludedListening !== (omitted.length === 3)) {
      fail("Invalid coverage of Hung Yen Listening parts");
      return;
    }
    const targets = [
      ...([1, 2, 3] as const).filter(part => !omitted.includes(part)).map(part =>
        ({ id: "a" + part, category: "LISTENING", count: part === 1 ? 10 : 5 })),
      { id: "b1", category: "LEXICO_GRAMMAR", count: 10 }, { id: "b2", category: "LEXICO_GRAMMAR", count: 3 },
      { id: "b3", category: "LEXICO_GRAMMAR", count: 2 }, { id: "b4", category: "LEXICO_GRAMMAR", count: 10 },
      { id: "c1", category: "READING", count: 10 }, { id: "c2", category: "READING", count: 10 },
      { id: "c3", category: "READING", count: 5 }, { id: "c4", category: "READING", count: 5 },
      { id: "d1", category: "WRITING", count: 5 }, { id: "d2", category: "WRITING", count: 5 },
      { id: "d3", category: "WRITING", count: 5 }, { id: "d4", category: "WRITING", count: 1 },
    ];
    if (paper.sections.length !== targets.length || targets.some(({ id, category, count }, index) => {
      const section = paper.sections[index];
      return !section || section.id !== id || section.category !== category || section.questions.length !== count ||
        section.questions.some((item, position) => {
          const number = position + 1;
          const itemId = id + "-" + String(number).padStart(2, "0");
          if (item.id !== itemId || item.originalNumber !== number) return true;
          if (id === "d4") return item.type !== "writing" || item.points !== 20 || Boolean(item.choices.length);
          if (item.type === "writing" || item.points !== 2) return true;
          return ["a2-02", "d1-02"].includes(itemId) && (item.type !== "choice" || item.unscored !== true);
        });
    })) fail("Invalid Hung Yen paper structure or points");
    return;
  }
  if (paper.edition === "da-nang") {
    const writing = questions.filter(item => item.type === "writing");
    const listening = paper.sections.filter(section => section.category === "LISTENING");
    if (paper.excludedListening || paper.omittedListeningParts || questions.length !== 111 ||
        listening.length !== 1 || listening[0].questions.length !== 20 || listening[0].subjectGroups?.length !== 3 ||
        listening[0].subjectGroups?.map(group => group.last).join(",") !== "5,15,20" ||
        totals.LISTENING !== 200 || totals.LEXICO_GRAMMAR !== 300 || totals.READING !== 300 || totals.WRITING !== 200 ||
        writing.length !== 1 || writing[0].points !== 100 || writing[0].choices.length !== 0 ||
        writing[0].rubric.map(item => item.max).join(",") !== "30,30,30,10") fail("Invalid Da Nang paper structure or points");
    return;
  }
  if (paper.archiveIdentity) fail("Thiếu phân loại cho đề lưu trữ.");
  if (paper.omittedListeningParts || questions.some(item => item.originalNumber !== undefined)) fail("Unexpected original question numbering or Listening coverage");
  const writing = questions.filter(item => item.type === "writing");
  if (paper.edition === "ha-noi") {
    const essay = writing[0];
    if (!paper.excludedListening || paper.sections.length !== 14 || questions.length !== 91 ||
        totals.LISTENING !== 0 || totals.LEXICO_GRAMMAR !== 40 || totals.READING !== 70 || totals.WRITING !== 60 ||
        writing.length !== 1 || essay.points !== 30 || essay.choices.length !== 0 ||
        essay.recommendedWords?.min !== 200 || essay.recommendedWords.max !== 250 ||
        essay.rubric.map(criterion => criterion.max).join(",") !== "10,7,6,7") fail("Invalid Hanoi paper structure or points");
    return;
  }
  if (writing.length !== 2 || !writing.some(item => item.points === 20 && item.choices.length === 0) || !writing.some(item => item.points === 30 && item.choices.length > 1)) fail("Writing needs the letter and one selected essay option");
  if (paper.sections.filter(section => section.audio).length !== (paper.excludedListening ? 0 : 3)) fail("Expected all three Listening parts or a paper explicitly excluding Listening");
  if (totals.LISTENING !== (paper.excludedListening ? 0 : 50) || totals.LEXICO_GRAMMAR !== 20 || totals.READING !== 70 || totals.WRITING !== 60) fail("Section points do not match this examination");
});

export type MockPaper = z.infer<typeof mockPaperSchema>;
export type MockQuestion = z.infer<typeof question>;
export function mockScoredPoints(question: MockQuestion) {
  return question.type !== "writing" && question.unscored ? 0 : question.points;
}

export function mockPracticeCoverage(paper: MockPaper, listeningEnabled: boolean) {
  if (paper.registration) {
    const registration = paper.registration;
    const visible = paper.sections.filter(section => listeningEnabled || section.category !== "LISTENING");
    const questions = visible.flatMap(section => section.questions);
    const dropped = registration.omitted.filter(part => part.category === "LISTENING");
    const hidden = !listeningEnabled && paper.sections.some(section => section.category === "LISTENING");
    return {
      original: registration.originalQuestions, available: questions.length,
      scored: questions.filter(item => mockScoredPoints(item) > 0).length,
      practiceScoring: registration.practiceScoring && {
        points: registration.practiceScoring.points / registration.scoreScale,
        questions: registration.practiceScoring.questions,
        basis: registration.practiceScoring.basis,
        scopeNote: registration.practiceScoring.scopeNote,
      },
      omittedListeningParts: [], hasNoListening: !registration.practiceScoring && paper.excludedListening && dropped.length === 0,
      listeningLabel: hidden ? "Phần Nghe đang tạm ẩn" : dropped.length
        ? (paper.excludedListening ? "Bản luyện lược phần Nghe" : "Bản luyện lược một số phần Nghe")
        : paper.excludedListening && registration.practiceScoring ? "Bản luyện không có phần Nghe" : "Đủ phần Nghe",
      omissions: registration.omitted.map(({ title, reason, points }) => ({
        title, reason, points: points / registration.scoreScale,
      })),
    };
  }
  const admission = admissionExam(paper.edition);
  if (admission) {
    const questions = paper.sections.flatMap(section => section.questions);
    return {
      original: admission.sections.reduce((count, section) => count + section[3], 0),
      available: questions.length, scored: questions.filter(question => mockScoredPoints(question) > 0).length,
      omittedListeningParts: [], hasNoListening: true,
    };
  }
  if (paper.edition !== "hai-phong") return undefined;
  const questions = paper.sections.flatMap(section =>
    listeningEnabled || section.category !== "LISTENING" ? section.questions : []);
  const scored = questions.reduce((sum, question) => sum + mockScoredPoints(question), 0);
  return {
    original: 80, available: questions.length, scored,
    omittedListeningParts: listeningEnabled ? [...paper.omittedListeningParts!].sort() : [1, 2, 3],
  };
}

export type MockPracticeCoverage = NonNullable<ReturnType<typeof mockPracticeCoverage>>;

export function mockListeningCoverageLabel(coverage: MockPracticeCoverage) {
  if ("listeningLabel" in coverage && !coverage.hasNoListening) return coverage.listeningLabel;
  if (coverage.hasNoListening) return "Đề gốc không có phần Nghe";
  if (coverage.omittedListeningParts.length === 3) return "Không có phần Nghe (câu 1–15)";
  if (!coverage.omittedListeningParts.length) return "Đủ 3 phần Nghe";
  const missing = coverage.omittedListeningParts.map(part => `phần ${part} (câu ${(part - 1) * 5 + 1}–${part * 5})`).join(", ");
  return `Listening chưa đầy đủ · Thiếu ${missing}`;
}

export function mockQuestionCoverageLabel(coverage: MockPracticeCoverage) {
  if ("practiceScoring" in coverage && coverage.practiceScoring) {
    return `Bản luyện ${coverage.available} câu · Chấm ${coverage.scored} câu`;
  }
  return `Đề gốc ${coverage.original} câu · Làm được ${coverage.available} câu · Chấm ${coverage.scored} câu`;
}

export type RubricCriterion = z.infer<typeof rubric>[number];
export type MockAnswer = string | { mistake: string; correction: string; line: string } | { text: string; choice: string };
export type MockAnswers = Record<string, MockAnswer>;

export function learnerPaper(paper: MockPaper, listeningEnabled: boolean) {
  return paper.sections.filter(section => listeningEnabled || section.category !== "LISTENING").map(section => ({
    id: section.id, title: section.title, category: section.category, instructions: section.instructions,
    passage: section.passage, audio: section.audio?.playbackUrl,
    wordBank: section.wordBank, supplementalPassage: section.supplementalPassage, numberedLines: section.numberedLines,
    sharedOptions: section.sharedOptions, subjectGroups: section.subjectGroups,
    questions: section.questions.map(item => {
      const base = { id: item.id, prompt: item.prompt, points: mockScoredPoints(item), number: item.originalNumber };
      switch (item.type) {
        case "choice": return { ...base, type: item.type, choices: item.choices, material: item.material, unscored: item.unscored };
        case "text": return { ...base, type: item.type, wordLimit: item.wordLimit, minWords: item.minWords,
          requiredWord: item.requiredWord, cleanLine: Boolean(section.numberedLines), gap: item.gap, unscored: item.unscored };
        case "correction": return { ...base, type: item.type, points: section.correctionsInAnyOrder ? item.points : base.points, requireLine: item.requireLine };
        case "writing": {
          const task = describeMockWritingTask(paper.version, item);
          return { ...base, type: item.type, title: task.title, length: task.length, source: mockWritingSource(task), recommendedWords: item.recommendedWords, choices: item.choices.map(choice => {
            const selected = describeMockWritingTask(paper.version, item, choice);
            return { id: choice.id, prompt: choice.prompt, instructions: choice.instructions, title: selected.title, length: selected.length, source: mockWritingSource(selected) };
          }) };
        }
      }
    }),
  }));
}

export type LearnerPaper = ReturnType<typeof learnerPaper>;
