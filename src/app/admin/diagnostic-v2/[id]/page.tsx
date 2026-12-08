import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewForm } from "@/components/diagnostic-v2/ReviewForm";
import { resourceId } from "@/lib/diagnostic-v2/input";
import { requirePilotReviewer } from "@/lib/diagnostic-v2/reviewer-access";
import { reviewDetail } from "@/lib/diagnostic-v2/service";
import { skillLabels } from "@/lib/diagnostic-v2/types";
import { recordingBase, resultLabel } from "@/lib/diagnostic-v2/view";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { userId, slot } = await requirePilotReviewer();
  const { id } = await params;
  if (!resourceId.safeParse(id).success) notFound();
  const work = await reviewDetail(id, userId, slot);
  if (!work) notFound();
  return <div className="grid gap-5">
    <Link href="/admin/diagnostic-v2" className="justify-self-start text-sm font-semibold text-accent underline">Về hàng chờ</Link>
    <h1 className="font-serif text-3xl font-semibold">Bài {skillLabels[work.form.skill]} · {id.slice(-8)}</h1>
    {work.form.tasks.map((task, index) => <section key={task.id} className="surface grid gap-2 rounded-xl p-4">
      <h2 className="font-semibold">Nhiệm vụ {index + 1} · <span lang="en">{task.title}</span></h2>
      <p lang="en">{task.prompt}</p>
      {work.form.skill === "WRITING" ? <p className="whitespace-pre-wrap break-words rounded-lg bg-panel-muted p-3" lang="en">{work.answers[task.id]}</p> :
        <audio aria-label={`Bản ghi nhiệm vụ ${index + 1}`} controls preload="none" className="max-w-full" src={recordingBase(id, task.id)} />}
    </section>)}
    {work.otherReviews.map((review, index) => <details key={review.slot} className="surface rounded-lg p-4">
      <summary>Phiếu độc lập {index + 1} · {resultLabel(review.outcome.status, review.outcome)}</summary>
      <p className="my-2 whitespace-pre-wrap text-sm">{review.rationale}</p>
      {work.form.tasks.map((task, i) => {
        const ratings = review.ratings as Record<string, Record<string, string>>;
        return <div className="mt-2" key={task.id}><p className="text-sm font-semibold">Nhiệm vụ {i + 1}</p>
          {ratings[task.id] ? <ul className="text-sm">{work.form.rubric.criteria.map(criterion =>
            <li key={criterion.id}>{criterion.label} · {ratings[task.id][criterion.id]}</li>)}</ul> :
            <p className="text-sm">{review.outcome.reason === "audio" ? "Người chấm báo lỗi âm thanh." : "Người chấm báo thiếu bằng chứng."}</p>}
        </div>;
      })}
    </details>)}
    {work.canScore ? <ReviewForm id={id} form={work.form} round={work.round} /> : <p>Đã ghi nhận phiếu của bạn.</p>}
  </div>;
}
