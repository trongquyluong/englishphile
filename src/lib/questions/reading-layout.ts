type ReadingLayoutQuestion = {
  orderIndex: number;
  passage?: string | null;
  prompt: string;
  options?: unknown;
};

type ReadingLayoutProblem = {
  skillType: string;
  statement: string;
  instructions?: string | null;
  questions: readonly ReadingLayoutQuestion[];
};

type ReadingLayoutFinding = {
  code: string;
  message: string;
  path: string;
  questionIndex?: number;
};

const pdfMarker = /^(?:\d{1,3}\s+(?:mcc|smc)|(?:page|trang)\s*\d{1,3}|\d{1,3})$/i;
const lineLabel = /^(?:(?:line|dòng)\s+\d+\b|\[\d+\]\s+(?=\S)|\d+[.)]\s+)/iu;
const sentenceEnd = /[.!?…][”"'’)]*$/u;

function wrappedSentence(lines: readonly string[]) {
  return lines.some((line, index) => {
    const next = lines[index + 1];
    if (line.length < 24 || !next || lineLabel.test(line) || lineLabel.test(next)) return false;
    return (/^\p{Ll}/u.test(next) && !sentenceEnd.test(line))
      || (/[,;]$/.test(line) && /^\p{L}/u.test(next));
  });
}

/** Finds text to check against the source. It never modifies lines or option IDs. */
export function readingLayoutFindings(problem: ReadingLayoutProblem): ReadingLayoutFinding[] {
  if (problem.skillType !== "READING") return [];
  const findings: ReadingLayoutFinding[] = [];
  const inspectedPassages = new Set<string>();
  function inspect(text: unknown, path: string, questionIndex?: number) {
    if (typeof text !== "string" || !text.trim()) return;
    const lines = text.split(/\r\n?|\n/).map(line => line.trim());
    const multiLine = lines.filter(Boolean).length > 1;
    const issue = (code: string, message: string) => findings.push({ code, message, path, questionIndex });
    if (text.includes("\f") || (multiLine && lines.some(line => pdfMarker.test(line)))) {
      issue("READING_LAYOUT_PDF_MARKER", "Có thể còn số trang hoặc dấu ngắt trang PDF. Hãy đối chiếu bản nguồn.");
    }
    if (text.includes("\u00ad") || /\p{L}-\r?\n[\t ]*\p{Ll}/u.test(text)) {
      issue("READING_LAYOUT_SPLIT_WORD", "Có thể có từ bị tách ở cuối dòng. Hãy kiểm tra cách viết trong nguồn.");
    }
    if (path.endsWith(".passage") && lines.some(line => /^(?:\d+[.)]\s*)?(?:read the following passage and|choose the correct answer to each|bài tập reading tổng hợp)\b/iu.test(line))) {
      issue("READING_LAYOUT_SOURCE_HEADER", "Có thể còn tiêu đề tài liệu hoặc chỉ dẫn đề in trong đoạn đọc. Hãy kiểm tra bản nguồn.");
    }
    if (wrappedSentence(lines)) {
      issue("READING_LAYOUT_HARD_WRAP", "Có thể có dấu xuống dòng giữa câu. Hãy đối chiếu đoạn, tiêu đề và mốc dòng trước khi nối.");
    }
    if (/\p{Ll}{3,}[.!?,;:]\p{Lu}\p{Ll}+/u.test(text)) {
      issue("READING_LAYOUT_SPACING", "Có thể thiếu khoảng trắng sau dấu câu. Hãy đối chiếu bản nguồn.");
    }
  }
  inspect(problem.statement, "statement");
  inspect(problem.instructions, "instructions");
  for (const [index, question] of problem.questions.entries()) {
    const path = `questions.${question.orderIndex}`;
    if (question.passage && !inspectedPassages.has(question.passage)) {
      inspectedPassages.add(question.passage);
      inspect(question.passage, `${path}.passage`, index);
    }
    inspect(question.prompt, `${path}.prompt`, index);
    if (!Array.isArray(question.options)) continue;
    for (const [optionIndex, option] of question.options.entries()) {
      if (typeof option === "string") {
        inspect(option, `${path}.options.${optionIndex}`, index);
      } else if (option && typeof option === "object") {
        inspect(option.text, `${path}.options.${optionIndex}.text`, index);
        if (option.label !== option.text) inspect(option.label, `${path}.options.${optionIndex}.label`, index);
      }
    }
  }
  return findings;
}
