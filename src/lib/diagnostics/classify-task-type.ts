export const taskTypeKeys = [
  "word_formation", "open_cloze", "guided_cloze", "sentence_transformation",
  "reading_comprehension", "reading_matching", "lexico_grammar_mcq",
  "lexico_grammar_other", "reading_other",
] as const;

export type TaskType = typeof taskTypeKeys[number];

type TaskSignals = {
  category?: string;
  questionType: string;
  title?: string;
  instructions?: string;
  format?: string;
  hasWordBank?: boolean;
  hasPassage?: boolean;
};

const matching = /\b(?:matching|match (?:the |each )?(?:headings?|paragraphs?|statements?|information|people|texts?)|true false|not given|tfng|gapped text|paragraph ordering|sentence arrangement|sentences? (?:have been |were )?removed)\b|ghép (?:câu|đoạn|tiêu đề|thông tin)|đúng sai/u;
const comprehension = /\b(?:reading comprehension|read (?:the |this )?passage|answer the questions)\b|đọc hiểu/u;
const wordFormation = /\b(?:word form(?:ation)?|correct forms? of|forms? of (?:the )?(?:words|word)|words? in (?:brackets|parentheses))\b|(?:biến đổi|cấu tạo) từ|dạng đúng của từ/u;
const transformation = /\b(?:sentence (?:transformation|rewrit(?:e|ing))|rewrit(?:e|ing) (?:the |each )?sentences?|same meaning)\b|(?:viết lại|viết tiếp|biến đổi) câu/u;
const cloze = /\bcloze\b|\b(?:fill|complete)[^.]{0,70}\b(?:gaps?|blanks?)\b|điền (?:từ|vào chỗ trống)/u;
const lexicoOther = /\b(?:phonetics|phonology|pronunciation|word stress|error (?:correction|identification)|sentence arrangement|prepositions?)\b|phát âm|trọng âm|sửa lỗi/u;

function words(value: string) {
  return value.toLowerCase().replace(/[_\/-]+/g, " ").replace(/\s+/g, " ").trim();
}

export function classifyTaskType({ category, questionType, title = "", instructions = "", format, hasWordBank, hasPassage }: TaskSignals): TaskType | null {
  const type = questionType.toUpperCase();
  const context = words(title + " " + instructions);
  if (type === "WRITING" || type === "WRITING_PROMPT" || type.startsWith("LISTENING") || category === "LISTENING") return null;

  const reading = category === "READING" || type === "READING_MCQ" || (!category && /\breading\b|đọc hiểu/u.test(words(title)));
  const choice = type === "CHOICE" || type === "MCQ" || type === "READING_MCQ";
  const text = type === "TEXT" || type === "SHORT_ANSWER";
  if (type === "WORD_FORMATION") return "word_formation";
  if (type === "SENTENCE_TRANSFORMATION") return "sentence_transformation";
  if (type === "GUIDED_CLOZE") return "guided_cloze";
  if (type === "OPEN_CLOZE") return "open_cloze";
  if (category === "WRITING" && text) return "sentence_transformation";
  if (type === "CORRECTION" || type === "ERROR_IDENTIFICATION" || type === "PRONUNCIATION_ODD_ONE_OUT" ||
      type === "TRIOS_GAPPED_SENTENCES" || format === "errorId") return reading ? "reading_other" : "lexico_grammar_other";

  if (reading && (["matchingTfng", "matching", "headings", "tf", "tfng", "gappedText", "ordering", "sentenceArrangement"].includes(format ?? "") || matching.test(context))) {
    return "reading_matching";
  }
  if (format === "wordForm" || (text && wordFormation.test(context))) return "word_formation";
  if (format === "transformation" || (text && transformation.test(context))) return "sentence_transformation";
  if (format === "openCloze" || /\bopen cloze\b|điền từ tự do/u.test(context)) return "open_cloze";
  if (format === "guidedCloze" || format === "wordBank" || hasWordBank || /\bguided cloze\b|điền từ có lựa chọn/u.test(context)) return "guided_cloze";
  if (cloze.test(context) && (hasPassage || /\bcloze\b/u.test(context)) && (choice || text)) return choice ? "guided_cloze" : "open_cloze";

  if (reading) {
    return choice || format === "comprehension" || comprehension.test(context) || (text && hasPassage)
      ? "reading_comprehension" : "reading_other";
  }
  if (choice && !lexicoOther.test(context)) return "lexico_grammar_mcq";
  return "lexico_grammar_other";
}
