import type { LearnerPaper, MockAnswer, MockCategory } from "./paper";

export type LearnerQuestion = LearnerPaper[number]["questions"][number];
export type AnswerProgress = "empty" | "partial" | "answered";

export function answerProgress(question: LearnerQuestion, answer: MockAnswer | undefined): AnswerProgress {
  if (question.type === "choice") {
    return question.choices.some(choice => choice.id === answer) ? "answered" : "empty";
  }
  if (question.type === "text") return typeof answer === "string" && answer.trim() ? "answered" : "empty";
  if (!answer || typeof answer !== "object") return "empty";
  if (question.type === "correction" && "mistake" in answer) {
    const filled = [answer.mistake, answer.correction, ...(question.requireLine ? [answer.line] : [])]
      .map(value => Boolean(value.trim()));
    if (filled.every(Boolean)) return "answered";
    return filled.some(Boolean) ? "partial" : "empty";
  }
  if (question.type === "writing" && "text" in answer) {
    const hasText = Boolean(answer.text.trim());
    const hasChoice = question.choices.some(choice => choice.id === answer.choice);
    if (hasText && (!question.choices.length || hasChoice)) return "answered";
    return hasText || hasChoice ? "partial" : "empty";
  }
  return "empty";
}

export function indexMockQuestions<Section extends LearnerPaper[number]>(paper: Section[]) {
  const counts = new Map<MockCategory, number>();
  return paper.flatMap(section => section.questions.map(question => {
    const number = (counts.get(section.category) ?? 0) + 1;
    counts.set(section.category, number);
    return { id: question.id, section, question, number: question.number ?? number };
  }));
}
