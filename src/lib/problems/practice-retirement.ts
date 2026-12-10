export const editorialWritingRetirements = {
  "writing-pack-001-writing-prompts-set-01": "Gộp 5 đề trong một bài, dùng tiêu chí chấm chung và hướng dẫn phụ thuộc quy trình chấm đã ngừng. Thiếu cấp học và barem riêng theo đề.",
} as const;

type RetirementProblem = {
  slug: string;
  skillType: string;
  questionType: string;
  contentStatus: string;
  questions: ReadonlyArray<{ contentStatus: string }>;
};

export function practiceRetirementKind(problem: RetirementProblem) {
  if (problem.contentStatus !== "PUBLISHED") return null;
  if (
    (problem.skillType === "READING" || problem.questionType === "READING_MCQ") &&
    problem.questions.filter(question => question.contentStatus === "PUBLISHED").length === 4
  ) return "READING_FOUR";
  if (problem.skillType === "WRITING" && problem.questionType === "WRITING_PROMPT") {
    if (/^xl001-writing-(b2|c1|c2|chuyen|hsg)-(?:0[1-9]|1[0-9]|2[01])$/.test(problem.slug)) return "WRITING_XL001";
    if (Object.hasOwn(editorialWritingRetirements, problem.slug)) return "WRITING_EDITORIAL";
  }
  return null;
}
