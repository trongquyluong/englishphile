import Link from "next/link";
import { notFound } from "next/navigation";
import { LearnerControls, StartSkill } from "@/components/diagnostic-v2/LearnerControls";
import { Warmup } from "@/components/diagnostic-v2/Warmup";
import { requireUser } from "@/lib/auth/session";
import { diagnosticV2Enabled, pilotLearnerAllowed } from "@/lib/diagnostic-v2/feature";
import { learnerView } from "@/lib/diagnostic-v2/service";
import { skills } from "@/lib/diagnostic-v2/types";
import { minutes, resultLabel, reviewNotes, skillTitle } from "@/lib/diagnostic-v2/view";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export const dynamic = "force-dynamic";

const instructions = {
  LISTENING: "Bạn có tối đa hai lượt phát mỗi bản ghi. Hãy phát âm thanh trước khi nộp, rồi chọn đáp án cho từng câu. Đề dừng sau hai chặng. Nếu ngân hàng chưa đủ đề đúng tuyến, bạn sẽ làm bộ đề cố định hoặc nhận trạng thái chưa đủ bằng chứng. Transcript mở sau khi hoàn thành.",
  READING: "Đọc từng văn bản và chọn một đáp án mỗi câu. Sau chặng đầu, hệ thống chọn một cụm mới. Nếu kết quả sát ranh giới, bạn có thể làm thêm một chặng xác nhận. Đề dừng sau tối đa ba chặng.",
  WRITING: "Viết bằng tiếng Anh cho cả hai nhiệm vụ. Độ dài trong đề giúp bạn ước lượng thời gian. Hãy lưu bản nháp nếu muốn làm tiếp sau. Hai người chấm xem bài theo cùng rubric.",
  SPEAKING: "Thử mic, thu cả hai nhiệm vụ bằng tiếng Anh và nghe lại từng bản trước khi lưu. Mỗi bản thu dừng sau tối đa 125 giây. Bản đã lưu chỉ mở cho bạn và người chấm được phân quyền. Bạn có thể xóa ngay hoặc bản ghi hết hạn sau 30 ngày. Khi mất mạng, hãy giữ trang mở để gửi lại. Nếu mic gặp lỗi, bạn có thể bỏ qua kỹ năng này.",
};

export default async function Page({ params }: { params: Promise<{ skill: string }> }) {
  if (!diagnosticV2Enabled()) notFound();
  const slug = (await params).skill;
  const skill = skills.find(value => value.toLowerCase() === slug);
  if (!skill || (skill === "LISTENING" && !isListeningLearnerEnabled())) notFound();
  const user = await requireUser(`/diagnostic/v2/${slug}`);
  if (!pilotLearnerAllowed(user.id)) notFound();
  const view = await learnerView(user.id, skill);
  return <main className="mx-auto grid w-full max-w-4xl gap-5">
    <Link href="/diagnostic/v2" className="justify-self-start text-sm font-semibold text-accent underline">Về kết quả bốn kỹ năng</Link>
    <header className="surface-mint grid gap-2 rounded-3xl p-6 sm:p-8">
      <p className="text-sm font-semibold text-accent">Pilot V2 · {minutes[skill]}</p>
      <h1 className="font-serif text-3xl font-semibold">{skillTitle(skill)}</h1>
      <p className="text-sm leading-6 text-ink-soft">{instructions[skill]}</p>
      {view ? <div className="mt-2 grid gap-1 border-t border-line pt-3">
        <p className="font-semibold">{resultLabel(view.status, view.outcome)}</p>
        {view.outcome ? <p className="text-sm text-ink-soft">{reviewNotes[view.outcome.reason]}</p> : null}
        {view.evidenceNote ? <p className="text-sm text-ink-soft">{view.evidenceNote}</p> : null}
        {view.status === "PENDING" ? <p className="text-sm text-ink-soft">Bạn có thể quay lại trang này để xem kết quả.</p> : null}
      </div> : null}
    </header>
    {!view ? <><Warmup skill={skill} /><StartSkill skill={skill} /></> : <>
      {skill === "SPEAKING" && (view.status === "IN_PROGRESS" || view.status === "RECORD_AGAIN") ? <Warmup skill={skill} /> : null}
      <LearnerControls key={`${view.id}:${view.stage?.number ?? view.status}`} view={view} />
    </>}
  </main>;
}
