import { describe, expect, it } from "vitest";
import { classifyTaskType } from "./classify-task-type";

describe("objective task classification", () => {
  it.each([
    [{ category: "LEXICO_GRAMMAR", questionType: "text", title: "Give the correct forms of the words in brackets" }, "word_formation"],
    [{ category: "READING", questionType: "text", title: "Open Cloze" }, "open_cloze"],
    [{ category: "READING", questionType: "choice", instructions: "Fill in the blanks", hasPassage: true }, "guided_cloze"],
    [{ category: "WRITING", questionType: "text", title: "Rewrite each sentence" }, "sentence_transformation"],
    [{ category: "READING", questionType: "READING_MCQ" }, "reading_comprehension"],
    [{ category: "READING", questionType: "choice", instructions: "Match each heading with a paragraph" }, "reading_matching"],
    [{ category: "READING", questionType: "READING_MCQ", format: "tfng" }, "reading_matching"],
    [{ category: "LEXICO_GRAMMAR", questionType: "MCQ", title: "Vocabulary and grammar" }, "lexico_grammar_mcq"],
    [{ category: "LEXICO_GRAMMAR", questionType: "choice", title: "Phát âm và trọng âm" }, "lexico_grammar_other"],
    [{ category: "LEXICO_GRAMMAR", questionType: "SHORT_ANSWER" }, "lexico_grammar_other"],
    [{ category: "READING", questionType: "SHORT_ANSWER", title: "Other tasks" }, "reading_other"],
    [{ category: "WRITING", questionType: "writing", title: "Write an essay" }, null],
    [{ category: "WRITING", questionType: "WRITING_PROMPT" }, null],
    [{ category: "LISTENING", questionType: "choice" }, null],
  ] as const)("%o maps to %s", (signals, key) => {
    expect(classifyTaskType(signals)).toBe(key);
  });
});
