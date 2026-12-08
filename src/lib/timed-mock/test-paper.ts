import type { MockPaper, MockQuestion } from "./paper";

const source = { url: "https://example.invalid/original", rightsBasis: "Synthetic exercise written for software testing" };

export function testMockPaper(excludedListening = false): MockPaper {
  const task = (id: string, points: number, choices: boolean): MockQuestion => ({
    id, type: "writing", prompt: "Write a response about the school garden.", points,
    rubric: [{ id: "content", label: "Nội dung", max: points, anchors: "Award points for relevance and development." }],
    choices: choices ? [
      { id: "story", prompt: "Tell the story of a visitor.", instructions: "200–250 words." },
      { id: "essay", prompt: "Explain who should look after the garden.", instructions: "At least 250 words." },
    ] : [],
  });
  const text = (id: string, points: number): MockQuestion => ({
    id, type: "text", points, prompt: "What colour is the sign?", variants: ["blue", "sky blue"], wordLimit: 2,
  });
  return {
    version: "synthetic-1", source, excludedListening,
    sections: [
      ...(excludedListening ? [] : [30, 10, 10].map((points, index) => ({
        id: `listen-${index}`, title: `Nghe ${index + 1}`, category: "LISTENING" as const, instructions: "Listen and answer.",
        audio: { ...source, playbackUrl: `https://example.invalid/sample-${index}.mp3` },
        questions: [text(`listen-q-${index}`, points)],
      }))),
      { id: "lexico", title: "Từ vựng", category: "LEXICO_GRAMMAR", instructions: "Find the mistake and write the correction.",
        questions: [{ id: "correction", type: "correction", points: 20, prompt: "Line 2: The birds is flying.", requireLine: true,
          pairs: [{ line: 2, mistake: "is", correction: "are" }] }] },
      { id: "reading", title: "Đọc", category: "READING", instructions: "Read the notice.", passage: "The blue sign is by the gate.",
        questions: [text("reading-a", 30), text("reading-b", 20), text("reading-c", 20)] },
      { id: "writing", title: "Viết", category: "WRITING", instructions: "Write a letter and choose one long task.",
        questions: [text("rewrite", 10), task("letter", 20, false), task("long-task", 30, true)] },
    ],
  };
}
