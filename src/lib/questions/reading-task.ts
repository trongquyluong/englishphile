type ReadingTask = {
  id: string;
  directions: string;
  bank: boolean;
  useOnce: boolean;
};

const bankFormats = new Set(["GAPPED_TEXT", "WORD_BANK", "MATCHING", "MATCHING_HEADINGS", "PARAGRAPH_ORDERING"]);

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function projectReadingTask(metadata: unknown): ReadingTask | undefined {
  const fields = record(metadata);
  const id = fields.readingGroupId;
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return undefined;
  const bank = typeof fields.readingFormat === "string" && bankFormats.has(fields.readingFormat);
  const directions = typeof fields.readingDirections === "string" ? fields.readingDirections.trim().slice(0, 500) : "";
  return { id, directions, bank, useOnce: bank && fields.readingUseOnce === true };
}

type ReadingQuestion = {
  id: string;
  problemId?: string;
  skillType?: string;
  metadata?: unknown;
};

export function hasRepeatedReadingChoice(questions: readonly ReadingQuestion[], answers: Record<string, unknown>) {
  const selections = new Set<string>();
  for (const question of questions) {
    const task = question.skillType === "READING" ? projectReadingTask(question.metadata) : undefined;
    const value = answers[question.id];
    if (!task?.useOnce || typeof value !== "string" || !value.trim()) continue;
    const key = [question.problemId ?? "", task.id, value.trim().toUpperCase()].join(":");
    if (selections.has(key)) return true;
    selections.add(key);
  }
  return false;
}


type ReadingPublicationQuestion = {
  skillType: string;
  type: string;
  options?: unknown;
  answer?: unknown;
  metadata?: unknown;
  passage?: string | null;
};

export function readingPublicationIssues(questions: readonly ReadingPublicationQuestion[]) {
  const groups = new Map<string, { task: ReadingTask; bank: string; keys: Set<string>; passage: string | undefined }>();
  const issues: { index: number; message: string }[] = [];
  for (const [index, question] of questions.entries()) {
    if (question.skillType !== "READING" || record(question.metadata).readingGroupId === undefined) continue;
    const task = projectReadingTask(question.metadata);
    if (!task) {
      issues.push({ index, message: "Mã nhóm câu đọc hiểu không hợp lệ." });
      continue;
    }
    if (!task.bank) continue;
    const options = Array.isArray(question.options) ? question.options.map(option => {
      const fields = record(option);
      return {
        id: typeof fields.id === "string" ? fields.id.trim().toUpperCase() : "",
        text: typeof fields.text === "string" ? fields.text.trim() : "",
      };
    }) : [];
    const correct = record(question.answer).correctOptionId;
    const key = typeof correct === "string" ? correct.trim().toUpperCase() : "";
    const ids = new Set(options.map(option => option.id));
    if (!["READING_MCQ", "GUIDED_CLOZE", "MCQ"].includes(question.type)
      || options.length < 2 || ids.size !== options.length || options.some(option => !option.id || !option.text) || !ids.has(key)) {
      issues.push({ index, message: "Ngân hàng lựa chọn cần mã và nội dung hợp lệ, đáp án phải có trong ngân hàng." });
      continue;
    }
    const bank = JSON.stringify(question.options);
    const passage = question.passage?.trim() || undefined;
    const group = groups.get(task.id);
    if (!group) {
      groups.set(task.id, { task, bank, passage, keys: new Set([key]) });
      continue;
    }
    if (bank !== group.bank || task.useOnce !== group.task.useOnce || (passage && group.passage && passage !== group.passage)) {
      issues.push({ index, message: "Các câu trong nhóm cần cùng đoạn đọc, ngân hàng lựa chọn và quy tắc sử dụng." });
    } else if (task.useOnce && group.keys.has(key)) {
      issues.push({ index, message: "Khóa dùng lặp lựa chọn trong nhóm chỉ cho phép dùng một lần." });
    }
    group.passage ??= passage;
    group.keys.add(key);
  }
  return issues;
}
