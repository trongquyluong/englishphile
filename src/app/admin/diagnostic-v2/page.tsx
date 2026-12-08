import Link from "next/link";
import { requirePilotReviewer } from "@/lib/diagnostic-v2/reviewer-access";
import { decisionsAgree } from "@/lib/diagnostic-v2/scoring";
import { reviewQueue } from "@/lib/diagnostic-v2/service";
import { skillLabels, type Outcome } from "@/lib/diagnostic-v2/types";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { userId, slot } = await requirePilotReviewer();
  const rows = (await reviewQueue(userId)).filter(row => {
    if (row.skill === "SPEAKING" && row.recordings.length !== 2) return false;
    const marks = row.reviews.filter(mark => mark.round === row.round);
    if (slot !== "ADJUDICATOR") return !marks.some(mark => mark.slot === slot);
    return marks.length === 2 && !decisionsAgree(marks[0].outcome as unknown as Outcome, marks[1].outcome as unknown as Outcome);
  });
  return <div className="grid gap-4">
    <h1 className="font-serif text-3xl font-semibold">Chấm bài xếp lớp V2</h1>
    <p className="text-sm text-ink-soft">{slot === "ADJUDICATOR" ? "Bài cần phân xử" : "Bài chờ phiếu chấm độc lập"}</p>
    <Link href="/admin/diagnostic-v2/listening" className="justify-self-start text-sm font-semibold text-accent underline">Duyệt cụm đề Nghe</Link>
    {rows.length ? <ul className="grid gap-2">{rows.map(row => <li key={row.id} className="surface flex flex-wrap justify-between gap-3 rounded-xl p-4">
      <span>{skillLabels[row.skill]} · {row.id.slice(-8)}</span>
      <Link href={`/admin/diagnostic-v2/${row.id}`} className="text-sm font-semibold text-accent underline">Mở bài</Link>
    </li>)}</ul> : <p>Hiện chưa có bài trong hàng chờ của bạn.</p>}
  </div>;
}
