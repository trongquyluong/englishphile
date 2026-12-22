import type { PendingReason } from "@/lib/timed-mock/scoring";

export const pendingNotes: Record<PendingReason, string> = {
  waiting: "Bài viết đã lưu và đang chờ gửi chấm.",
  provider: "Dịch vụ chấm tạm thời gián đoạn. Bài viết đã được lưu.",
  quota: "Chưa có lượt chấm khả dụng. Bạn có thể thử lại sau.",
  unconfigured: "Dịch vụ chấm hiện chưa mở. Bài viết đã được lưu.",
  selection: "Bài tự luận có nội dung nhưng thiếu lựa chọn đề.",
  timeout: "Dịch vụ chấm phản hồi quá chậm. Bài viết đã lưu để thử lại.",
  blocked: "Dịch vụ chấm chưa xử lý được nội dung này. Bài viết đã được lưu.",
  invalid: "Chưa nhận được điểm và nhận xét hợp lệ. Bài viết đã lưu để thử lại.",
};
