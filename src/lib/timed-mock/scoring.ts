import type { MockAnswer, MockAnswers, MockCategory, MockPaper, MockQuestion, RubricCriterion } from "./paper";
import { sections } from "./paper";

const normalize = (input: string) => input.normalize("NFKC").replace(/[‘’]/g, "'").trim().replace(/\s+/g, " ").toLowerCase();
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

function correct(question: Exclude<MockQuestion, { type: "writing" }>, answer?: MockAnswer) {
  switch (question.type) {
    case "choice": return answer === question.key;
    case "text": return typeof answer === "string" &&
      (!question.wordLimit || normalize(answer).split(" ").length <= question.wordLimit) &&
      matches(answer, question.variants);
    case "correction": return typeof answer === "object" && "mistake" in answer && question.pairs.some(pair =>
      (!question.requireLine || Number(answer.line) === pair.line) &&
      matches(answer.mistake, [pair.mistake]) && matches(answer.correction, [pair.correction]));
  }
}

export type WritingGrade = { id: string; criteria: Array<{ id: string; label: string; score: number; max: number }> };
export type PendingReason = "waiting" | "provider" | "quota" | "unconfigured" | "selection";
export type MockResult = {
  paperVersion: string;
  sections: Array<{ category: MockCategory; points: number; max: number }>;
  max: number;
  total: number | null;
  writing: WritingGrade[];
  pending: PendingReason | null;
};
export type WritingTask = { id: string; prompt: string; text: string; rubric: RubricCriterion[] };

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
      prompt: option ? `${question.prompt}\n${option.prompt}\n${option.instructions}` : question.prompt,
      text: answer.text,
      rubric: option?.rubric ?? question.rubric,
    });
  }
  return { tasks, missingSelection };
}

export function scoreMock(paper: MockPaper, answers: MockAnswers, writing: WritingGrade[] = []): MockResult {
  const breakdown = sections.map(category => ({ category, points: 0, max: 0 }));
  for (const section of paper.sections) {
    const row = breakdown.find(item => item.category === section.category)!;
    const remainingCorrections = section.correctionsInAnyOrder
      ? new Set(section.questions.filter(item => item.type === "correction"))
      : null;
    for (const question of section.questions) {
      row.max += question.points;
      if (question.type === "writing") {
        row.points += writing.find(item => item.id === question.id)?.criteria.reduce((sum, item) => sum + item.score, 0) ?? 0;
      } else if (question.type === "correction" && remainingCorrections) {
        const matched = [...remainingCorrections].find(item => correct(item, answers[question.id]));
        if (matched) {
          row.points += matched.points;
          remainingCorrections.delete(matched);
        }
      } else if (correct(question, answers[question.id])) {
        row.points += question.points;
      }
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
