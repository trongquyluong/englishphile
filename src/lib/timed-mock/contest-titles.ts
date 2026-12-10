type ExamCategory = "CHUYÊN" | "HSG";

export function formatPastExamTitle(category: ExamCategory, organizer: string, schoolYear: string) {
  return `[${category}] ${organizer} ${schoolYear.replace("-", " - ")}`;
}

export const hsgContestTitles = {
  "nghe-an": formatPastExamTitle("HSG", "Nghệ An (Bảng A)", "2026-2027"),
  "ha-noi": formatPastExamTitle("HSG", "Hà Nội", "2025-2026"),
  "hai-phong": formatPastExamTitle("HSG", "Hải Phòng (Bảng B)", "2026-2027"),
  "hung-yen": formatPastExamTitle("HSG", "Hưng Yên", "2026-2027"),
  "da-nang": formatPastExamTitle("HSG", "Đà Nẵng", "2025-2026"),
} as const;
