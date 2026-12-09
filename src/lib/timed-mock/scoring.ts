import type { MockAnswer, MockAnswers, MockCategory, MockPaper, MockQuestion, RubricCriterion } from "./paper";
import { mockScoredPoints, sections } from "./paper";
import { describeMockWritingTask } from "./writing-task";
import type { StoredWritingFeedback } from "./writing-feedback";

const normalize = (input: string) => input.normalize("NFKC").replace(/[‘’]/g, "'").trim().replace(/\s+/g, " ").toLowerCase();
const normalizeEditorial = (input: string) => input.normalize("NFC").replace(/[‘’]/g, "'")
  .replace(/[‐‑‒–—−]/g, "-").trim().replace(/[.!?]+$/, "").trim().replace(/\s+/g, " ").toLowerCase();
const matches = (text: string, variants: string[]) => variants.some(variant => normalize(text) === normalize(variant));

export function validAnswer(question: MockQuestion, answer: MockAnswer): boolean {
  switch (question.type) {
    case "choice": return typeof answer === "string" && (answer === "" || question.choices.some(choice => choice.id === answer));
    case "text": return typeof answer === "string" && answer.length <= 500;
    case "correction": return typeof answer === "object" && "mistake" in answer &&
      answer.mistake.length <= 500 && answer.correction.length <= 500 && /^\d{0,3}$/.test(answer.line);
    case "writing": return typeof answer === "object" && "text" in answer && answer.text.length <= 8000 &&
      (answer.choice === "" && (!question.choices.length || !answer.text.trim()) ||
        question.choices.some(choice => choice.id === answer.choice));
  }
}

function correct(question: Exclude<MockQuestion, { type: "writing" }>, answer?: MockAnswer, editorial = false) {
  switch (question.type) {
    case "choice": return !question.unscored && typeof answer === "string" && (question.acceptedKeys ?? [question.key]).includes(answer);
    case "text": {
      if (typeof answer !== "string") return false;
      const normalizeText = editorial ? normalizeEditorial : normalize;
      const text = normalizeText(answer);
      if (!text) return false;
      const words = text.split(" ");
      return (!question.minWords || words.length >= question.minWords) &&
        (!question.wordLimit || words.length <= question.wordLimit) &&
        (!question.requiredWord || text.match(/[a-z]+(?:'[a-z]+)*/g)?.includes(normalizeText(question.requiredWord))) &&
        question.variants.some(variant => text === normalizeText(variant));
    }
    case "correction": return typeof answer === "object" && "mistake" in answer && question.pairs.some(pair =>
      (!question.requireLine || Number(answer.line) === pair.line) &&
      matches(answer.mistake, [pair.mistake]) && matches(answer.correction, [pair.correction]));
  }
}

export type WritingGrade = {
  id: string;
  criteria: Array<{ id: string; label: string; score: number; max: number }>;
  feedback?: StoredWritingFeedback;
};
export type PendingReason = "waiting" | "provider" | "quota" | "unconfigured" | "selection" | "timeout" | "blocked" | "invalid";
export type MockResult = {
  paperVersion: string;
  sections: Array<{ category: MockCategory; points: number; max: number }>;
  max: number;
  total: number | null;
  writing: WritingGrade[];
  pending: PendingReason | null;
};
export type WritingTask = {
  id: string;
  optionId: string | null;
  prompt: string;
  selectedPrompt: string;
  text: string;
  rubric: RubricCriterion[];
  description: ReturnType<typeof describeMockWritingTask>;
};

export function writingTasks(paper: MockPaper, answers: MockAnswers) {
  const tasks: WritingTask[] = [];
  let missingSelection = false;
  for (const question of paper.sections.flatMap(section => section.questions)) {
    if (question.type !== "writing") continue;
    const answer = answers[question.id];
    if (typeof answer !== "object" || !("text" in answer) || !answer.text.trim()) continue;
    const option = question.choices.find(choice => choice.id === answer.choice);
    if (question.choices.length && !option) {
      missingSelection = true;
      continue;
    }
    tasks.push({
      id: question.id,
      optionId: option?.id ?? null,
      description: describeMockWritingTask(paper.version, question, option),
      // The option contains its own topic and instructions. Other choices and
      // any combined question prompt are excluded from the new grader.
      selectedPrompt: option
        ? [paper.version === "nghe-an-2026-27-text-draft-1" && question.id === "d3-long" ? question.prompt : "", option.prompt, option.instructions].filter(Boolean).join("\n")
        : question.prompt,
      prompt: question.recommendedWords
        ? `${question.prompt}\nExpected length: ${question.recommendedWords.min}–${question.recommendedWords.max} words.`
        : option ? `${question.prompt}\n${option.prompt}\n${option.instructions}` : question.prompt,
      text: answer.text,
      rubric: option?.rubric ?? question.rubric,
    });
  }
  return { tasks, missingSelection };
}

type MockPointAllocation = { points: number; matched?: MockQuestion };

export function allocateMockPoints(paper: MockPaper, answers: MockAnswers, writing: WritingGrade[]) {
  const allocations = new Map<string, MockPointAllocation>();
  const editorial = paper.edition === "ha-noi" || paper.edition === "hung-yen" || paper.edition === "da-nang";
  for (const section of paper.sections) {
    const correctionKeys = section.correctionsInAnyOrder
      ? section.questions.filter(item => item.type === "correction")
      : null;
    const remainingCorrections = new Set(correctionKeys);
    for (const question of section.questions) {
      const answer = answers[question.id];
      if (question.type === "writing") {
        const grade = writing.find(item => item.id === question.id);
        allocations.set(question.id, { points: grade?.criteria.reduce((sum, item) => sum + item.score, 0) ?? 0 });
      } else if (question.type === "correction" && correctionKeys) {
        const matched = correctionKeys.find(item => remainingCorrections.has(item) && correct(item, answer));
        if (matched) remainingCorrections.delete(matched);
        const lineKey = typeof answer === "object" && "line" in answer
          ? correctionKeys.find(item => item.pairs.some(pair => pair.line === Number(answer.line)))
          : undefined;
        allocations.set(question.id, { points: matched?.points ?? 0, matched: matched ?? lineKey });
      } else {
        allocations.set(question.id, { points: correct(question, answer, editorial) ? question.points : 0 });
      }
    }
  }
  return allocations;
}

export function scoreMock(paper: MockPaper, answers: MockAnswers, writing: WritingGrade[] = []): MockResult {
  const allocations = allocateMockPoints(paper, answers, writing);
  const breakdown = sections.map(category => ({ category, points: 0, max: 0 }));
  for (const section of paper.sections) {
    const row = breakdown.find(item => item.category === section.category)!;
    for (const question of section.questions) {
      row.max += mockScoredPoints(question);
      row.points += allocations.get(question.id)?.points ?? 0;
    }
  }
  const { tasks, missingSelection } = writingTasks(paper, answers);
  const pending = missingSelection ? "selection" : tasks.some(task => !writing.some(grade => grade.id === task.id)) ? "waiting" : null;
  return {
    paperVersion: paper.version,
    sections: breakdown.filter(item => item.max > 0),
    max: breakdown.reduce((sum, item) => sum + item.max, 0),
    total: pending ? null : breakdown.reduce((sum, item) => sum + item.points, 0),
    pending, writing,
  };
}
