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


export function objectiveProjectionFixture(level: SchoolLevel, slug?: string): ContestPaperRow {
  const fixture = projectionFixture(level, slug);
  const paper = fixture.timedMockPaper!.paper as MockPaper;
  const choices = [{ id: "a", text: "Rebuilding the wetland" }, { id: "b", text: "An indoor exhibition" }];
  const sourceLine = fixture.sourceName!;
  const passage = [
    "When a wetland beside the railway was drained, birds began to disappear from the valley. A group of local volunteers mapped the stream and recorded which plants survived each winter. Their notes showed that the shallow pools were especially important in spring.",
    "The team started by removing a concrete barrier that stopped the stream from spreading after heavy rain. Within months, seedlings appeared along the bank. Volunteers left some stretches alone so that they could compare them with the areas where they had worked.",
    "The first results surprised the researchers. A sudden increase in insects followed the arrival of the plants, but the number of birds grew more slowly. The volunteers agreed to visit the same points every week so that they could tell seasonal changes from lasting ones.",
    "Students made simple water gauges from old jars and measured the water depth before school. None of the measurements explained the changes on its own. Taken over several seasons, the records suggested that the valley held water for longer after rain.",
    "The team shared the results with farms upstream. Several farmers tried leaving wider strips of grass beside drainage ditches. The grass slowed water that would otherwise carry soil into the stream. During dry weather, the same strips gave small mammals a place to shelter.",
    "After five years the valley had become a useful place to teach field science. Visitors could compare old maps and photographs rather than rely on memory. The volunteers still collect samples regularly, because the restored site will continue to change as the climate and surrounding land use change.",
  ].join("\n\n");
  const sections: MockPaper["sections"] = [
    { id: "field-notes", category: "READING", title: fixture.title, instructions: sourceLine + "\nRead the passage and answer each question.",
      passage: fixture.title + "\n" + passage, subjectGroups: [
        { first: 1, last: 1, title: fixture.title, instructions: "Choose the best title." },
        { first: 2, last: 2, title: sourceLine, instructions: "Use no more than two words." },
      ], questions: [
        { id: "field-title", type: "choice", originalNumber: 9, prompt: "What is the best title?", points: 2, key: "a", acceptedKeys: ["a", "b"], choices },
        { id: "field-work", type: "text", originalNumber: 10, prompt: "What slowed the runoff?", points: 3, wordLimit: 2,
          variants: ["grass", "wider grass", "wide grass strips"], explanation: fixture.title + "\nThe grass strips slowed the runoff." },
      ] },
    { id: "phonology", category: "LEXICO_GRAMMAR", title: "Phát âm", instructions: "Choose the word with a different stress pattern.", questions: [
      { id: "sound-1", type: "choice", originalNumber: 11, prompt: "Choose the odd one out.", points: 1, key: "b",
        choices: [{ id: "a", text: "pattern" }, { id: "b", text: "believe" }] },
    ] },
    { id: "prepositions", category: "LEXICO_GRAMMAR", title: "Giới từ", instructions: "Complete each sentence.", questions: [
      { id: "prep-1", type: "text", originalNumber: 12, prompt: "She is fond ___ birds.", points: 1, variants: ["of"] },
    ] },
  ];
  paper.sections.push(...sections);
  paper.registration!.originalQuestions! += 4;
  paper.registration!.originalPoints! += 7;
  return fixture;
}


export function gappedProjectionFixture(): ContestPaperRow {
  const fixture = projectionFixture("THPT", "focus-archive");
  const paper = fixture.timedMockPaper!.paper as MockPaper;
  const sharedOptions = [
    { id: "a", text: "The group planted native flowers along the path." },
    { id: "b", text: "They wrote down the changes before sharing the report." },
    { id: "c", text: "Wet soil made it difficult to move the equipment." },
    { id: "d", text: "The empty storage shed stood beside a railway." },
  ];
  paper.sections = [{
    id: "field-reading", category: "READING", title: "Gapped Text",
    instructions: "Choose the paragraph that fits each gap.",
    passage: [
      "The students prepared a plan to restore the old school garden.",
      "[9]",
      "The following spring they compared their notes with the photographs from September.",
      "[10]",
      "Several classes used those records for their science projects the next year.",
      "[11]",
      "The volunteers finished the report on the last day of term.",
    ].join("\n\n"),
    sharedOptions,
    questions: sharedOptions.slice(0, 3).map(({ id }, index) => ({
      id: "gap-" + index, originalNumber: index + 9, type: "choice", prompt: "[" + (index + 9) + "]",
      points: 1, choices: sharedOptions, key: id, explanation: "FIXTURE-ONLY-RATIONALE-" + index,
    })),
  }];
  paper.registration!.originalQuestions = 3;
  paper.registration!.originalPoints = 3;
  return fixture;
}
