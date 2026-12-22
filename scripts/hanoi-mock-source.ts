import { z } from "zod";
import { hanoiMockSlug, mockEditions } from "../src/lib/timed-mock/feature";
import { mockPaperSchema } from "../src/lib/timed-mock/paper";

export const hanoiPaperVersion = "hanoi-2025-2026-no-listening-v1";
export const hanoiTitle = "Thi thử HSG Tiếng Anh 9 Hà Nội 2025–2026";
export const hanoiSourceName = "Sở Giáo dục và Đào tạo Hà Nội";
export const hanoiDescription = "Đề thi thử tự do từ đề cấp thành phố ngày 10/01/2026.";

const input = z.object({
  format: z.literal("englishphile-hanoi-mock-source-v1"),
  contest: z.object({
    slug: z.literal(hanoiMockSlug),
    title: z.literal(hanoiTitle),
    sourceName: z.literal(hanoiSourceName),
    examDate: z.literal("2026-01-10"),
    durationMinutes: z.literal(mockEditions["ha-noi"].durationMinutes),
    startsAt: z.null(), endsAt: z.null(),
    recommendedMaximumTenths: z.literal(170),
  }),
  assessment: z.object({ excludedListening: z.literal(true), rightsBasis: z.string().min(1) }),
  sections: z.array(z.object({
    id: z.string(), category: z.enum(["LEXICO_GRAMMAR", "READING", "WRITING"]),
    title: z.string(), instructions: z.string(), passage: z.string().optional(),
    supplementalPassage: z.string().optional(), sharedOptions: z.array(z.unknown()).optional(),
    subjectGroups: z.array(z.unknown()).optional(),
    display: z.literal("fixed-numbered-lines").optional(), cleanLineAnswer: z.literal("✓").optional(),
    maxTenths: z.number().int().positive(), expectedResponseCount: z.number().int().positive(),
    questions: z.array(z.object({ number: z.number().int().positive(), points: z.number().int().positive() }).passthrough()),
  })),
});

export function convertHanoiPaper(source: unknown) {
  const parsed = input.parse(source);
  const sections = parsed.sections.map(({ display, cleanLineAnswer, maxTenths, expectedResponseCount, ...section }) => {
    if (section.questions.length !== expectedResponseCount ||
        section.questions.some((question, index) => question.number !== index + 1) ||
        section.questions.reduce((sum, question) => sum + question.points, 0) !== maxTenths) {
      throw new Error("Thứ tự hoặc tổng điểm theo phần không khớp.");
    }
    if (section.id === "vg-4" && section.passage) {
      const wordBank = section.passage.split(/\r?\n/).map(line => {
        const [label, entries] = line.split(": ");
        if (!label || !entries) throw new Error("Thiếu nhóm từ trong bảng.");
        return { label, words: entries.split(" · ") };
      });
      return { ...section, passage: undefined, wordBank };
    }
    if (!display) return section;
    if (!section.passage || !cleanLineAnswer) throw new Error("Thiếu ví dụ hoặc các dòng được đánh số.");
    const numberedLines = section.passage.split(/\r?\n/).map((line, index) => {
      const match = /^\s*(\d+)\s*\|\s*(.+)$/.exec(line);
      if (!match || Number(match[1]) !== index) throw new Error("Số dòng trong đề không liên tục.");
      return index === 0 ? `${match[2]} ${cleanLineAnswer}` : match[2];
    });
    return { ...section, passage: undefined, numberedLines };
  });
  return mockPaperSchema.parse({
    version: hanoiPaperVersion, edition: "ha-noi", excludedListening: true,
    source: { url: "https://drive.google.com/drive/folders/1AHmnXnbWE48vucu9cq1y9GwcnllU5ow5", rightsBasis: parsed.assessment.rightsBasis },
    sections,
  });
}
