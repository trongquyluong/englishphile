"use client";

import { useEffect, useId, useRef, useState } from "react";
import { requireSuccess, requestError } from "./client-request";
import { recordingBase } from "@/lib/diagnostic-v2/view";

type Props = {
  task?: { attemptId: string; taskId: string; revision: number; saved: boolean };
  onSaved?: () => void;
  disabled?: boolean;
};

export function Recorder({ task, onSaved, disabled }: Props) {
  const caption = useId();
  const [clip, setClip] = useState<{ blob: Blob; url: string; uploadId: string }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"request" | "record" | "save">();
  const active = useRef<{ recorder: MediaRecorder; timeout: ReturnType<typeof setTimeout> } | undefined>(undefined);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const current = active.current;
      if (current) {
        clearTimeout(current.timeout);
        current.recorder.stream.getTracks().forEach(track => track.stop());
        if (current.recorder.state !== "inactive") current.recorder.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (clip) return () => URL.revokeObjectURL(clip.url);
  }, [clip]);

  async function record() {
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMessage("Trình duyệt chưa hỗ trợ thu âm tại địa chỉ này. Hãy dùng HTTPS hoặc localhost, hoặc bỏ qua phần Nói.");
      return;
    }
    setBusy("request");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("Trình duyệt chưa hỗ trợ định dạng thu âm của đề.");
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 });
      const chunks: Blob[] = [];
      let failed = false;
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => {
        failed = true;
        if (mounted.current) setMessage("Thu âm bị gián đoạn. Hãy kiểm tra mic rồi thu lại.");
      };
      recorder.onstop = () => {
        clearTimeout(active.current?.timeout);
        active.current = undefined;
        recorder.stream.getTracks().forEach(track => track.stop());
        if (!mounted.current) return;
        setBusy(undefined);
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (failed || blob.size < 512 || blob.size > 2 * 1024 * 1024) {
          setMessage("Bản ghi chưa sử dụng được. Hãy kiểm tra mic rồi thu lại.");
          return;
        }
        setClip({ blob, url: URL.createObjectURL(blob), uploadId: crypto.randomUUID() });
        setMessage("Hãy nghe lại để kiểm tra giọng nói rõ và bản ghi đầy đủ.");
      };
      recorder.start(500);
      active.current = { recorder, timeout: setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, task ? 125_000 : 12_000) };
      setBusy("record");
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (!mounted.current) return;
      setBusy(undefined);
      setMessage(error instanceof DOMException && error.name === "NotAllowedError"
        ? "Bạn chưa cấp quyền mic. Hãy mở quyền trong trình duyệt rồi thử lại, hoặc bỏ qua phần Nói."
        : "Không thể dùng mic. Hãy kiểm tra thiết bị hoặc bỏ qua phần Nói.");
    }
  }

  async function upload() {
    if (!clip || !task) return;
    setBusy("save");
    try {
      await requireSuccess(await fetch(recordingBase(task.attemptId, task.taskId), {
        method: "PUT", body: clip.blob,
        headers: { "Content-Type": clip.blob.type, "x-pilot-revision": String(task.revision), "x-pilot-upload-id": clip.uploadId },
      }));
      setClip(undefined);
      setMessage("Đã lưu bản ghi.");
      onSaved?.();
    } catch (error) { setMessage(requestError(error)); }
    finally { setBusy(undefined); }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {busy === "record" ? (
          <button className="btn btn-primary" type="button" onClick={() => {
            const recorder = active.current?.recorder;
            if (recorder?.state === "recording") recorder.stop();
          }}>Dừng thu</button>
        ) : (
          <button className="btn btn-secondary" type="button" disabled={!!busy || disabled} onClick={record}>
            {busy === "request" ? "Đang xin quyền mic…" : clip || task?.saved ? "Thu lại" : task ? "Bắt đầu thu" : "Thử mic"}
          </button>
        )}
        {task && clip ? <button className="btn btn-primary" type="button" disabled={!!busy || disabled} onClick={upload}>
          {busy === "save" ? "Đang lưu…" : "Lưu bản ghi"}
        </button> : null}
      </div>
      {/* The learner's own response is replayed as recorded. */}
      {clip ? <audio aria-label="Nghe lại bản thu trên thiết bị" controls src={clip.url} className="max-w-full" /> : null}
      {message ? <p id={caption} role="status" className="text-sm text-ink-soft">{message}</p> : null}
    </div>
  );
}
