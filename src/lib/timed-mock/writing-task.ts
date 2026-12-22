import { z } from "zod";
import type { WritingLength } from "@/lib/writing-task";
import type { WritingSource } from "@/lib/writing-prompts";

const positive = z.number().int().positive().max(8000);
const tableCell = z.union([z.string().trim().min(1).max(240), z.number().finite()]);
const dataTable = z.object({
  title: z.string().trim().min(1).max(240),
  unit: z.string().trim().min(1).max(80).optional(),
  columns: z.array(z.string().trim().min(1).max(120)).min(2).max(9),
  rows: z.array(z.array(tableCell).min(2).max(9)).min(1).max(24),
}).refine(table => table.rows.every(row => row.length === table.columns.length), { path: ["rows"] });

export const writingTaskMetadata = z.object({
  title: z.string().trim().min(1).max(120),
  genre: z.enum(["paragraph", "essay", "letter", "story", "summary", "report"]),
  sourceText: z.string().trim().min(1).max(18000).optional(),
  dataTable: dataTable.optional(),
  length: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("minimum"), min: positive }),
    z.object({ kind: z.literal("target"), min: positive, max: positive }),
    z.object({ kind: z.literal("range"), min: positive, max: positive }),
  ]).refine(length => !("max" in length) || length.max >= length.min).optional(),
  audience: z.string().min(1).max(240).optional(),
  register: z.string().min(1).max(240).optional(),
  opening: z.string().min(1).max(500).optional(),
  scoreStep: z.union([z.literal(1), z.literal(0.5), z.literal(0.25), z.literal(0.1)]).optional(),
  rubricLabel: z.enum(["Rubric Englishphile", "Barem thi thử bổ sung", "Hướng dẫn chấm chính thức", "Rubric tham khảo"]).optional(),
  requirements: z.array(z.object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
    label: z.string().trim().min(1).max(120),
    required: z.boolean(),
    guidance: z.string().min(1).max(500).optional(),
  })).min(1).max(8).refine(items => new Set(items.map(item => item.id)).size === items.length),
}).refine(task => Boolean(task.sourceText) === (task.genre === "summary"), { path: ["sourceText"] })
  .refine(task => Boolean(task.dataTable) === (task.genre === "report"), { path: ["dataTable"] });

export type WritingTaskMetadata = z.infer<typeof writingTaskMetadata>;
type TaskDescription = {
  title: string;
  length?: WritingLength;
  genre?: WritingTaskMetadata["genre"];
  sourceText?: WritingTaskMetadata["sourceText"];
  dataTable?: WritingTaskMetadata["dataTable"];
  audience?: string;
  register?: string;
  opening?: string;
  scoreStep?: number;
  rubricLabel?: WritingTaskMetadata["rubricLabel"];
  requirements: WritingTaskMetadata["requirements"];
};

export function mockWritingSource(task: TaskDescription): WritingSource | undefined {
  if (task.sourceText) return { kind: "text", title: "Đoạn văn cần tóm tắt", text: task.sourceText };
  if (task.dataTable) return {
    kind: "data", title: task.dataTable.title, unit: task.dataTable.unit,
    columns: task.dataTable.columns, rows: task.dataTable.rows.map(row => row.map(String)),
  };
}

const task = (id: string, label: string) => ({ id, label, required: true });

export function describeMockWritingTask(
  version: string,
  question: { id: string; prompt: string; writingTask?: WritingTaskMetadata; recommendedWords?: { min: number; max: number }; choices: ReadonlyArray<{ id: string }> },
  choice?: { id: string; instructions: string; writingTask?: WritingTaskMetadata },
): TaskDescription {
  const configured = choice?.writingTask ?? (question.choices.length === 0 ? question.writingTask : undefined);
  if (configured) return configured;

  // Only these archived versions and IDs have been checked against their source.
  if (version === "hanoi-2025-2026-no-listening-v1" && question.id === "writing-4-q01") {
    return {
      title: "Bài nghị luận", genre: "essay", rubricLabel: "Rubric Englishphile", scoreStep: 1,
      length: question.recommendedWords && { kind: "range", ...question.recommendedWords },
      requirements: [task("stance", "Nêu mức độ đồng ý"), task("reason", "Giải thích lý do"), task("example", "Đưa ví dụ hỗ trợ")],
    };
  }
  if (version === "nghe-an-2026-27-text-draft-1") {
    const rubricLabel = "Barem thi thử bổ sung";
    if (question.id === "d2-letter") {
      const bullets = Array.from(question.prompt.matchAll(/^\s*[•-]\s+(.+)$/gm), match => match[1].trim());
      return {
        title: "Thư gửi hiệu trưởng", genre: "letter", rubricLabel,
        audience: "Hiệu trưởng", register: "Trang trọng",
        length: { kind: "target", min: 80, max: 100 },
        requirements: [
          task("purpose", "Nêu mục đích của thư"),
          ...bullets.map((guidance, index) => ({ ...task(`bullet-${index + 1}`, `Ý ${index + 1} trong đề`), guidance })),
          task("register", "Giữ giọng trang trọng phù hợp với người nhận"),
        ],
      };
    }
    if (question.id === "d3-long" && choice?.id === "story") {
      const opening = choice.instructions.match(/following sentence:\s*([^\r\n]+)/i)?.[1].trim();
      return {
        title: "Lựa chọn 1 · Truyện", genre: "story", rubricLabel, opening,
        length: { kind: "range", min: 200, max: 250 },
        requirements: [
          task("opening", "Dùng câu mở đầu bắt buộc"),
          task("choice", "Phát triển lựa chọn của nhân vật theo tình huống đề"),
          task("consequence", "Cho thấy hệ quả của lựa chọn"),
        ],
      };
    }
    if (question.id === "d3-long" && choice?.id === "essay") {
      return {
        title: "Lựa chọn 2 · Bài nghị luận", genre: "essay", rubricLabel,
        length: { kind: "minimum", min: 250 },
        requirements: [task("stance", "Trả lời câu hỏi và nêu lập trường"), task("argument", "Phát triển lập luận theo câu hỏi")],
      };
    }
  }
  const index = question.choices.findIndex(item => item.id === choice?.id);
  return {
    title: index >= 0 ? `Lựa chọn ${index + 1}` : question.choices.length ? "Bài viết lựa chọn" : "Bài viết",
    length: !question.choices.length && question.recommendedWords ? { kind: "target", ...question.recommendedWords } : undefined,
    requirements: [task("response", "Đáp ứng yêu cầu trong đề")],
  };
}
