"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bands, bandLevels, type Answers, type Band, type Skill } from "@/lib/diagnostic-v2/types";
import { recordingBase, type LearnerView } from "@/lib/diagnostic-v2/view";
import { requestError, sendPilot } from "./client-request";
import { ListeningPlay } from "./ListeningPlay";
import { Recorder } from "./Recorder";

const endpoint = "/api/diagnostic-v2";

export function StartSkill({ skill }: { skill: Skill }) {
  const router = useRouter();
  const [band, setBand] = useState<Band>("MID");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const productive = skill === "WRITING" || skill === "SPEAKING";

  async function start() {
    setBusy(true);
    setError("");
    try { await sendPilot(endpoint, { operation: "start", skill, ...(productive ? { band } : {}) }); router.refresh(); }
    catch (reason) { setError(requestError(reason)); setBusy(false); }
  }
  return <section className="surface grid gap-4 rounded-2xl p-5">
    {productive ? <fieldset className="grid gap-2" disabled={busy}>
      <legend className="mb-2 font-semibold">Chọn tuyến bạn muốn thử</legend>
      <p className="text-sm text-ink-soft">A1–A2 cho tình huống quen thuộc, B1–B2 cho giải thích và nêu ý kiến, C1–C2 cho lập luận phức tạp. Kết quả dựa trên bài làm trong tuyến bạn chọn.</p>
      {bands.map(value => <label className="flex gap-2" key={value}>
        <input type="radio" name="band" checked={band === value} onChange={() => setBand(value)} />{bandLevels[value].join("–")}
      </label>)}
    </fieldset> : null}
    <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={start}>
      {busy ? "Đang mở đề…" : "Bắt đầu phần tính điểm"}
    </button>
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
  </section>;
}

