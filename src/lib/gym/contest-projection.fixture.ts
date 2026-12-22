import type { MockPaper, MockQuestion } from "@/lib/timed-mock/paper";
import type { SchoolLevel } from "./catalog";
import type { ContestPaperRow } from "./contest-projection";

export function projectionFixture(level: SchoolLevel, slug = `archive-${level.toLowerCase()}`): ContestPaperRow {
  const rubric = [{ id: "content", label: "Nội dung", max: 10, anchors: "HIDDEN-RUBRIC-ANCHOR" }];
  const requirements = [{ id: "main", label: "Trình bày ý chính", required: true }];
  const writing: MockQuestion[] = level === "THPT" ? [
    { id: "summary", originalNumber: 6, type: "writing", prompt: "Summarise the notice in your own words.",
      points: 10, choices: [], rubric, writingTask: { genre: "summary", title: "The school garden",
        length: { kind: "range", min: 80, max: 100 }, requirements,
        sourceText: "Students at the school plant native flowers to attract bees. They keep a record of the insects they see.\n\nEach class visits the garden once a week to count the insects and maintain the paths." } },
    { id: "report", originalNumber: 7, type: "writing", prompt: "Write a report comparing participation between the districts.",
      points: 10, choices: [], rubric, writingTask: { genre: "report", title: "Garden club participation",
        length: { kind: "range", min: 150, max: 200 }, requirements,
        dataTable: { title: "Garden club participation, 2023–2025", unit: "Students", columns: ["District", "2023", "2024", "2025"],
          rows: [["North", 40, 53, 62], ["East", 32, 29, 38], ["West", 16, 20, 26]] } } },
  ] : [
    { id: "paragraph", originalNumber: 6, type: "writing", prompt: "Write a paragraph about a place where students can read.",
      points: 10, recommendedWords: { min: 100, max: 120 }, choices: [], rubric },
    { id: "letter", originalNumber: 7, type: "writing", prompt: "Write an email to your school librarian.",
      points: 10, choices: [], rubric },
    { id: "choose", originalNumber: 8, type: "writing", prompt: "Choose one task.", points: 10, rubric, choices: [
      { id: "story", prompt: "Write a story that starts with a knock at the door.", instructions: "Write 200–250 words." },
      { id: "essay", prompt: "Write an essay about the role of public libraries.", instructions: "Write at least 250 words." },
    ] },
  ];
  const sections: MockPaper["sections"] = [
    { id: "grammar", category: "LEXICO_GRAMMAR", title: "Đề nguồn tỉnh thử nghiệm", instructions: "Choose the best option for each sentence.", questions: [
      { id: "mcq", originalNumber: 1, type: "choice", points: 1, prompt: "The committee agreed to _____ the meeting until Friday.",
        choices: [{ id: "a", text: "put off" }, { id: "b", text: "bring up" }, { id: "c", text: "take on" }], key: "a", explanation: "SECRET-EXPLANATION." },
    ] },
    { id: "word-formation", category: "LEXICO_GRAMMAR", title: "Word Formation", instructions: "Use the correct form of the word in brackets.", questions: [
      { id: "word-1", originalNumber: 2, type: "text", points: 1, prompt: "Tracking the insects helps students understand the _____ of biodiversity. (IMPORTANT)", variants: ["importance"] },
      { id: "word-2", originalNumber: 3, type: "text", points: 1, prompt: "A library can be a _____ place after school. (PEACE)", variants: ["peaceful"] },
    ] },
    { id: "rewrite", category: "WRITING", title: "Rewrite sentences", instructions: "Rewrite the sentences without changing their meaning.", questions: [
      { id: "rewrite-1", originalNumber: 4, type: "text", points: 1, prompt: "I last saw her in May.", gap: { prefix: "I haven't", suffix: "." }, variants: ["seen her since May"] },
    ] },
    { id: "writing", category: "WRITING", title: "Writing", instructions: "", questions: writing },
  ];
  const registration = {
    version: 1 as const, level, slug, kind: level === "THPT" ? "HSGQG" as const : "HSG" as const,
    durationMinutes: 90, scoreScale: 1 as const, omitted: [],
    originalPoints: 4 + writing.length * 10, originalQuestions: 4 + writing.length,
  };
  const paper: MockPaper = {
    version: "projection-fixture-v1", source: { url: "https://example.invalid/paper", rightsBasis: "Dữ liệu thử nghiệm tự soạn." },
    excludedListening: true, registration, sections,
  };
  return {
    id: slug, slug, title: `[${registration.kind}] Kỳ thi thử nghiệm ${level} năm học 2025–2026`,
    sourceName: "Sở GD&ĐT tỉnh thử nghiệm", createdAt: new Date("2025-01-01T00:00:00Z"), timedMockPaper: { paper },
  };
}
