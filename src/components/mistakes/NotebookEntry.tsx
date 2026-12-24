"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MockPrompt } from "@/components/contests/MockDesk";
import { QuestionExplanationPanel } from "@/components/exam/QuestionExplanationPanel";
import { mistakeCategoryLabels, mistakeStatusLabels, mistakeTagLabels, type MistakeEdit } from "@/lib/mistakes/contracts";
import type { Notebook } from "@/lib/mistakes/store.server";

const dates = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export function NotebookEntry({ item }: { item: Notebook["entries"][number] }) {
  const router = useRouter();
  const [note, setNote] = useState(item.userNote ?? "");
  const [savedNote, setSavedNote] = useState(item.userNote ?? "");
  const [tag, setTag] = useState(item.errorTag);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; failure: boolean }>();
  const sending = useRef(false);

  async function update(change: MistakeEdit) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/mistakes/" + encodeURIComponent(item.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Chưa thể lưu thay đổi. Hãy thử lại.");
      }
      if (change.errorTag) setTag(change.errorTag);
      if (change.userNote !== undefined) setSavedNote(change.userNote ?? "");
      setFeedback({ text: "Đã lưu thay đổi.", failure: false });
      if (change.status) router.refresh();
    } catch (error) {
      setFeedback({ text: error instanceof TypeError ? "Hãy kiểm tra kết nối rồi thử lưu lại." : (error as Error).message, failure: true });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const category = mistakeCategoryLabels[item.category as keyof typeof mistakeCategoryLabels];
  const status = mistakeStatusLabels[item.status as keyof typeof mistakeStatusLabels];

  return <article className="grid min-w-0 gap-3 rounded-xl border border-line bg-panel p-4 sm:p-5">
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-ink-soft">
      <span className="font-semibold">{[category, item.level !== "OTHER" ? item.level : ""].filter(Boolean).join(" · ")}</span>
      <span className="tabular-nums">Sai {item.wrongCount}&nbsp;lần</span>
      <span>{status}</span>
      {item.status === "ACTIVE" ? <time dateTime={item.nextReviewAt}>Ôn từ {dates.format(new Date(item.nextReviewAt))}</time> : null}
    </div>
    {item.question ? <h2 lang="en" className="text-wrap-pretty text-base font-semibold leading-relaxed wrap-anywhere">
      <MockPrompt text={item.question.prompt} />
    </h2> : <h2 className="text-base font-semibold">Ngữ liệu của câu này hiện chưa khả dụng.</h2>}
    {item.question?.context ? <p className="text-sm leading-relaxed text-ink-soft wrap-anywhere" lang="en"><MockPrompt text={item.question.context} /></p> : null}
    {item.question?.gap ? <p className="text-sm wrap-anywhere" lang="en">{item.question.gap.prefix} _____ {item.question.gap.suffix}</p> : null}
    {item.question?.choices ? <ul lang="en" className="grid gap-x-4 gap-y-1 text-sm wrap-anywhere sm:grid-cols-2">
      {item.question.choices.map(({ id, text }) => <li key={id}><strong>{id.toUpperCase()}.</strong> <MockPrompt text={text} /></li>)}
    </ul> : null}
    {item.answer ? <details className="rounded-lg bg-panel-muted px-3">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent-strong">Đáp án</summary>
      <div className="space-y-1 pb-3 text-sm leading-relaxed wrap-anywhere">
        <p><strong>Đáp án:</strong> <span lang="en">{item.answer.type === "choice"
          ? item.answer.choices.map(({ id, text }) => id.toUpperCase() + ". " + text).join(" / ")
          : item.answer.variants.join(" / ")}</span></p>
        {item.lastUserAnswer ? <p><strong>Lần gần nhất:</strong> <span lang="en">{item.lastUserAnswer}</span></p> : null}
      </div>
    </details> : null}
    <div className="grid items-end gap-3 sm:grid-cols-[minmax(9rem,1fr)_minmax(0,2fr)]">
      <label className="grid gap-1 text-sm font-semibold">
        Nhãn lỗi
        <select className="field min-h-11 px-2" value={tag} disabled={busy}
          onChange={event => void update({ errorTag: event.target.value as MistakeEdit["errorTag"] })}>
          {Object.entries(mistakeTagLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <form className="flex min-w-0 flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        void update({ userNote: note });
      }}>
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
          Ghi chú
          <input className="field min-h-11 px-3" value={note} maxLength={500} onChange={event => setNote(event.target.value)} />
        </label>
        <button className="btn btn-secondary min-h-11" type="submit" disabled={busy || note.trim() === savedNote}>Lưu ghi chú</button>
      </form>
    </div>
    {feedback ? <p role={feedback.failure ? "alert" : "status"} className={feedback.failure ? "text-sm text-danger" : "text-sm text-ink-soft"}>{feedback.text}</p> : null}
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {item.status !== "MASTERED" ? <button type="button" className="btn btn-ghost" disabled={busy}
        onClick={() => void update({ status: "MASTERED" })}>Đánh dấu đã làm chủ</button> : null}
      {item.status !== "ACTIVE" ? <button type="button" className="btn btn-ghost" disabled={busy}
        onClick={() => void update({ status: "ACTIVE" })}>Đưa vào lượt ôn</button> : null}
      {item.status !== "ARCHIVED" ? <button type="button" className="btn btn-ghost" disabled={busy}
        onClick={() => void update({ status: "ARCHIVED" })}>Lưu trữ câu</button> : null}
    </div>
    {item.hasExplanation ? <QuestionExplanationPanel access={{ kind: "mistake" }} questionId={item.id}
      signInNext="/mistakes" label="Xem giải thích AI đã lưu" /> : null}
  </article>;
}
