"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExamShell } from "@/components/exam/ExamShell";
import { ContestAnswers, ContestSectionPicker, type ContestWorkspaceSection } from "./ContestWorkspace";
import { isAnswered } from "@/components/exam/exam-questions";
import { MockDialog } from "./MockDesk";
import { formatPracticeClock, secondsRemaining } from "@/components/problems/GymTimer";
import { authUrl } from "@/lib/auth/return-destination";

export function TimedContestForm({ contestId, slug, attempt, version, deadline, serverTime, fields, revision, action, children, title, total, sections }: {
  contestId: string;
  slug: string;
  attempt: string;
  version: string;
  deadline: number;
  serverTime: number;
  fields: Record<string, string>;
  revision: number;
  action: (data: FormData) => Promise<void>;
  children: ReactNode;
  title?: string;
  total?: number;
  sections?: ContestWorkspaceSection[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const end = useRef<number | null>(null);
  const pending = useRef<Record<string, string>>({});
  const currentRevision = useRef(revision);
  const savedFields = useRef(fields);
  const requestInFlight = useRef<Promise<boolean> | null>(null);
  const retryAfter = useRef(0);
  const stopped = useRef(false);
  const [answers, setAnswers] = useState(fields);
  const [ready, setReady] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [connection, setConnection] = useState<"ready" | "saving" | "offline" | "auth" | "changed">("ready");
  const [seconds, setSeconds] = useState(() => secondsRemaining(deadline, serverTime));
  const href = "/contests/" + encodeURIComponent(slug);
  const startHref = href + "/start?attempt=" + encodeURIComponent(attempt);

  const restore = useCallback(() => {
    const values = { ...savedFields.current, ...pending.current };
    setAnswers(values);
    for (const element of Array.from(form.current?.elements ?? [])) {
      if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) continue;
      if (!/^(answer|sectionAnswer):/.test(element.name)) continue;
      const value = values[element.name] ?? "";
      if (element instanceof HTMLInputElement && element.type === "radio") element.checked = element.value === value;
      else if (element.value !== value) element.value = value;
    }
  }, []);

  const send = useCallback(async function run(operation: "read" | "save" | "submit"): Promise<boolean> {
    if (stopped.current) return false;
    if (requestInFlight.current) {
      if (operation === "submit" && await requestInFlight.current) return run("submit");
      return false;
    }
    if (end.current !== null && performance.now() >= end.current) operation = "read";
    const changes = { ...pending.current };
    const revision = currentRevision.current;
    if (operation === "save" && !Object.keys(changes).length) return true;
    const command = operation === "read" ? { operation } : { operation, revision, version, fields: changes };
    if (operation === "save") setConnection("saving");
    const task = (async () => {
      try {
        const body = JSON.stringify({ attempt, command });
        const response = await fetch("/api/contests/timed/" + encodeURIComponent(slug), {
          method: "POST", headers: { "Content-Type": "application/json" }, body,
          signal: AbortSignal.timeout(10_000),
          keepalive: operation === "save" && new TextEncoder().encode(body).length < 60_000,
        });
        if (response.status === 401 || response.status === 404 || response.status === 409) {
          stopped.current = true;
          if (response.status === 409 && (await response.json().catch(() => null))?.code === "CONTENT_CHANGED") {
            window.location.replace(startHref);
          }
          setConnection(response.status === 401 ? "auth" : "changed");
          return false;
        }
        if (!response.ok) throw new Error();
        const data = await response.json() as { submitted: true } | { revision: number; fields: Record<string, string> };
        if ("submitted" in data) {
          stopped.current = true;
          setSubmitting(true);
          window.location.replace(href + "/result?attempt=" + encodeURIComponent(attempt));
          return false;
        }
        currentRevision.current = data.revision;
        savedFields.current = data.fields;
        if (operation !== "read") {
          for (const [key, value] of Object.entries(changes)) {
            if (pending.current[key] === value && data.fields[key] === value) delete pending.current[key];
          }
        }
        restore();
        setReady(true);
        setConnection("ready");
        return true;
      } catch {
        retryAfter.current = performance.now() + 2_000;
        setConnection("offline");
        return false;
      }
    })();
    requestInFlight.current = task;
    const saved = await task;
    requestInFlight.current = null;
    if (saved && operation === "submit") return run("submit");
    if (saved && operation === "save" && Object.keys(pending.current).length) void run("save");
    return saved;
  }, [attempt, href, restore, slug, startHref, version]);

  useEffect(() => {
    end.current ??= performance.now() + deadline - serverTime;
    const tick = () => {
      const now = performance.now();
      const remaining = secondsRemaining(end.current!, now);
      setSeconds(remaining);
      if (now >= retryAfter.current) {
        if (remaining === 0) {
          setConfirm(false);
          void send("read");
        } else if (Object.keys(pending.current).length) void send("save");
      }
    };
    const wake = () => {
      retryAfter.current = 0;
      if (document.visibilityState === "visible") void send("read");
      tick();
    };
    const interval = setInterval(tick, 250);
    queueMicrotask(() => { restore(); void send("read"); });
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("pagehide", tick);
    window.addEventListener("online", wake);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("pagehide", tick);
      window.removeEventListener("online", wake);
    };
  }, [deadline, restore, send, serverTime]);

  function edit(event: FormEvent<HTMLFieldSetElement>) {
    const input = event.target;
    if (stopped.current || end.current === null || performance.now() >= end.current ||
        !(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) ||
        !/^(answer|sectionAnswer):/.test(input.name)) return;
    pending.current[input.name] = input.value;
    setAnswers((current) => ({ ...current, [input.name]: input.value }));
    void send("save");
  }

  function dismiss() {
    setConfirm(false);
    requestAnimationFrame(() => submitButton.current?.focus());
  }

  const expired = seconds === 0;

  return (
    <form action={action} ref={form} className="exam-contest contents" noValidate onSubmit={(event) => {
      event.preventDefault();
      if (!expired && ready && !stopped.current) setConfirm(true);
    }}>
      <input type="hidden" name="contestId" value={contestId} />
      <input type="hidden" name="attemptId" value={attempt} />
      <input type="hidden" name="questionVersion" value={version} />
      <ExamShell title={title ?? "Contest"} exitHref={href} exitLabel="Về trang contest"
        answered={Object.values(answers).filter(isAnswered).length} total={total ?? 0} confirmExit={Object.values(answers).some(isAnswered)}
        timer={<span role="timer" aria-label="Thời gian còn lại" className="exam-clock" data-warning={seconds < 300 || undefined}>{formatPracticeClock(seconds)}</span>}
        action={connection === "auth" ? <Link href={authUrl("/auth/sign-in", startHref)} className="btn btn-primary">Đăng nhập lại</Link>
          : connection === "changed" ? <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">Tải lại</button>
          : <button ref={submitButton} type="submit" className="btn btn-primary" disabled={expired || !ready || submitting}>Nộp bài</button>}>
        <div className="shrink-0 border-b border-line px-3 py-1 text-xs text-ink-soft">
          {!expired && seconds < 300 ? <span className="font-medium text-warning">Còn dưới 5 phút</span> : null}
          <p role="status">
            {connection === "auth" ? "Hãy đăng nhập lại bằng tài khoản đã mở lượt làm." :
              connection === "changed" ? "Nội dung hoặc lượt làm đã thay đổi. Hãy tải lại để kiểm tra." :
              expired ? (connection === "offline" ? "Hết giờ. Đang chờ kết nối để kiểm tra trạng thái nộp." : "Hết giờ, đang nộp bài…") :
              !ready ? "Đang tải lượt làm…" :
              connection === "offline" ? "Chưa lưu được. Câu chưa tới máy chủ trước hạn có thể không được tính." :
              connection === "saving" ? "Đang lưu câu trả lời…" : "Đã đồng bộ với máy chủ."}
          </p>
        </div>
        {children}
      <fieldset disabled={expired || !ready || submitting || connection === "auth" || connection === "changed"} className="exam-fill flex min-w-0 flex-col" onInput={edit}>
        <legend className="sr-only">Câu hỏi trong đề</legend>
        <ContestAnswers.Provider value={answers}>{sections ? <ContestSectionPicker sections={sections} /> : null}</ContestAnswers.Provider>
      </fieldset>
      {confirm && !expired ? <MockDialog title="Xác nhận nộp bài" onClose={dismiss}>
        <p className="mt-3 text-sm text-ink-soft">Hệ thống sẽ chấm và lưu kết quả. Bạn có thể nộp khi còn câu trống.</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={dismiss}>Quay lại làm bài</button>
          <button type="button" className="btn btn-primary" onClick={async () => {
            dismiss();
            setSubmitting(true);
            await send("submit");
            if (!stopped.current) setSubmitting(false);
          }}>Xác nhận nộp bài</button>
        </div>
      </MockDialog> : null}
      </ExamShell>
    </form>
  );
}