export function LearnerControls({ view }: { view: LearnerView }) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [answers, setAnswers] = useState<Answers>(view.answers ?? {});
  const [audioIssues, setAudioIssues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const request = useRef<{ signature: string; mutationId: string } | undefined>(undefined);
  const editable = view.status === "IN_PROGRESS" || view.status === "RECORD_AGAIN";
  const disabled = busy || refreshing;
  const completed = view.status === "ESTIMATE" || view.status === "INSUFFICIENT";
  const isSpeaking = view.skill === "SPEAKING";

  async function update(operation: "save" | "submit" | "skip" | "resume" | "delete-recordings") {
    setBusy(true);
    setFeedback("");
    const values = view.stage ? Object.fromEntries(view.stage.sources.flatMap(source => source.questions)
      .filter(question => answers[question.id] !== undefined).map(question => [question.id, answers[question.id]])) : answers;
    const payload = { operation, id: view.id, revision: view.revision,
      ...((operation === "save" || operation === "submit") ? { answers: values } : {}) };
    const signature = JSON.stringify(payload);
    const mutationId = request.current?.signature === signature ? request.current.mutationId : crypto.randomUUID();
    request.current = { signature, mutationId };
    try {
      await sendPilot(endpoint, { ...payload, mutationId });
      request.current = undefined;
      setFeedback(operation === "save" ? "Đã lưu. Bạn có thể quay lại làm tiếp." : "");
      refresh(() => router.refresh());
    } catch (reason) { setFeedback(requestError(reason)); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-5">
    {view.stage ? <fieldset className="grid min-w-0 gap-5" disabled={disabled}>
      <legend className="mb-3 text-xl font-semibold">{view.stage.number === 1 ? "Chặng định tuyến" : view.stage.number === 2 ? "Chặng theo tuyến" : "Chặng xác nhận"}</legend>
      {view.stage.sources.map((source, index) => <section className="surface grid min-w-0 gap-4 rounded-2xl p-5" key={source.id}>
        <h3 className="font-semibold">{source.hasAudio ? "Bản ghi" : "Văn bản"} {index + 1}</h3>
        {source.text ? <p className="whitespace-pre-line text-base leading-8" lang="en">{source.text}</p> : null}
        {source.hasAudio ? <ListeningPlay id={view.id} sourceId={source.id} remaining={view.stage!.maxPlays - source.plays}
          onAudioError={() => setAudioIssues(values => [...new Set([...values, source.id])])}
          onAudioReady={() => setAudioIssues(values => values.filter(id => id !== source.id))} /> : null}
        {source.questions.map(question => <fieldset className="grid min-w-0 gap-2" key={question.id} lang="en">
          <legend className="mb-2 font-medium">{question.prompt}</legend>
          {question.options.map((option, optionIndex) => <label className="flex gap-2 rounded-md border border-line p-2" key={option}>
            <input type="radio" name={question.id} checked={answers[question.id] === String(optionIndex)}
              onChange={() => setAnswers(previous => ({ ...previous, [question.id]: String(optionIndex) }))} />{option}
          </label>)}
        </fieldset>)}
      </section>)}
    </fieldset> : null}

    {view.status !== "SKIPPED" ? view.tasks?.map((task, index) => {
      const saved = view.recordings.find(recording => recording.taskId === task.id);
      return <section key={task.id} className="surface grid gap-3 rounded-2xl p-5">
        <p className="text-sm text-ink-soft">Nhiệm vụ {index + 1}</p>
        <h2 lang="en" className="text-xl font-semibold">{task.title}</h2>
        <p lang="en" className="leading-7">{task.prompt}</p>
        {isSpeaking ? <>
          {saved ? <div className="grid gap-1">
            <p className="text-sm text-ink-soft">Bản đã lưu · tự hết hạn ngày {saved.expiresAt.slice(0, 10)}</p>
            <audio aria-label={`Nghe bản ghi nhiệm vụ ${index + 1}`} controls preload="none" className="max-w-full"
              src={`${recordingBase(view.id, task.id)}?revision=${view.revision}`} />
          </div> : null}
          {editable ? <Recorder task={{ attemptId: view.id, taskId: task.id, revision: view.revision, saved: !!saved }}
            disabled={disabled} onSaved={() => refresh(() => router.refresh())} /> : null}
        </> : editable ? <label className="grid gap-1">
          Bài viết của bạn
          <textarea lang="en" rows={8} maxLength={8000} className="rounded-lg border border-line bg-paper p-3" disabled={disabled}
            value={answers[task.id] ?? ""} onChange={event => setAnswers(previous => ({ ...previous, [task.id]: event.target.value }))} />
        </label> : <p className="whitespace-pre-wrap break-words" lang="en">{view.answers?.[task.id]}</p>}
      </section>;
    }) : null}

    <div className="flex flex-wrap gap-3">
      {editable && !isSpeaking ? <button className="btn btn-secondary" type="button" disabled={disabled} onClick={() => update("save")}>Lưu để làm sau</button> : null}
      {editable ? <button className="btn btn-primary" type="button"
        disabled={disabled || !!audioIssues.length || (isSpeaking && view.recordings.length !== view.tasks?.length)}
        onClick={() => update("submit")}>{view.stage ? "Nộp chặng này" : "Gửi chấm"}</button> : null}
      {editable ? <button className="btn btn-secondary" type="button" disabled={disabled} onClick={() => update("skip")}>Bỏ qua kỹ năng này</button> : null}
      {view.status === "SKIPPED" ? <button className="btn btn-primary" type="button" disabled={disabled} onClick={() => update("resume")}>Làm tiếp kỹ năng này</button> : null}
      {isSpeaking && view.recordings.length ? <button className="btn btn-secondary" type="button" disabled={disabled} onClick={() => {
        if (window.confirm("Xóa ngay tất cả bản ghi của lượt này?")) void update("delete-recordings");
      }}>Xóa bản ghi đã lưu</button> : null}
    </div>
    {feedback ? <p role="status" className="text-sm text-ink-soft">{feedback}</p> : null}

    {completed ? view.review?.map(source => <details className="surface rounded-xl p-4" key={source.id}>
      <summary className="cursor-pointer font-medium">Đối chiếu {source.transcript ? "bản ghi" : "đáp án"}</summary>
      {source.transcript ? <div className="mt-3">
        <p className="text-sm">Nguồn · <a className="underline" href={source.source}>{source.credit}</a> · <a className="underline" href={source.license}>Điều khoản sử dụng</a></p>
        <p lang="en" className="mt-2 whitespace-pre-line text-sm leading-6">{source.transcript}</p>
      </div> : null}
      <ul className="mt-3 grid gap-3">
        {source.answers.map(answer => <li key={answer.id}>
          <p lang="en" className="font-medium">{answer.prompt}</p>
          <p className="text-sm">{answer.correct ? "Bạn trả lời đúng." : "Bạn trả lời sai."} Đáp án · <span lang="en">{answer.answer}</span></p>
          <p lang="en" className="text-sm text-ink-soft">{answer.rationale}</p>
        </li>)}
      </ul>
    </details>) : null}
  </div>;
}
