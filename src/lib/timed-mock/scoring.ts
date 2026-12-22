import type { WritingSource } from "@/lib/writing-prompts";
import type { MockAnswer, MockAnswers, MockCategory, MockPaper, MockQuestion, RubricCriterion } from "./paper";
import { mockScoredPoints, sections } from "./paper";
import { admissionExam } from "./admission-editions";
import { describeMockWritingTask, mockWritingSource } from "./writing-task";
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

type ObjectiveQuestion = Exclude<MockQuestion, { type: "writing" }>;

function objectivePoints(question: ObjectiveQuestion, answer: MockAnswer | undefined, editorial: boolean, splitCorrection: boolean) {
  if (question.type === "choice") {
    return !question.unscored && typeof answer === "string" &&
      (question.acceptedKeys ?? [question.key]).includes(answer) ? question.points : 0;
  }
  if (question.type === "correction") {
    if (question.unscored || typeof answer !== "object" || !("mistake" in answer)) return 0;
    return Math.max(0, ...question.pairs.flatMap(pair => {
      if (question.requireLine && Number(answer.line) !== pair.line) return [];
      const identified = matches(answer.mistake, [pair.mistake]);
      const corrected = matches(answer.correction, [pair.correction]);
      if (splitCorrection) return (Number(identified) + Number(corrected)) * (question.points / 2);
      return identified && corrected ? question.points : 0;
    }));
  }
  if (question.unscored || typeof answer !== "string") return 0;
  const normalizeText = editorial ? normalizeEditorial : normalize;
  const text = normalizeText(answer);
  const words = text.split(" ");
  const allowed = text &&
    (!question.minWords || words.length >= question.minWords) &&
    (!question.wordLimit || words.length <= question.wordLimit) &&
    (!question.requiredWord || text.match(/[a-z]+(?:'[a-z]+)*/g)?.includes(normalizeText(question.requiredWord)));
  if (!allowed) return 0;
  if (question.variants.some(variant => text === normalizeText(variant))) return question.points;
  if (!question.partial) return 0;
  const { first, second } = question.partial;
  return first.some(variant => text === normalizeText(variant) || text.startsWith(normalizeText(variant) + " ")) ||
    second.some(variant => text === normalizeText(variant) || text.endsWith(" " + normalizeText(variant))) ? question.points / 2 : 0;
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
  source?: WritingSource;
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
    const description = describeMockWritingTask(paper.version, question, option);
    tasks.push({
      id: question.id,
      optionId: option?.id ?? null,
      description,
      source: mockWritingSource(description),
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
  const editorial = Boolean(paper.registration ?? admissionExam(paper.edition)) || paper.edition === "ha-noi" ||
    paper.edition === "hung-yen" || paper.edition === "da-nang";
  const splitCorrection = paper.edition === "hcm-2017-2018";
  for (const section of paper.sections) {
    const correctionSlots = section.correctionsInAnyOrder
      ? section.questions.filter(item => item.type === "correction")
      : null;
    const correctionKeys = correctionSlots?.filter(item => !item.unscored);
    const remainingCorrections = new Set(correctionKeys);
    const awardedCorrections = new Map<string, MockPointAllocation>();
    if (correctionSlots && correctionKeys) {
      const attempts = correctionSlots.map(question => {
        const answer = answers[question.id];
        const matched = typeof answer === "object" && "line" in answer
          ? correctionKeys.find(item => item.pairs.some(pair => pair.line === Number(answer.line)))
          : undefined;
        return { id: question.id, matched, points: matched ? objectivePoints(matched, answer, editorial, splitCorrection) : 0 };
      });
      // A complete answer for a source line takes priority over an earlier partial answer.
      for (const { id, matched, points } of attempts.sort((a, b) => b.points - a.points)) {
        awardedCorrections.set(id, { points: matched && remainingCorrections.has(matched) ? points : 0, matched });
        if (matched && points) remainingCorrections.delete(matched);
      }
    }
    for (const question of section.questions) {
      const answer = answers[question.id];
      if (question.type === "writing") {
        const grade = writing.find(item => item.id === question.id);
        const points = grade?.feedback?.promptVersion === "contest-writing-bands-v2"
          ? grade.criteria.reduce((sum, item) => sum + Math.round(item.score * 100), 0) / 100
          : grade?.criteria.reduce((sum, item) => sum + item.score, 0) ?? 0;
        allocations.set(question.id, { points });
      } else if (question.type === "correction" && correctionKeys) {
        allocations.set(question.id, awardedCorrections.get(question.id) ?? { points: 0 });
      } else {
        allocations.set(question.id, { points: objectivePoints(question, answer, editorial, splitCorrection) });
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
