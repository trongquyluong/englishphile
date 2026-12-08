import { z } from "zod";

export const sections = ["LISTENING", "LEXICO_GRAMMAR", "READING", "WRITING"] as const;
export type MockCategory = typeof sections[number];
export const categoryLabels: Record<MockCategory, string> = {
  LISTENING: "Nghe", LEXICO_GRAMMAR: "Từ vựng và ngữ pháp", READING: "Đọc", WRITING: "Viết",
};
const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);
const source = z.object({
  url: z.url({ protocol: /^https$/ }), rightsBasis: z.string().trim().min(1).max(500),
});
const base = { id: identifier, prompt: z.string().min(1).max(6000), points: z.number().int().positive().max(30) };
const rubric = z.array(z.object({
  id: identifier, label: z.string().min(1).max(120), max: z.number().int().positive().max(30),
  anchors: z.string().min(1).max(5000),
})).min(1).max(10);
const alternatives = z.array(z.string().trim().min(1).max(500)).min(1).max(30);
const question = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("choice"), choices: z.array(z.object({ id: identifier, text: z.string().min(1).max(1000) })).min(2).max(20), key: identifier }),
  z.object({ ...base, type: z.literal("text"), variants: alternatives, wordLimit: z.number().int().positive().optional() }),
  z.object({ ...base, type: z.literal("correction"), pairs: z.array(z.object({ line: z.number().int().positive().optional(), mistake: z.string(), correction: z.string() })).min(1).max(20), requireLine: z.boolean() }),
  z.object({ ...base, type: z.literal("writing"), rubric, choices: z.array(z.object({ id: identifier, prompt: z.string().min(1).max(6000), instructions: z.string().min(1).max(2000), rubric: rubric.optional() })).max(4) }),
]);

export const mockPaperSchema = z.object({
  version: identifier,
  source,
  excludedListening: z.boolean(),
  sections: z.array(z.object({
    id: identifier, category: z.enum(sections), title: z.string().min(1).max(180),
    instructions: z.string().max(3000),
    passage: z.string().max(18000).optional(),
    audio: source.extend({ playbackUrl: z.url({ protocol: /^https$/ }) }).optional(),
    correctionsInAnyOrder: z.literal(true).optional(),
    questions: z.array(question).min(1).max(40),
  })).min(1).max(20),
}).superRefine((paper, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const questions = paper.sections.flatMap(section => section.questions);
  const duplicate = (ids: string[]) => new Set(ids).size !== ids.length;
  if (duplicate(paper.sections.map(section => section.id)) || duplicate(questions.map(item => item.id))) fail("Duplicate section or question ID");
  const totals = { LISTENING: 0, LEXICO_GRAMMAR: 0, READING: 0, WRITING: 0 };
  for (const section of paper.sections) {
    if (Boolean(section.audio) !== (section.category === "LISTENING")) fail("Each Listening part requires its own recording and rights reference");
    if (section.correctionsInAnyOrder) {
      const corrections = section.questions.filter(item => item.type === "correction");
      if (corrections.length !== section.questions.length || corrections.some(item => !item.requireLine || item.points !== corrections[0].points)) {
        fail("Unordered corrections must all use numbered lines and the same points");
      }
      const lines = corrections.flatMap(item => [...new Set(item.pairs.map(pair => String(pair.line)))]);
      if (duplicate(lines)) fail("A line may only earn points in one unordered correction key");
    }
    for (const item of section.questions) {
      totals[section.category] += item.points;
      if (item.type === "choice" && (duplicate(item.choices.map(choice => choice.id)) || !item.choices.some(choice => choice.id === item.key))) fail("Invalid selection key");
      if (item.type === "correction" && item.pairs.some(pair => !pair.mistake.trim() || !pair.correction.trim() || (item.requireLine && !pair.line))) fail("Invalid error correction key");
      if (item.type === "writing") {
        if (section.category !== "WRITING" || duplicate(item.choices.map(choice => choice.id))) fail("Invalid Writing task");
        for (const criteria of [item.rubric, ...item.choices.flatMap(choice => choice.rubric ? [choice.rubric] : [])]) {
          if (duplicate(criteria.map(criterion => criterion.id)) || criteria.reduce((sum, criterion) => sum + criterion.max, 0) !== item.points) fail("Rubric must add up to task points");
        }
      }
    }
  }
  const writing = questions.filter(item => item.type === "writing");
  if (writing.length !== 2 || !writing.some(item => item.points === 20 && item.choices.length === 0) || !writing.some(item => item.points === 30 && item.choices.length > 1)) fail("Writing needs the letter and one selected essay option");
  if (paper.sections.filter(section => section.audio).length !== (paper.excludedListening ? 0 : 3)) fail("Expected all three Listening parts or a paper explicitly excluding Listening");
  if (totals.LISTENING !== (paper.excludedListening ? 0 : 50) || totals.LEXICO_GRAMMAR !== 20 || totals.READING !== 70 || totals.WRITING !== 60) fail("Section points do not match this examination");
});

export type MockPaper = z.infer<typeof mockPaperSchema>;
export type MockQuestion = z.infer<typeof question>;
export type RubricCriterion = z.infer<typeof rubric>[number];
export type MockAnswer = string | { mistake: string; correction: string; line: string } | { text: string; choice: string };
export type MockAnswers = Record<string, MockAnswer>;

export function learnerPaper(paper: MockPaper, listeningEnabled: boolean) {
  return paper.sections.filter(section => listeningEnabled || section.category !== "LISTENING").map(section => ({
    id: section.id, title: section.title, category: section.category, instructions: section.instructions,
    passage: section.passage, audio: section.audio?.playbackUrl,
    questions: section.questions.map(item => {
      const base = { id: item.id, prompt: item.prompt, points: item.points };
      switch (item.type) {
        case "choice": return { ...base, type: item.type, choices: item.choices };
        case "text": return { ...base, type: item.type, wordLimit: item.wordLimit };
        case "correction": return { ...base, type: item.type, requireLine: item.requireLine };
        case "writing": return { ...base, type: item.type, choices: item.choices.map(({ id, prompt, instructions }) => ({ id, prompt, instructions })) };
      }
    }),
  }));
}

export type LearnerPaper = ReturnType<typeof learnerPaper>;
