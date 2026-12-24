import type { MockPaper, MockQuestion } from "@/lib/timed-mock/paper";
import { classifyTaskType } from "./classify-task-type";

export function classifyMockTask(section: MockPaper["sections"][number], question: MockQuestion, index: number) {
  if (question.type === "writing" || question.unscored) return null;
  const group = section.subjectGroups?.find(({ first, last }) => index + 1 >= first && index + 1 <= last);
  const labels = question.type === "choice" && (section.sharedOptions ?? question.choices).map(({ text }) => text.trim().toLowerCase());
  const matching = labels && (labels.includes("true") && labels.includes("false") || labels.includes("yes") && labels.includes("no"));
  return classifyTaskType({
    category: section.category,
    questionType: question.type,
    title: [section.id, section.title, group?.title].filter(Boolean).join(" "),
    instructions: group?.instructions ?? section.instructions,
    format: section.gymFormat ?? (matching ? "matchingTfng" : undefined),
    hasPassage: Boolean(group?.passage || section.passage || section.supplementalPassage || question.type === "choice" && question.material),
    hasWordBank: Boolean(section.wordBank),
  });
}
