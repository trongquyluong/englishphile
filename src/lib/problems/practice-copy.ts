const xlReadingSlug = /^xl001-reading-(b2|c1|c2|chuyen|hsg)-[0-9]+$/;

function compareCopy(text: string) {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi").replace(/[.!?]+$/, "");
}

const genericReadingDirections = compareCopy(
  "Đọc đoạn văn và chọn đáp án được bằng chứng trong bài hỗ trợ tốt nhất.",
);

export function practiceDirections(input: {
  statement: string;
  instructions?: string | null;
  questionType: string | null;
  questions: { prompt: string }[];
}) {
  const seen = new Set(input.questions.map(question => compareCopy(question.prompt)));
  if (input.questionType === "READING_MCQ") seen.add(genericReadingDirections);
  return [input.statement, input.instructions].flatMap(text => {
    if (!text?.trim()) return [];
    const lines = text.trim().split(/\n+/).map(line => {
      const [first, ...rest] = line.split(/(?<=[.!?])\s+/u);
      return input.questionType === "READING_MCQ" && compareCopy(first) === genericReadingDirections
        ? rest.join(" ")
        : line;
    });
    return lines.filter(line => {
      const key = compareCopy(line);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
}

export function readingPromptForPractice(slug: string, title: string, prompt: string) {
  const level = xlReadingSlug.exec(slug)?.[1];
  if (!level) return prompt;
  const prefix = new RegExp("^Reading\\s+" + level + "\\s*[:–—-]\\s*", "i");
  if (!prefix.test(title.trim())) return prompt;
  const passageTitle = title.trim().replace(prefix, "");
  const suffix = " (" + passageTitle + ")";
  const stem = prompt.trimEnd();
  return passageTitle && stem.endsWith(suffix) && stem.length > suffix.length
    ? stem.slice(0, -suffix.length).trimEnd()
    : prompt;
}
