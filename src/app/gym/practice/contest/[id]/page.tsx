import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContestPracticeForm } from "@/components/gym/ContestPracticeForm";
import { getCurrentUser } from "@/lib/auth/session";
import { formatPracticeScore } from "@/lib/gym/catalog";
import { getContestPracticeHistory } from "@/lib/gym/contest-practice-history.server";
import { contestPracticeQuestionId, toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { savedMistakeQuestionIds } from "@/lib/mistakes/store.server";
import { getContestPractice } from "@/lib/gym/contest-projection.server";
import { deriveWritingDraftKey } from "@/lib/security/writing-draft-key";
import { submitContestPractice } from "./actions";

export const metadata: Metadata = { title: "Làm bài luyện Gym", robots: { index: false, follow: false } };

const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default async function ContestPracticePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ submission?: string; history?: string; from?: string }>;
}) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const entry = await getContestPractice(id);
  if (!entry) notFound();
  const practice = toLearnerContestPractice(entry);
  const historyPage = typeof query.history === "string" && /^[1-9]\d{0,3}$/.test(query.history) ? Number(query.history) : 1;
  const submission = typeof query.submission === "string" ? query.submission : undefined;
  const history = user ? await getContestPracticeHistory(user.id, entry, submission, historyPage) : null;
  const saved = user && history?.review?.grade ? new Set(await savedMistakeQuestionIds(user.id, entry.paperSlug, entry.sectionId)) : null;
  const savedMistakeIds = saved ? entry.paper.sections[0].questions.flatMap((question, index) =>
    saved.has(question.id) ? [contestPracticeQuestionId(index)] : []) : [];
  const fromWriting = query.from === "writing" && practice.format === "transformation";
  const practiceHref = (values: Record<string, string> = {}) => {
    const search = new URLSearchParams(fromWriting ? { from: "writing", ...values } : values);
    return "/gym/practice/contest/" + practice.id + (search.size ? "?" + search : "");
  };
  const draftKey = "englishphile:gym-projection:" + (user ? deriveWritingDraftKey(user.id, practice.id) : "guest:" + practice.id) + ":" + practice.revision;
  return <ContestPracticeForm key={submission ?? "practice"} practice={practice} fromWriting={fromWriting}
      draftKey={draftKey} practiceHref={practiceHref()} signedIn={Boolean(user)}
      initialGrade={history?.review?.grade}
      savedMistakeIds={savedMistakeIds}
      initialExplanationAccess={history?.review?.grade && submission
        ? { kind: "gym", practiceId: practice.id, attemptId: submission }
        : undefined}
      previousScore={history?.review?.grade ? undefined : history?.review?.summary}
      submit={submitContestPractice.bind(null, practice.id, practice.revision)}
      history={history && (history.attempts.length > 0 || history.page > 1) ? <details id="lich-su" className="relative z-20 shrink-0 border-t border-line bg-panel px-4 py-2">
      <summary className="cursor-pointer text-sm font-semibold text-accent-strong">Lịch sử nộp bài</summary>
      <div className="absolute inset-x-0 bottom-full max-h-64 overflow-y-auto border border-line bg-panel px-4">
      <ul className="ruled-list bg-panel">
        {history.attempts.map(attempt => <li key={attempt.token} className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2">
          {attempt.date ? <time dateTime={attempt.date} className="tabular-nums">{dateFormat.format(new Date(attempt.date))}</time> : null}
          {attempt.score ? <span className="tabular-nums">{formatPracticeScore(attempt.score.score, attempt.score.max)} điểm</span> : null}
          <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline" prefetch={false}
            href={practiceHref({ submission: attempt.token, ...(history.page > 1 ? { history: String(history.page) } : {}) })}>
            Xem lại lượt nộp
          </Link>
        </li>)}
      </ul>
      {history.page > 1 || history.hasNext ? <nav aria-label="Trang lịch sử nộp bài" className="flex flex-wrap items-center gap-3">
        {history.page > 1 ? <Link className="btn btn-secondary" href={practiceHref({ history: String(history.page - 1) }) + "#lich-su"}>Trang trước</Link> : null}
        <span>Trang {history.page}</span>
        {history.hasNext ? <Link className="btn btn-secondary" href={practiceHref({ history: String(history.page + 1) }) + "#lich-su"}>Trang sau</Link> : null}
      </nav> : null}
      </div>
    </details> : null} />;
}
