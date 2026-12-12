"use client";

import { useEffect, useRef, useState } from "react";
import type { MockAnswer, MockAnswers } from "@/lib/timed-mock/paper";
import type { MockState } from "@/lib/timed-mock/service";
import { formatMockPoints, mockListeningCoverageLabel, mockQuestionCoverageLabel, type MockPracticeCoverage } from "@/lib/timed-mock/paper";
import { MockActive } from "./MockActive";
import { MockResult } from "./MockResult";
import styles from "./mock-desk.module.css";

type Landing = {
  title: string;
  description: string | null;
  excludedListening: boolean;
  originalPoints?: number;
  max: number;
  practice?: MockPracticeCoverage;
  durationMinutes: number;
  scoreScale: number;
  sourceName: string | null;
  sections: Array<{ id: string; title: string }>;
};
type Props = { slug: string; landing: Landing; initial: MockState | null; retry?: boolean };
type Operation = "start" | "save" | "read" | "submit" | "grade";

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

export function MockRoom({ slug, landing, initial, retry }: Props) {
  const [state, setState] = useState(initial);
  const [answers, setAnswers] = useState<MockAnswers>(initial?.answers ?? {});

  const [seconds, setSeconds] = useState(() => initial ? Math.max(0, Math.ceil((Date.parse(initial.deadline) - Date.parse(initial.serverTime)) / 1000)) : 0);
  const [error, setError] = useState("");
  const [focusWarning, setFocusWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [hasConflict, setHasConflict] = useState(false);
  const [offline, setOffline] = useState(false);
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
      setOffline(false);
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
        url.searchParams.delete("mode");
        url.searchParams.set("attempt", next.id);
        window.history.replaceState(null, "", url);
      }
      if (next.submittedAt && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      return true;
    }).catch(() => {
      setOffline(true);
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
    const network = requestAnimationFrame(() => { if (!navigator.onLine) setOffline(true); });
    const onFocusChange = () => {
      if (document.visibilityState === "hidden" || !document.fullscreenElement) {
        setFocusWarning("Bạn vừa rời màn hình làm bài. Đồng hồ vẫn chạy.");
        void flush();
      }
    };
    const onOffline = () => setOffline(true);
    const onOnline = async () => {
      setOffline(false);
      await requestInFlight.current;
      if (tick() > 0) await flush();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      if (Object.keys(queue.current).length) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onFocusChange);
    document.addEventListener("fullscreenchange", onFocusChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(clock);
      cancelAnimationFrame(network);
      document.removeEventListener("visibilitychange", onFocusChange);
      document.removeEventListener("fullscreenchange", onFocusChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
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
    setBusy(true);
    try {
      if (operation === "submit") {
        while (Object.keys(queue.current).length) {
          if (!await flush()) return;
        }
      }
      const completed = await send(operation);
      if (completed && operation === "submit" && latest.current?.result?.pending === "waiting") await send("grade");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const result = state?.result;
  const errorMessage = error ? <p role="alert" className={`${styles.message} bg-danger-soft text-sm text-danger`}>
    {error}
    {hasConflict ? <button type="button" className={`${styles.secondary} ml-2`} onClick={() => window.location.reload()}>Tải lại bài</button> : null}
    {active && !hasConflict && !offline && !saved && seconds > 0
      ? <button type="button" className={`${styles.secondary} ml-2`} onClick={() => void flush()}>Thử lưu lại</button> : null}
  </p> : null;

  return <div ref={room} data-mock-room={active ? "active" : undefined} className="min-w-0 bg-background text-foreground">
    {active && state ? <MockActive key={state.id} attemptId={state.id} title={state.title} scoreScale={state.scoreScale}
      practice={state.practice} sections={state.sections} answers={answers} seconds={seconds} hiddenListening={state.hiddenListening}
      busy={busy} saved={saved} offline={offline} onEdit={edit} onNavigate={() => void flush()}
      onFullscreen={() => void enterFullscreen()} onSubmit={() => void act("submit")}
      message={<>{errorMessage}{focusWarning ? <p role="status" className="mt-2 text-xs text-ink-soft">{focusWarning}</p> : null}</>} />
      : <div className="mx-auto grid max-w-5xl gap-4">
        <header className="rounded-xl border border-line bg-panel p-4 sm:p-5">
          <h1 className="text-xl font-semibold sm:text-2xl">{landing.title}</h1>
          {!state ? <p className="mt-2 text-sm text-ink-soft">
            {landing.practice
              ? `${landing.durationMinutes} phút · ${mockQuestionCoverageLabel(landing.practice)}`
              : `${landing.excludedListening ? "Lược phần Nghe · " : ""}${landing.durationMinutes} phút · tối đa ${formatMockPoints(landing.max, landing.scoreScale)} điểm${landing.originalPoints ? " · đề gốc /" + landing.originalPoints : ""}`}
          </p> : null}
        </header>
        {errorMessage}
        {result && state ? <MockResult result={result} writing={state.writing} grading={state.grading} scoreScale={state.scoreScale} excludedListening={state.excludedListening} durationMinutes={state.durationMinutes} practice={state.practice} originalPoints={state.originalPoints ?? landing.originalPoints}
          href={`/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(state.id)}`}
          busy={busy} onGrade={() => void act("grade")} onRefresh={() => void send("read")} onStart={() => void act("start")} /> :
          <section className="grid gap-4 rounded-xl border border-line bg-panel p-4 sm:p-6">
            {landing.description ? <p>{landing.description}</p> : null}
            <ul className="grid list-disc gap-2 pl-5 text-sm sm:grid-cols-2">{landing.sections.map(item => <li key={item.id}>{item.title}</li>)}</ul>
            {landing.practice ? <div className="text-sm text-ink-soft">
              <p>{mockListeningCoverageLabel(landing.practice)}</p>
              {"practiceScoring" in landing.practice && landing.practice.practiceScoring ? <>
                <p>{landing.practice.practiceScoring.scopeNote}</p>
                <p>{landing.practice.practiceScoring.basis}</p>
              </> : null}
              {"omissions" in landing.practice && landing.practice.omissions?.map(part => (
                <p key={part.title}>{part.title} · Lược {part.points.toLocaleString("vi-VN")} điểm · {part.reason}</p>
              ))}
              {"practiceScoring" in landing.practice && landing.practice.practiceScoring ? null : <p>{"omissions" in landing.practice ? "Điểm tính theo trọng số từng phần trong bản luyện."
                : landing.practice.hasNoListening
                  ? "Điểm tính theo từng phần của đề. Câu viết lại được đối chiếu với các đáp án đã duyệt."
                  : "Điểm luyện tính theo số câu đúng trên số câu được chấm."}</p>}
            </div> : null}
            <p className="text-sm text-ink-soft">Đồng hồ chạy từ lúc bắt đầu. Khi hết giờ, hệ thống chốt các câu đã lưu.
              {landing.practice ? null : " Điểm bài viết do AI chấm theo barem thi thử."}</p>
            {landing.sourceName ? <p className="text-sm text-ink-soft">Nguồn đề · {landing.sourceName}</p> : null}
            <button type="button" className={`${styles.primary} justify-self-start`} disabled={busy} onClick={() => void act("start")}>{retry ? "Bắt đầu lượt mới" : "Bắt đầu thi thử"}</button>
          </section>}
      </div>}
  </div>;
}
