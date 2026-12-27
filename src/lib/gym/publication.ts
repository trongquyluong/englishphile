import type { Prisma, QuestionType } from "@prisma/client";
import { catalogSchoolLevel, listeningSchoolLevels, type SchoolLevel } from "./catalog";
import { readListeningPracticeLevel } from "@/lib/questions/listening-contract";
import { validateErrorIdentificationContract } from "@/lib/questions/error-identification-contract";

type Question = { type: QuestionType; metadata?: unknown; prompt?: string; options?: unknown; answer?: unknown };

export function isPracticeItem(question: Question) {
  const metadata = question.metadata as { isExample?: boolean; prefilled?: boolean } | null;
  return metadata?.isExample !== true && metadata?.prefilled !== true;
}

export function gymLevelForPractice(level: SchoolLevel | null | undefined, topics: readonly string[], questions: readonly Question[]) {
  if (level) return level;
  const listeningLevels = new Set(questions.flatMap(question => {
    const code = readListeningPracticeLevel(question.metadata);
    return code ? [listeningSchoolLevels[code]] : [];
  }));
  return listeningLevels.size === 1 ? [...listeningLevels][0] : catalogSchoolLevel(topics);
}

export function gymSetIssue(level: SchoolLevel | undefined, questions: readonly Question[]) {
  const items = questions.filter(isPracticeItem);
  if (!level) return;
  if (items.some(question => question.type === "PRONUNCIATION_ODD_ONE_OUT")) return "Gym hiện không mở lượt mới cho bộ có câu Phát âm.";
  if (level === "THPT" && items.some(question => question.type === "TRIOS_GAPPED_SENTENCES")) return "Gym THPT hiện không mở lượt mới cho bộ có câu Trios.";
  if (items.length === 1 && items[0].type === "WRITING_PROMPT") return;
  if (items.length && items.every(({ type }) => type === "LISTENING_MCQ" || type === "LISTENING_SHORT_ANSWER")) {
    const minimum = items.every(({ type }) => type === "LISTENING_MCQ") ? 4 : 5;
    if (items.length < minimum || items.length > 15) {
      return `Bộ luyện nghe Gym cần từ ${minimum} đến 15 câu có thể trả lời.`;
    }
    return;
  }
  if (items.length < 8 || items.length > 10) return "Bộ luyện Gym cần từ 8 đến 10 câu có thể trả lời.";
}

export function gymQuestionUnavailable(questions: readonly Question[], level?: SchoolLevel | null) {
  return questions.some(question =>
    question.type === "PRONUNCIATION_ODD_ONE_OUT" ||
    (level === "THPT" && question.type === "TRIOS_GAPPED_SENTENCES") ||
    (question.type === "ERROR_IDENTIFICATION" && !validateErrorIdentificationContract(question.options, question.answer, question.prompt).valid),
  );
}

export const gymPracticeProblemWhere = {
  gymRetirementReason: null,
  NOT: [{ questions: { some: { contentStatus: "PUBLISHED", type: "PRONUNCIATION_ODD_ONE_OUT" } } }, { skillType: "PRONUNCIATION" }, { questionType: "PRONUNCIATION_ODD_ONE_OUT" },
    { gymLevel: "THPT", OR: [
      { questionType: "TRIOS_GAPPED_SENTENCES" },
      { questions: { some: { contentStatus: "PUBLISHED", type: "TRIOS_GAPPED_SENTENCES" } } },
    ] }],

} satisfies Prisma.ProblemWhereInput;
