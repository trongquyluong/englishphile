const xlReadingSlug = /^xl001-reading-(b2|c1|c2|chuyen|hsg)-[0-9]+$/;

function compareCopy(text: string) {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi").replace(/[.!?]+$/, "");
}

const genericReadingDirections = compareCopy(
  "Đọc đoạn văn và chọn đáp án được bằng chứng trong bài hỗ trợ tốt nhất.",
);

const genericListeningDirections = new Set([
  "Listen to the recording and answer the questions below.",
  "Nghe bản ghi và trả lời các câu hỏi bên dưới.",
  "Nghe bản ghi âm và trả lời các câu hỏi dưới đây.",
  "Nghe và trả lời các câu hỏi bên dưới.",
].map(compareCopy));

export function practiceDirections(input: {
  statement: string;
  instructions?: string | null;
  questionType: string | null;
  questions: { prompt: string }[];
}) {
  const seen = new Set(input.questions.map(question => compareCopy(question.prompt)));
  const listening = input.questionType?.startsWith("LISTENING_");
  const redundant = (key: string) => listening ? genericListeningDirections.has(key) :
    input.questionType === "READING_MCQ" && key === genericReadingDirections;
  if (input.questionType === "READING_MCQ") seen.add(genericReadingDirections);
  return [input.statement, input.instructions].flatMap(text => {
    if (!text?.trim()) return [];
    const lines = text.trim().split(/\n+/).map(line => {
      const [first, ...rest] = line.split(/(?<=[.!?])\s+/u);
      return redundant(compareCopy(first)) || /^Đọc ngữ cảnh ngắn(?:\s|[.!,:]|$)/iu.test(first)
        ? rest.join(" ")
        : line;
    });
    return lines.filter(line => {
      const key = compareCopy(line);
      if (!key || redundant(key) || seen.has(key)) return false;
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

export function questionPromptForGym(slug: string, prompt: string) {
  if (slug === "xl001-mcq-b2-02") {
    const lines = prompt.split(/\r?\n/);
    const caseTitle = /^Case note:\s*A later library bus\.?$/iu;
    if (caseTitle.test(lines[0]?.trim() ?? "")) {
      const stem = lines.findIndex((line, index) => index > 0 && /_{2,}/.test(line) && !lines[index - 1].trim());
      if (stem > 0 && lines.slice(0, stem).every(line => !/_{2,}/.test(line))) {
        return lines.slice(stem).join("\n").trim();
      }
    }
  }
  return prompt.replace(/^([ \t]*)Case note\s*:\s*/gim, "$1");
}
