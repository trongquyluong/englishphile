import Link from "next/link";
import { listeningCandidates } from "@/lib/diagnostic-v2/pilot/listening-candidates";
import { requirePilotReviewer } from "@/lib/diagnostic-v2/reviewer-access";

export const dynamic = "force-dynamic";

export default async function ListeningReviewPage() {
  await requirePilotReviewer();
  return (
    <main className="grid gap-5">
      <Link href="/admin/diagnostic-v2" className="text-accent underline">Về hàng chờ chấm V2</Link>
      <h1 className="font-serif text-3xl font-semibold">Duyệt cụm đề Nghe</h1>
      <p className="text-sm text-ink-soft">Các cụm đang chờ duyệt nội dung, âm thanh và quyền sử dụng. Kết quả xếp lớp hiện giữ giới hạn của đề đã khóa.</p>
      {listeningCandidates.map(candidate => <article className="surface grid gap-3 rounded-2xl p-5" key={candidate.id}>
        <p className="text-sm font-medium text-accent">Chờ duyệt · {candidate.band}</p>
        <h2 lang="en" className="text-xl font-semibold">{candidate.title}</h2>
        <p className="text-sm">Đoạn trích {candidate.from}–{candidate.to} giây trong bản gốc.</p>
        <audio controls preload="none" aria-label={`Bản thu ${candidate.band}`} src={`/api/admin/diagnostic-v2/listening/${candidate.id}`} />
        <p className="text-sm">Nguồn · <a className="underline" href={candidate.source}>{candidate.credit}</a> · <a className="underline" href={candidate.license}>Quyền sử dụng</a></p>
        {candidate.questions.map(question => <details key={question.prompt} className="rounded-lg border border-line p-3">
          <summary lang="en" className="cursor-pointer font-medium">{question.target} · {question.prompt}</summary>
          <ol lang="en" className="mt-2 grid list-[upper-alpha] gap-1 pl-6">
            {question.choices.map(choice => <li key={choice}>{choice}</li>)}
          </ol>
          <p className="mt-2 text-sm">Đáp án {String.fromCharCode(65 + question.key)} · Mốc bản gốc {question.from}–{question.to} giây</p>
          <p lang="en" className="text-sm text-ink-soft">{question.rationale}</p>
        </details>)}
      </article>)}
    </main>
  );
}
