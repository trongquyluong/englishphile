import Link from "next/link";
import { LearnerCard } from "@/components/ui/LearnerCard";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { pilotPractice } from "@/lib/diagnostic-v2/recommendations";
import { pilotIndex } from "@/lib/diagnostic-v2/service";
import { skills, skillLabels } from "@/lib/diagnostic-v2/types";
import { minutes, overallLabel, resultLabel, reviewNotes } from "@/lib/diagnostic-v2/view";

export async function ResultCards({ userId, compact = false }: { userId: string; compact?: boolean }) {
  const attempts = await pilotIndex(userId);
  const cards = await Promise.all(skills.map(async skill => {
    const enabled = skill !== "LISTENING" || isListeningLearnerEnabled();
    const attempt = attempts.find(row => row.skill === skill);
    const practice = enabled && (!compact || attempt?.status === "ESTIMATE") && attempt?.status !== "IN_PROGRESS"
      ? await pilotPractice(userId, skill, attempt?.outcome) : null;
    return { skill, enabled, attempt, practice };
  }));

  return <div className="grid gap-4 md:grid-cols-2" aria-label="Kết quả đánh giá năng lực">
    <LearnerCard className="md:col-span-2">
      <h2 className="font-serif text-2xl">Mức chung (Overall)</h2>
      <p className="mt-1 text-lg font-semibold text-accent">
        {overallLabel(cards.map(({ enabled, attempt }) => ({ enabled, status: attempt?.status })))}
      </p>
      <p className="mt-2 text-sm text-ink-soft">Mỗi kỹ năng có kết quả riêng. Quy tắc xếp mức chung đang chờ kiểm định.</p>
    </LearnerCard>
    {cards.map(({ skill, enabled, attempt, practice }) => <LearnerCard key={skill} className="grid content-start gap-3">
      <div>
        <h2 className="font-serif text-2xl">{skillLabels[skill]}</h2>
        <p className="mt-1 text-lg font-semibold text-accent">{enabled ? resultLabel(attempt?.status, attempt?.outcome) : "Đang tạm tắt"}</p>
      </div>
      {enabled ? <>
        {!compact ? <p className="text-sm leading-6 text-ink-soft">
          {attempt?.outcome ? reviewNotes[attempt.outcome.reason]
            : attempt?.status === "PENDING" ? "Đã nhận hai nhiệm vụ. Kết quả xuất hiện sau khi người chấm hoàn tất."
            : attempt?.status === "SKIPPED" ? "Bạn có thể quay lại khi sẵn sàng."
            : `Dự kiến ${minutes[skill]}. Bạn có thể làm riêng kỹ năng này.`}
        </p> : null}
        {!compact && attempt?.evidenceNote ? <p className="text-sm text-ink-soft">{attempt.evidenceNote}</p> : null}
        {skill === "SPEAKING" ? <p className="text-sm text-ink-soft">Mẫu gồm phần nói liền mạch và phản hồi theo câu hỏi cố định. Tương tác trực tiếp chưa được đánh giá.</p> : null}
        {practice ? <div className="border-t border-line pt-3">
          <p className="text-sm text-ink-soft">{practice.note}</p>
          {practice.href ? <Link className="mt-2 inline-block text-sm font-semibold text-accent underline" href={practice.href}>{practice.title}</Link> : null}
        </div> : null}
        <Link className="btn btn-secondary justify-self-start" href={`/diagnostic/v2/${skill.toLowerCase()}`}>
          {!attempt ? `Bắt đầu ${skillLabels[skill]}` : attempt.status === "IN_PROGRESS" || attempt.status === "SKIPPED"
            ? `Làm tiếp ${skillLabels[skill]}` : attempt.status === "RECORD_AGAIN" ? "Ghi âm lại" : `Xem phần ${skillLabels[skill]}`}
        </Link>
      </> : <p className="text-sm text-ink-soft">Bạn vẫn có thể làm ba kỹ năng còn lại.</p>}
    </LearnerCard>)}
  </div>;
}
