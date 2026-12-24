import { z } from "zod";
import { taskTypeKeys } from "@/lib/diagnostics/classify-task-type";
import { sections } from "@/lib/timed-mock/paper";

export const mistakeStatus = z.enum(["ACTIVE", "MASTERED", "ARCHIVED"]);
export const errorTag = z.enum(["VOCAB", "GRAMMAR", "COLLOCATION", "WORD_FORM", "INFERENCE", "CARELESS", "UNSET"]);
export const mistakeId = z.uuidv4();
export const mistakeLevel = z.enum(["THPT", "THCS"]);
const notebookScope = z.strictObject({ category: z.enum(sections).optional(), level: mistakeLevel.optional() });
export const drillFilters = notebookScope.extend({ taskType: z.enum(taskTypeKeys).optional() });
export type DrillFilters = z.infer<typeof drillFilters>;
export const mistakeFilters = notebookScope.extend({
  status: mistakeStatus.default("ACTIVE"),
  errorTag: errorTag.optional(),
  dueOnly: z.literal("1").optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type MistakeFilters = z.infer<typeof mistakeFilters>;
export const mistakeEdit = z.strictObject({
  errorTag: errorTag.optional(),
  userNote: z.string().trim().max(500).nullable().optional(),
  status: mistakeStatus.optional(),
}).refine(value => Object.keys(value).length > 0);
export type MistakeEdit = z.infer<typeof mistakeEdit>;

export const mistakeStatusLabels: Record<z.infer<typeof mistakeStatus>, string> = {
  ACTIVE: "Đang theo dõi", MASTERED: "Đã làm chủ", ARCHIVED: "Đã lưu trữ",
};
export const mistakeTagLabels: Record<z.infer<typeof errorTag>, string> = {
  UNSET: "Chưa gắn nhãn", VOCAB: "Từ vựng", GRAMMAR: "Ngữ pháp", COLLOCATION: "Collocation",
  WORD_FORM: "Word Form", INFERENCE: "Đọc hiểu", CARELESS: "Bất cẩn",
};
export const mistakeCategoryLabels: Record<(typeof sections)[number], string> = {
  LEXICO_GRAMMAR: "Use of English", READING: "Reading", WRITING: "Viết lại câu", LISTENING: "Listening",
};

export function readMistakeFilters(query: URLSearchParams) {
  const parsed = mistakeFilters.safeParse({
    category: query.get("category") ?? undefined,
    level: query.get("level") ?? undefined,
    status: query.get("status") ?? undefined,
    errorTag: query.get("errorTag") ?? undefined,
    dueOnly: query.get("dueOnly") ?? undefined,
    page: query.get("page") ?? undefined,
  });
  return parsed.success ? parsed.data : null;
}
