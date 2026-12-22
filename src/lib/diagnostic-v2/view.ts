import { skillLabels, statusLabels, type Answers, type Band, type Outcome, type Progress, type Skill, type Status, type Task } from "./types";

export type RecordingInfo = { taskId: string; expiresAt: string };
export type LearnerView = {
  id: string; skill: Skill; revision: number; version: string; status: Status;
  answers?: Answers; band?: Band; tasks?: Task[]; recordings: RecordingInfo[];
  stage?: { number: number; maxPlays: number; sources: Array<{
    id: string; text?: string; hasAudio: boolean; plays: number; questions: Array<{ id: string; prompt: string; options: string[] }>;
  }> };
  outcome?: Outcome;
  evidenceNote?: string;
  review?: Array<{ id: string; credit?: string; source?: string; license?: string; transcript?: string;
    answers: Array<{ id: string; prompt: string; correct: boolean; answer: string; rationale: string }> }>;
};

export function evidenceNote(progress: Progress) {
  if (progress.reviewDecision) return progress.reviewDecision === "ADJUDICATED"
    ? "Hai nhiệm vụ đã được chấm độc lập và có phiếu phân xử."
    : "Hai người chấm đưa ra cùng quyết định dựa trên hai nhiệm vụ.";
  if (!progress.evidence.length) return undefined;
  const correct = progress.evidence.filter(item => item.correct).length;
  const sources = new Set(progress.evidence.map(item => item.sourceId).filter(Boolean)).size;
  return sources ? `Đúng ${correct}/${progress.evidence.length} câu trên ${sources} nguồn đã làm, gồm cả chặng định tuyến.` : undefined;
}

export const reviewNotes: Record<Outcome["reason"], string> = {
  objective: "Các câu đúng trải trên nhiều nguồn độc lập ở mức hiển thị.",
  boundary: "Bằng chứng nằm gần ranh giới giữa các mức. Kết quả có thể thay đổi khi có thêm mẫu.",
  "thin-bank": "Ngân hàng pilot còn mỏng ở tuyến này. Bài chỉ kết luận trong phạm vi đã lấy mẫu.",
  "below-floor": "Chưa có đủ câu đúng trên các nguồn độc lập ở mức thấp nhất được lấy mẫu.",
  inconsistent: "Kết quả giữa các mức thiếu nhất quán. Cần thêm nhiệm vụ để kết luận.",
  human: "Người chấm đối chiếu hai nhiệm vụ với rubric pilot.",
  "limited-task": "Hai nhiệm vụ chưa cho đủ bằng chứng trong tuyến đã chọn.",
  audio: "Người chấm chưa nghe rõ bản ghi. Hãy thu lại hai nhiệm vụ.",
  deleted: "Đã xóa bản ghi. Bạn có thể ghi lại để gửi chấm.",
  expired: "Bản ghi đã hết hạn. Hãy ghi lại để tiếp tục.",
};

export const minutes: Record<Skill, string> = {
  LISTENING: "10–25 phút", SPEAKING: "5–10 phút", READING: "12–20 phút", WRITING: "18–40 phút",
};

export function resultLabel(status?: Status, outcome?: Outcome) {
  if (status === "ESTIMATE" && outcome?.low) return `Ước lượng ${outcome.low}${outcome.high ? `–${outcome.high}` : ""}`;
  return status ? statusLabels[status] : "Chưa bắt đầu";
}

export function overallLabel(results: Array<{ enabled: boolean; status?: Status }>) {
  const insufficient = results.some(({ enabled, status }) =>
    !enabled || status === "INSUFFICIENT" || status === "SKIPPED" || status === "RECORD_AGAIN");
  // Pilot estimates cannot be aggregated before an independently validated, versioned rule exists.
  if (insufficient || results.every(({ status }) => status === "ESTIMATE")) {
    return "Chưa đủ dữ liệu để xếp mức chung";
  }
  return "Chờ kết quả đủ 4 kỹ năng";
}

export function skillTitle(skill: Skill) {
  return `Kiểm tra kỹ năng ${skillLabels[skill].toLowerCase()}`;
}

export const recordingBase = (attemptId: string, taskId: string) => `/api/diagnostic-v2/recordings/${attemptId}/${taskId}`;
