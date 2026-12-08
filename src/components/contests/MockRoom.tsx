"use client";

import { useEffect, useRef, useState } from "react";
import { categoryLabels, type LearnerPaper, type MockAnswer, type MockAnswers } from "@/lib/timed-mock/paper";
import type { PendingReason } from "@/lib/timed-mock/scoring";
import type { MockState } from "@/lib/timed-mock/service";

type Landing = { title: string; description: string | null; excludedListening: boolean; max: number; sourceName: string | null;
  sections: Array<{ id: string; title: string }> };
type Props = { slug: string; landing: Landing; initial: MockState | null };
type Operation = "start" | "save" | "read" | "submit" | "grade";
const pendingNotes: Record<PendingReason, string> = {
  waiting: "Bài viết đã được lưu và đang chờ gửi chấm.",
  provider: "Dịch vụ chấm tạm thời gián đoạn. Bài viết đã được lưu.",
  quota: "Đã hết lượt chấm khả dụng. Bạn có thể thử lại sau.",
  unconfigured: "Dịch vụ chấm hiện chưa mở. Bài viết đã được lưu.",
  selection: "Bài tự luận có nội dung nhưng thiếu lựa chọn đề.",
};

function Question({ question, value, onChange }: {
  question: LearnerPaper[number]["questions"][number];
  value?: MockAnswer;
  onChange: (value: MockAnswer) => void;
}) {
  if (question.type === "choice") return <div className="grid gap-2">
    {question.choices.map(choice => <label key={choice.id} className="flex min-h-11 items-center gap-3 rounded-xl bg-panel-muted px-3">
      <input type="radio" name={question.id} value={choice.id} checked={value === choice.id} onChange={() => onChange(choice.id)} />
      <span>{choice.text}</span>
    </label>)}
  </div>;
  if (question.type === "correction") {
    const correction = typeof value === "object" && "mistake" in value ? value : { mistake: "", correction: "", line: "" };
    return <div className="grid gap-3 sm:grid-cols-3">
      {question.requireLine ? <label className="grid gap-1">Dòng
        <input className="field p-2" inputMode="numeric" maxLength={3} value={correction.line}
          onChange={event => onChange({ ...correction, line: event.target.value.replace(/\D/g, "") })} />
      </label> : null}
      <label className="grid gap-1">Lỗi
        <input className="field p-2" maxLength={500} value={correction.mistake} onChange={event => onChange({ ...correction, mistake: event.target.value })} />
      </label>
      <label className="grid gap-1">Cách sửa
        <input className="field p-2" maxLength={500} value={correction.correction} onChange={event => onChange({ ...correction, correction: event.target.value })} />
      </label>
    </div>;
  }
  if (question.type === "writing") {
    const writing = typeof value === "object" && "text" in value ? value : { text: "", choice: "" };
    const selected = question.choices.find(choice => choice.id === writing.choice);
    return <div className="grid gap-3">
      {question.choices.map(choice => <label key={choice.id} className="flex items-start gap-3 rounded-xl bg-panel-muted p-3">
        <input className="mt-1.5" type="radio" name={question.id} checked={selected?.id === choice.id}
          onChange={() => onChange({ ...writing, choice: choice.id })} />
        <span className="whitespace-pre-line">{choice.prompt}<span className="mt-2 block text-sm text-ink-soft">{choice.instructions}</span></span>
      </label>)}
      <label className="grid gap-1">Bài viết
        <textarea className="field min-h-52 p-3" value={writing.text} maxLength={8000}
          disabled={Boolean(question.choices.length && !selected)}
          onChange={event => onChange({ ...writing, text: event.target.value })} />
      </label>
      <p className="text-sm text-ink-soft">{writing.text.trim().split(/\s+/).filter(Boolean).length} từ</p>
    </div>;
  }
  return <label className="grid gap-1">
    {question.wordLimit ? `Trả lời tối đa ${question.wordLimit} từ` : "Câu trả lời"}
    <input className="field min-h-11 px-3" maxLength={500} value={typeof value === "string" ? value : ""} onChange={event => onChange(event.target.value)} />
  </label>;
}

