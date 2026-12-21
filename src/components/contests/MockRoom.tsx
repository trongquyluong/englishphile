"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authUrl } from "@/lib/auth/return-destination";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { MockAnswer, MockAnswers } from "@/lib/timed-mock/paper";
import type { MockState } from "@/lib/timed-mock/service";
import type { ContestPersonalBest } from "@/lib/mastery/logic";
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
type Props = {
  slug: string;
  landing: Landing;
  initial: MockState | null;
  initialPersonalBest?: ContestPersonalBest | null;
  retry?: boolean;
  canRegrade?: boolean;
};
type Operation = "start" | "save" | "read" | "submit" | "grade" | "regrade";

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

function canApplySnapshot(current: MockState | null, next: MockState) {
  if (!current) return true;
  if (current.id !== next.id || next.revision < current.revision) return false;
  if (current.submittedAt && !next.submittedAt) return false;
  const currentFinal = current.result?.total != null;
  const nextFinal = next.result?.total != null;
  if (currentFinal !== nextFinal) return nextFinal;
  return next.revision > current.revision || Date.parse(next.serverTime) >= Date.parse(current.serverTime);
}

export function MockRoom({ slug, landing, initial, initialPersonalBest, retry, canRegrade }: Props) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [personalBest, setPersonalBest] = useState(initialPersonalBest);
  const [answers, setAnswers] = useState<MockAnswers>(initial?.answers ?? {});

  const [seconds, setSeconds] = useState(() => initial ? Math.max(0, Math.ceil((Date.parse(initial.deadline) - Date.parse(initial.serverTime)) / 1000)) : 0);
  const [error, setError] = useState("");
  const [focusWarning, setFocusWarning] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [hasConflict, setHasConflict] = useState(false);
  const [offline, setOffline] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionBlocked = useRef(false);
  const clockEnd = useRef<{ id: string; end: number } | null>(null);
  const expiryRequest = useRef(false);
  const room = useRef<HTMLDivElement>(null);
  const latest = useRef(initial);
  const queue = useRef<MockAnswers>({});
  const requestInFlight = useRef<Promise<boolean> | null>(null);
  const actionInFlight = useRef(false);
  const resultReadInFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retrySaveAt = useRef(0);
  const conflict = useRef(false);
  const active = Boolean(state && !state.submittedAt);
  const submitted = Boolean(state?.submittedAt);

  function applySnapshot(next: MockState, best: Props["initialPersonalBest"]) {
    latest.current = next;
    setState(next);
    setPersonalBest(best);
    const end = monotonicTime() + Date.parse(next.deadline) - Date.parse(next.serverTime);
    clockEnd.current = { id: next.id, end: clockEnd.current?.id === next.id ? Math.min(clockEnd.current.end, end) : end };
    setSeconds(Math.max(0, Math.ceil((clockEnd.current.end - monotonicTime()) / 1000)));
    if (next.submittedAt) queue.current = {};
    setAnswers({ ...next.answers, ...queue.current });
    setSaved(!Object.keys(queue.current).length);
  }

  const syncInitial = useEffectEvent((next: MockState | null, best: Props["initialPersonalBest"]) => {
    if (next && canApplySnapshot(latest.current, next)) applySnapshot(next, best);
  });

  useEffect(() => {
    syncInitial(initial, initialPersonalBest);
  }, [initial, initialPersonalBest]);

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
      cache: "no-store",
      body: JSON.stringify({ operation, attempt: current?.id, revision: current?.revision, changes }),
      keepalive: operation === "save" && new TextEncoder().encode(JSON.stringify(changes)).length < 60_000,
      signal: AbortSignal.timeout(operation === "grade" || operation === "regrade" ? 245_000 : 10_000),
    });
    return req.then(async response => {
      if (response.status === 401) {
        sessionBlocked.current = true;
        setSessionExpired(true);
        setError("Hãy đăng nhập lại bằng tài khoản đã dùng để mở phòng thi.");
        return false;
      }
      if (response.status === 503 || response.status === 429) {
        setOffline(true);
        retrySaveAt.current = monotonicTime() + 2_000;
        return false;
      }
      setOffline(false);
      const data: { state?: MockState; personalBest?: ContestPersonalBest; error?: string } = await response.json();
      if (!response.ok || !data.state) {
        if (response.status === 409) {
          conflict.current = true;
          setHasConflict(true);
        }
        setError(data.error ?? "Chưa thể lưu. Hãy thử lại.");
        return false;
      }
      const next = data.state;
      retrySaveAt.current = 0;
      if (changes) for (const [id, answer] of Object.entries(changes)) {
        if (queue.current[id] === answer) delete queue.current[id];
      }
      if (operation !== "start" && !canApplySnapshot(latest.current, next)) {
        setSaved(!Object.keys(queue.current).length);
        return true;
      }
      if (operation === "start") queue.current = {};
      applySnapshot(next, data.personalBest);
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
      retrySaveAt.current = monotonicTime() + 2_000;
      setError(latest.current?.submittedAt
        ? "Chưa thể cập nhật kết quả. Hãy thử lại khi có mạng."
        : "Mất kết nối. Câu chưa lưu sẽ được gửi khi có mạng nếu vẫn còn giờ.");
      return false;
    });
  }

  function flush(): Promise<boolean> {
    if (requestInFlight.current) return requestInFlight.current;
    const now = monotonicTime();
    if (conflict.current || sessionBlocked.current || latest.current?.submittedAt ||
      now < retrySaveAt.current || (clockEnd.current && now >= clockEnd.current.end)) return Promise.resolve(false);
    if (!Object.keys(queue.current).length) return Promise.resolve(true);
    requestInFlight.current = send("save").then(ok => {
      requestInFlight.current = null;
      if (ok && Object.keys(queue.current).length) return flush();
      return ok;
    });
    return requestInFlight.current;
  }

  function edit(id: string, answer: MockAnswer) {
    if (sessionBlocked.current || latest.current?.submittedAt || (clockEnd.current && monotonicTime() >= clockEnd.current.end)) return;
    queue.current[id] = answer;
    setAnswers(previous => ({ ...previous, [id]: answer }));
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 90);
  }

  useEffect(() => {
    if (!active || !state) return;
    const remaining = Date.parse(state.deadline) - Date.parse(state.serverTime);
    if (clockEnd.current?.id !== state.id) clockEnd.current = { id: state.id, end: monotonicTime() + remaining };
    const tick = () => {
      const next = Math.max(0, Math.ceil(((clockEnd.current?.end ?? monotonicTime()) - monotonicTime()) / 1000));
      setSeconds(next);
      return next;
    };
    const clock = setInterval(tick, 250);
    const retrySave = setInterval(() => {
      if (retrySaveAt.current && navigator.onLine && Object.keys(queue.current).length) void flush();
    }, 2_000);
    const network = requestAnimationFrame(() => { if (!navigator.onLine) setOffline(true); });
    const onFocusChange = () => {
      const remaining = tick();
      if (remaining > 0 && (document.visibilityState === "hidden" || !document.fullscreenElement)) {
        setFocusWarning("Bạn vừa rời màn hình làm bài. Đồng hồ vẫn chạy.");
        void flush();
      }
    };
    const onOffline = () => setOffline(true);
    const onOnline = async () => {
      setOffline(false);
      retrySaveAt.current = 0;
      await requestInFlight.current;
      if (tick() > 0) await flush();
    };
    const onUnload = () => { if (tick() > 0) void flush(); };
    document.addEventListener("visibilitychange", onFocusChange);
    document.addEventListener("fullscreenchange", onFocusChange);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("pagehide", onUnload);
    return () => {
      clearInterval(clock);
      clearInterval(retrySave);
      cancelAnimationFrame(network);
      document.removeEventListener("visibilitychange", onFocusChange);
      document.removeEventListener("fullscreenchange", onFocusChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("pagehide", onUnload);
    };
    // Network callbacks use refs for the latest state and the pending edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state?.id, state?.deadline, state?.serverTime, slug]);

  useEffect(() => {
    if (!active || seconds !== 0) return;
    const sync = async () => {
      if (sessionBlocked.current || latest.current?.submittedAt || expiryRequest.current) return;
      expiryRequest.current = true;
      try {
        await requestInFlight.current;
        if (!latest.current?.submittedAt) await send("read");
      } finally {
        expiryRequest.current = false;
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void sync(); };
    const interval = setInterval(sync, 2_000);
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seconds, slug]);

  const readSubmitted = useEffectEvent(async () => {
    if (!latest.current?.submittedAt || sessionBlocked.current || actionInFlight.current || resultReadInFlight.current) return;
    resultReadInFlight.current = true;
    try {
      await send("read");
    } finally {
      resultReadInFlight.current = false;
    }
  });

  useEffect(() => {
    if (!submitted) return;
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) void readSubmitted(); };
    const onVisible = () => { if (document.visibilityState === "visible") void readSubmitted(); };
    if (latest.current?.result?.pending) void readSubmitted();
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [submitted, state?.id, slug]);

  async function act(operation: "start" | "submit" | "grade" | "regrade") {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setBusy(true);
    try {
      if (operation === "submit") {
        while (Object.keys(queue.current).length) {
          if (!await flush()) return;
        }
      }
      if (await send(operation) && operation !== "start") router.refresh();
    } finally {
      actionInFlight.current = false;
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
      busy={busy || sessionExpired} saved={saved} offline={offline} onEdit={edit} onNavigate={() => void flush()}
      onFullscreen={() => void enterFullscreen()} onSubmit={() => void act("submit")}
      message={<>{seconds > 0 || sessionExpired ? errorMessage : null}
        {sessionExpired && state ? <Link className={styles.secondary} href={authUrl("/auth/sign-in", "/contests/" + encodeURIComponent(slug) + "/mock?attempt=" + encodeURIComponent(state.id))}>Đăng nhập lại</Link> : null}
        {seconds === 0 && !sessionExpired ? <p role="status" className="text-sm text-warning">{offline
          ? "Hết giờ. Đang chờ kết nối để kiểm tra trạng thái nộp. Các câu chưa đến máy chủ trước hạn có thể không được tính."
          : "Hết giờ, đang nộp bài…"}</p> : null}{focusWarning ? <p role="status" className="mt-2 text-xs text-ink-soft">{focusWarning}</p> : null}</>} />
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
        {result && state ? <MockResult result={result} personalBest={personalBest} writing={state.writing} grading={state.grading} scoreScale={state.scoreScale} excludedListening={state.excludedListening} durationMinutes={state.durationMinutes} practice={state.practice} originalPoints={state.originalPoints ?? landing.originalPoints}
          href={`/contests/${encodeURIComponent(slug)}/mock/review/${encodeURIComponent(state.id)}`}
          busy={busy} onGrade={() => void act("grade")} onRefresh={() => void send("read")} onStart={() => void act("start")}
          onRegrade={canRegrade ? () => void act("regrade") : undefined} /> :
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
              {landing.practice ? null : " Sau khi nộp, bạn có thể yêu cầu chấm phần Viết bằng AI."}</p>
            {landing.sourceName ? <p className="text-sm text-ink-soft">Nguồn đề · {landing.sourceName}</p> : null}
            <button type="button" className={`${styles.primary} justify-self-start`} disabled={busy} onClick={() => void act("start")}>{retry ? "Bắt đầu lượt mới" : "Bắt đầu thi thử"}</button>
          </section>}
      </div>}
  </div>;
}
