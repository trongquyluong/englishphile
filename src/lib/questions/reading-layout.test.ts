import { describe, expect, it } from "vitest";
import { normalizeCsvText, normalizeJsonText } from "@/lib/import/normalize-file";
import { readingLayoutFindings } from "@/lib/questions/reading-layout";

const wrapped = "This sentence was broken in the middle of the\nprinted page.";
const question = {
  type: "READING_MCQ",
  skillType: "READING",
  difficulty: "B2",
  prompt: "Where was the sentence printed?",
  passage: wrapped,
  options: [{ id: "A", text: "On paper" }, { id: "B", text: "On screen" }],
  answer: { correctOptionId: "A" },
};
const problem = {
  title: "Reading layout",
  slug: "reading-layout-fixture",
  skillType: "READING",
  questionType: "READING_MCQ",
  difficulty: "B2",
  topics: ["THPT", "Trung bình"],
  statement: "Đọc đoạn văn.",
};

describe("Reading layout review", () => {
  it("reports PDF text artifacts and option wrapping without duplicating a shared passage", () => {
    const passage = wrapped + "\n30 mcc\nMis-\nprinted text.";
    const findings = readingLayoutFindings({
      ...problem,
      questions: [
        { ...question, orderIndex: 0, passage, prompt: "Then stop.Read the final sentence.", options: [{ id: "A", text: wrapped }] },
        { ...question, orderIndex: 1, passage },
      ],
    });
    expect(findings.filter(finding => finding.path.endsWith(".passage")).map(finding => finding.code))
      .toEqual(["READING_LAYOUT_PDF_MARKER", "READING_LAYOUT_SPLIT_WORD", "READING_LAYOUT_HARD_WRAP"]);
    expect(findings).toContainEqual(expect.objectContaining({ path: "questions.0.prompt", code: "READING_LAYOUT_SPACING" }));
    expect(findings).toContainEqual(expect.objectContaining({ path: "questions.0.options.0.text", code: "READING_LAYOUT_HARD_WRAP" }));
  });

  it("preserves paragraphs, titles, line labels, blanks and insertion markers", () => {
    const passage = "A title\n\nThis is the opening paragraph.\n\n"
      + "Line 5: an intentional line in the exercise\n"
      + "Line 6: a new line follows [1] _____ [A].";
    expect(readingLayoutFindings({ ...problem, questions: [{ ...question, orderIndex: 0, passage }] })).toEqual([]);
    expect(readingLayoutFindings({ ...problem, skillType: "LISTENING", questions: [{ ...question, orderIndex: 0 }] })).toEqual([]);
  });

  it("reports the same warning on JSON and CSV dry runs and leaves imported text intact", () => {
    const json = normalizeJsonText(JSON.stringify({
      sourceCollection: { name: "Reading fixture", sourceType: "MANUAL" },
      problems: [{ ...problem, questions: [question] }],
    }));
    const fields = {
      sourceName: "Reading fixture", problemTitle: problem.title, problemSlug: problem.slug,
      skillType: question.skillType, questionType: question.type, difficulty: question.difficulty,
      statement: problem.statement, instructions: "", topicTags: problem.topics.join(","),
      prompt: question.prompt, passage: question.passage, optionsJson: JSON.stringify(question.options),
      answerJson: JSON.stringify(question.answer), explanation: "", rootWord: "", keyword: "", targetSentence: "", metadataJson: "",
    };
    const csvRow = (values: string[]) => values.map(value => '"' + value.replaceAll('"', '""') + '"').join(",");
    const csv = normalizeCsvText([csvRow(Object.keys(fields)), csvRow(Object.values(fields))].join("\n"));
    for (const result of [json, csv]) {
      expect(result.issues).toContainEqual(expect.objectContaining({ level: "warning", code: "READING_LAYOUT_HARD_WRAP" }));
      expect(result.payload?.problems[0].questions[0]).toMatchObject({ passage: wrapped, answer: question.answer });
    }
  });
});