function formatTime(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
}

function monotonicTime() {
  return performance.now();
}

function queuedSaveBatch(queue: MockAnswers): MockAnswers {
  const encoder = new TextEncoder();
  const batch: MockAnswers = {};
  let bytes = 0;
  for (const [id, answer] of Object.entries(queue).slice(0, 50)) {
    bytes += encoder.encode(JSON.stringify({ [id]: answer })).byteLength;
    if (bytes > 80_000) break;
    batch[id] = answer;
  }
  return batch;
}

export function MockRoom({ slug, landing, initial }: Props) {
  const [state, setState] = useState(initial);
  const [answers, setAnswers] = useState<MockAnswers>(initial?.answers ?? {});
  const [sectionIndex, setSectionIndex] = useState(0);
  const [seconds, setSeconds] = useState(() => initial ? Math.max(0, Math.ceil((Date.parse(initial.deadline) - Date.parse(initial.serverTime)) / 1000)) : 0);
  const [error, setError] = useState("");
  const [focusWarning, setFocusWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [hasConflict, setHasConflict] = useState(false);
  const [entered, setEntered] = useState(Boolean(initial && !initial.submittedAt));
  const room = useRef<HTMLDivElement>(null);
  const latest = useRef(initial);
  const queue = useRef<MockAnswers>({});
  const requestInFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflict = useRef(false);
  const active = Boolean(state && !state.submittedAt);

  async function enterFullscreen() {
    try {
      if (!room.current?.requestFullscreen) throw new Error();
      await room.current.requestFullscreen();
      setFocusWarning("");
    } catch {
      setFocusWarning("Đang dùng chế độ tập trung. Thiết bị hoặc trình duyệt chưa vào được toàn màn hình.");
    }
  }

  function send(operation: Operation): Promise<boolean> {
    const current = latest.current;
    const changes = operation === "save" ? queuedSaveBatch(queue.current) : undefined;
    const req = fetch(`/api/contests/mock/${encodeURIComponent(slug)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operation, attempt: current?.id, revision: current?.revision, changes }),
      keepalive: operation === "save" && JSON.stringify(changes).length < 12000,
    });
    return req.then(async response => {
      const data: { state?: MockState; error?: string } = await response.json();
      if (!response.ok || !data.state) {
        if (response.status === 409) {
          conflict.current = true;
          setHasConflict(true);
        }
        setError(data.error ?? "Chưa thể lưu. Hãy thử lại.");
        return false;
      }
      const next = data.state;
      latest.current = next;
      setState(next);
      setSeconds(Math.max(0, Math.ceil((Date.parse(next.deadline) - Date.parse(next.serverTime)) / 1000)));
      if (changes) for (const [id, answer] of Object.entries(changes)) {
        if (queue.current[id] === answer) delete queue.current[id];
      }
      if (next.submittedAt || operation === "start") queue.current = {};
      setAnswers({ ...next.answers, ...queue.current });
      setSaved(!Object.keys(queue.current).length);
      setError("");
      if (operation === "start") {
        const url = new URL(window.location.href);
        url.searchParams.set("attempt", next.id);
        window.history.replaceState(null, "", url);
      }
      if (next.submittedAt && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      return true;
    }).catch(() => {
      setError("Mất kết nối. Câu chưa lưu sẽ được gửi khi có mạng nếu vẫn còn giờ.");
      return false;
    });
  }

  function flush(): Promise<boolean> {
    if (requestInFlight.current) return requestInFlight.current;
    if (conflict.current) return Promise.resolve(false);
    if (!Object.keys(queue.current).length) return Promise.resolve(true);
    requestInFlight.current = send("save").then(ok => {
      requestInFlight.current = null;
      if (ok && Object.keys(queue.current).length) return flush();
      return ok;
    });
    return requestInFlight.current;
  }

  function edit(id: string, answer: MockAnswer) {
    queue.current[id] = answer;
    setAnswers(previous => ({ ...previous, [id]: answer }));
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 450);
  }

  useEffect(() => {
    if (!active || !state) return;
    const remaining = Date.parse(state.deadline) - Date.parse(state.serverTime);
    const receivedAt = monotonicTime();
    const tick = () => {
      const next = Math.max(0, Math.ceil((remaining - (monotonicTime() - receivedAt)) / 1000));
      setSeconds(next);
      return next;
    };
    const clock = setInterval(tick, 250);
    const onFocusChange = () => {
      if (document.visibilityState === "hidden" || !document.fullscreenElement) {
        setFocusWarning("Bạn vừa rời màn hình làm bài. Đồng hồ vẫn chạy.");
        void flush();
      }
    };
    const onOnline = () => { if (tick() > 0) void flush(); };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (Object.keys(queue.current).length) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onFocusChange);
    document.addEventListener("fullscreenchange", onFocusChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(clock);
      document.removeEventListener("visibilitychange", onFocusChange);
      document.removeEventListener("fullscreenchange", onFocusChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onUnload);
    };
    // Network callbacks use refs for the latest state and the pending edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state?.deadline, state?.serverTime, slug]);

  useEffect(() => {
    if (!active || seconds !== 0) return;
    const sync = async () => {
      await requestInFlight.current;
      await send("read");
    };
    void sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seconds, slug]);

  async function act(operation: "start" | "submit" | "grade") {
    if (operation === "submit" && !window.confirm("Bạn có muốn nộp và kết thúc lượt thi thử này?")) return;
    if (operation === "start") {
      setEntered(true);
      void enterFullscreen();
    }
    setBusy(true);
    try {
      if (operation === "submit") {
        while (Object.keys(queue.current).length) {
          if (!await flush()) return;
        }
      }
      const completed = await send(operation);
      if (!completed && operation === "start") setEntered(false);
      if (completed && operation === "submit" && latest.current?.result?.pending === "waiting") await send("grade");
    } finally {
      setBusy(false);
    }
  }

  const result = state?.result;
  const section = state?.sections[sectionIndex] ?? state?.sections[0];
  return <div ref={room} data-mock-room={active || entered && !result ? "active" : undefined}
    className="min-w-0 bg-background text-foreground">
    <div className="mx-auto grid max-w-5xl gap-5">
      <header className="surface rounded-2xl p-5">
        <p className="text-sm font-semibold text-accent">Thi thử tự do</p>
        <h1 className="mt-2 text-2xl font-semibold">{landing.title}{landing.excludedListening ? " · Lược phần Nghe" : ""}</h1>
        {!active ? <p className="mt-2 text-sm text-ink-soft">150 phút mỗi lượt · {landing.max} điểm</p> : null}
      </header>
      {error ? <p role="alert" className="rounded-xl bg-danger-soft p-3 text-danger">{error}
        {hasConflict ? <button className="btn btn-secondary ml-3" onClick={() => window.location.reload()}>Tải lại bài</button> : null}
      </p> : null}
      {!active && !result ? <section className="surface grid gap-3 rounded-2xl p-5">
        <p>{landing.description}</p>
        {landing.excludedListening ? <p>Đề này lược toàn bộ ba phần Nghe. Tổng điểm thực là {landing.max} điểm.</p> : null}
        <ul className="list-disc pl-5">{landing.sections.map(item => <li key={item.id}>{item.title}</li>)}</ul>
        <p>Đồng hồ chạy từ lúc bắt đầu. Khi hết giờ, hệ thống chốt các câu đã lưu. Điểm bài viết do AI chấm theo barem thi thử.</p>
        {landing.sourceName ? <p className="text-sm text-ink-soft">Nguồn đề · {landing.sourceName}</p> : null}
        <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={() => void act("start")}>Bắt đầu thi thử</button>
      </section> : null}
      {active && state && section ? <>
        <div className="sticky top-0 z-20 grid gap-2 rounded-2xl border border-line bg-panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span role="timer" aria-label="Thời gian còn lại" className="text-xl font-semibold tabular-nums">{formatTime(seconds)}</span>
            <p role="status" className="text-sm text-ink-soft">{seconds === 0 ? "Đã hết giờ. Đang kiểm tra bài đã lưu." : saved ? "Đã lưu" : "Đang chờ lưu"}</p>
            <button type="button" className="btn btn-secondary" onClick={() => void enterFullscreen()}>Vào toàn màn hình</button>
            <button type="button" disabled={busy || seconds === 0} className="btn btn-primary" onClick={() => void act("submit")}>Nộp bài</button>
          </div>
          {focusWarning ? <p role="status" className="text-sm text-ink-soft">{focusWarning}</p> : null}
          <nav aria-label="Phần thi" className="flex flex-wrap gap-2">
            {state.sections.map((item, index) => <button type="button" key={item.id}
              className={item.id === section.id ? "btn btn-primary" : "btn btn-secondary"} aria-pressed={item.id === section.id}
              onClick={() => { setSectionIndex(index); void flush(); }}>{item.title}</button>)}
          </nav>
        </div>
        {state.hiddenListening ? <p role="status">Phần Nghe đang tạm tắt.</p> : null}
        <section className="surface grid gap-4 rounded-2xl p-5">
          <h2 className="text-xl font-semibold">{section.title}</h2>
          <p className="whitespace-pre-line">{section.instructions}</p>
          {section.audio ? <audio aria-label={section.title} controls preload="metadata" src={section.audio} className="w-full" /> : null}
          {section.passage ? <div className="whitespace-pre-line leading-8">{section.passage}</div> : null}
          {section.questions.map(question => <fieldset key={question.id} disabled={busy || seconds === 0} className="grid min-w-0 gap-3 rounded-xl border border-line p-3">
            <legend className="max-w-full whitespace-pre-line px-2 font-semibold">{question.prompt}</legend>
            <Question question={question} value={answers[question.id]} onChange={answer => edit(question.id, answer)} />
          </fieldset>)}
        </section>
      </> : null}
      {result ? <section className="surface grid gap-3 rounded-2xl p-5">
        <h2 className="text-xl font-semibold">Kết quả thi thử</h2>
        <p>{result.total === null ? "Đang chờ tổng điểm" : `Tổng điểm ${result.total}/${result.max}`}</p>
        <ul className="grid gap-2">{result.sections.map(item => <li key={item.category}>
          {categoryLabels[item.category]} · {item.points}/{item.max}{item.category === "WRITING" && result.pending ? " (điểm đã có)" : ""}
        </li>)}</ul>
        {result.pending ? <div className="grid gap-2">
          <p className="font-semibold">Chờ chấm Writing</p>
          <p>{pendingNotes[result.pending]}</p>
          {result.pending !== "selection" ? <button className="btn btn-primary justify-self-start" disabled={busy} onClick={() => void act("grade")}>
            {busy ? "Đang chấm…" : "Chấm Writing"}
          </button> : null}
        </div> : null}
        {result.writing.map(grade => <div className="rounded-xl bg-panel-muted p-3" key={grade.id}>
          <p className="font-semibold">Điểm chấm AI · {grade.criteria.reduce((max, item) => max + item.max, 0) === 20 ? "Lá thư" : "Bài tự luận"}</p>
          {grade.criteria.map(item => <p key={item.id}>{item.label} · {item.score}/{item.max}</p>)}
        </div>)}
        <button className="btn btn-secondary justify-self-start" disabled={busy} onClick={() => void act("start")}>Bắt đầu thi thử</button>
      </section> : null}
    </div>
  </div>;
}
