"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnswerMap } from "@/lib/problem-types";
import type { PracticeAttemptOperation, PracticeAttemptState } from "@/lib/problems/timed-practice";
import { secondsRemaining } from "./GymTimer";

type Command = "read" | "start" | "save" | "submit";

export function useTimedPractice(problemId: string, version: string | undefined, enabled: boolean, restart: boolean, draftKey?: string, readInitialAnswers?: () => AnswerMap) {
  const [state, setState] = useState<PracticeAttemptState | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "offline" | "auth" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const current = useRef<PracticeAttemptState | null>(null);
  const clock = useRef<{ id: string; end: number } | null>(null);
  const pending = useRef<AnswerMap>({});
  const inFlight = useRef(false);
  const submitRequested = useRef(false);
  const retryAfter = useRef(0);
  const blocked = useRef(false);
  const mounted = useRef(false);
  const restarted = useRef(false);

  const persistPending = useCallback((id: string | null) => {
    if (!draftKey) return;
    try {
      if (id && Object.keys(pending.current).length) {
        window.sessionStorage.setItem(draftKey, JSON.stringify({ id, answers: pending.current }));
      } else {
        window.sessionStorage.removeItem(draftKey);
      }
    } catch { /* Keep saving to the server when storage is unavailable. */ }
  }, [draftKey]);

  const request = useCallback(async function run(command: Command, initialAnswers?: AnswerMap): Promise<PracticeAttemptState | undefined> {
    if (!enabled || !version || blocked.current) return;
    if (command === "submit" && current.current?.kind === "active") {
      submitRequested.current = true;
      setBusy(true);
    }
    if (inFlight.current) return;

    const prior = current.current;
    const patch = { ...pending.current };
    let operation: PracticeAttemptOperation;
    if (command === "start") {
      operation = { operation: "start", version, previousId: prior && "id" in prior ? prior.id : undefined, answers: initialAnswers };
    } else if (command === "save" || command === "submit") {
      if (prior?.kind !== "active") return;
      if (clock.current && performance.now() >= clock.current.end) {
        operation = { operation: "read" };
      } else {
        operation = { operation: command, id: prior.id, revision: prior.revision, answers: patch };
      }
    } else {
      operation = { operation: "read" };
    }
    if (command === "save") setStatus("saving");
    if (command === "start") setBusy(true);
    inFlight.current = true;

    const task = (async () => {
      try {
        const body = JSON.stringify(operation);
        const response = await fetch("/api/practice/timed/" + encodeURIComponent(problemId), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: AbortSignal.timeout(15_000),
          ...(command === "save" && new TextEncoder().encode(body).length < 60_000 ? { keepalive: true } : {}),
        });
        if (!mounted.current) return;
        if (response.status === 401) {
          blocked.current = true;
          setStatus("auth");
          return;
        }
        if (!response.ok) {
          const retrySeconds = Number(response.headers.get("Retry-After")) || 2;
          retryAfter.current = performance.now() + retrySeconds * 1_000;
          if (response.status === 404 || response.status === 400 || response.status === 403) blocked.current = true;
          setStatus(blocked.current ? "error" : "offline");
          return;
        }
        const next = await response.json() as PracticeAttemptState;
        current.current = next;
        setState(next);
        setStatus("idle");
        if (next.kind === "active") {
          if (draftKey && (prior?.kind !== "active" || prior.id !== next.id)) {
            try {
              const saved = JSON.parse(window.sessionStorage.getItem(draftKey) ?? "null");
              if (saved?.id === next.id && saved.answers && typeof saved.answers === "object" && !Array.isArray(saved.answers)) {
                pending.current = saved.answers;
              }
            } catch { /* Ignore an unreadable draft. */ }
          }
          if (command === "start" && restart && !restarted.current) {
            restarted.current = true;
            const url = new URL(window.location.href);
            url.searchParams.delete("retry");
            window.history.replaceState(null, "", url);
          }
          const end = performance.now() + Date.parse(next.deadline) - Date.parse(next.serverTime);
          clock.current = { id: next.id, end: clock.current?.id === next.id ? Math.min(clock.current.end, end) : end };
          setSeconds(secondsRemaining(clock.current.end, performance.now()));
          if (operation.operation === "save" || operation.operation === "submit") {
            for (const [key, value] of Object.entries(patch)) {
              if (Object.is(pending.current[key], value) && JSON.stringify(next.answers[key]) === JSON.stringify(value)) {
                delete pending.current[key];
              }
            }
          }
          persistPending(next.id);
          setAnswers({ ...next.answers, ...pending.current });
        } else {
          clock.current = null;
          pending.current = {};
          persistPending(null);
          if (next.kind === "changed") setSeconds(null);
          if (next.kind === "submitted" && (!restart || restarted.current || prior?.kind === "active")) {
            const url = new URL(window.location.href);
            url.search = new URLSearchParams({ submission: next.submissionId }).toString();
            window.location.replace(url);
          }
        }
        return next;
      } catch {
        if (mounted.current) {
          retryAfter.current = performance.now() + 2_000;
          setStatus("offline");
        }
      }
    })();
    const next = await task;
    inFlight.current = false;
    if (mounted.current) {
      if (blocked.current || (next && next.kind !== "active")) submitRequested.current = false;
      setBusy(submitRequested.current);
      if (next?.kind === "active" && !submitRequested.current && Object.keys(pending.current).length) void run("save");
    }
    return next;
  }, [draftKey, enabled, persistPending, problemId, restart, version]);

  useEffect(() => {
    if (!enabled) return;
    mounted.current = true;
    function sync() {
      const now = performance.now();
      const remaining = clock.current ? secondsRemaining(clock.current.end, now) : null;
      if (remaining !== null) setSeconds(remaining);
      if (now < retryAfter.current || blocked.current) return;
      const state = current.current;
      if (!state || remaining === 0) void request("read");
      else if (state.kind === "ready" || (restart && !restarted.current && (state.kind === "submitted" || state.kind === "changed"))) {
        void request("start", restart ? undefined : readInitialAnswers?.());
      }
      else if (submitRequested.current) void request("submit");
      else if (remaining !== null && Object.keys(pending.current).length) void request("save");
    }
    const wake = () => {
      retryAfter.current = 0;
      if (!inFlight.current && !blocked.current) void request("read");
      sync();
    };
    const visibility = () => { if (document.visibilityState === "visible") wake(); else sync(); };
    const interval = window.setInterval(sync, 250);
    queueMicrotask(sync);
    window.addEventListener("online", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener("pagehide", sync);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      mounted.current = false;
      window.clearInterval(interval);
      window.removeEventListener("online", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener("pagehide", sync);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [enabled, readInitialAnswers, request, restart]);

  function change(questionId: string, value: unknown) {
    if (current.current?.kind !== "active" || !clock.current || performance.now() >= clock.current.end || blocked.current || submitRequested.current) return;
    pending.current[questionId] = value;
    persistPending(current.current.id);
    setAnswers((previous) => ({ ...previous, [questionId]: value }));
    void request("save");
  }

  return { state, seconds, status, busy, answers, request, change };
}
