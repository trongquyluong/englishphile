"use client";

import { useEffect, useRef, useState } from "react";
import { requestError, sendPilot } from "./client-request";

export function ListeningPlay({ id, sourceId, remaining, onAudioError, onAudioReady }: {
  id: string; sourceId: string; remaining: number; onAudioError: () => void; onAudioReady: () => void;
}) {
  const [localRemaining, setLocalRemaining] = useState(remaining);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<{ audio: HTMLAudioElement; url: string } | undefined>(undefined);
  const retry = useRef<string | undefined>(undefined);
  const alive = useRef(false);
  const left = Math.min(remaining, localRemaining);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (current.current) {
        current.current.audio.pause();
        URL.revokeObjectURL(current.current.url);
        current.current = undefined;
      }
    };
  }, []);

  async function play() {
    setActive(true);
    setError("");
    const playId = retry.current ?? crypto.randomUUID();
    retry.current = playId;
    try {
      const response = await sendPilot("/api/diagnostic-v2/play", { id, sourceId, playId });
      const blob = await response.blob();
      if (!alive.current) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      current.current = { audio, url };
      function finish() {
        URL.revokeObjectURL(url);
        current.current = undefined;
        setActive(false);
      }
      audio.onended = () => {
        retry.current = undefined;
        setLocalRemaining(left - 1);
        onAudioReady();
        finish();
      };
      audio.onerror = () => {
        setError("Âm thanh bị lỗi. Hãy kiểm tra thiết bị rồi thử phát lại.");
        onAudioError();
        finish();
      };
      await audio.play();
    } catch (reason) {
      if (!alive.current) return;
      const clip = current.current;
      if (clip) {
        clip.audio.pause();
        URL.revokeObjectURL(clip.url);
        current.current = undefined;
      }
      setError(requestError(reason));
      onAudioError();
      setActive(false);
    }
  }

  return <div className="grid gap-2">
    <button type="button" className="btn btn-secondary justify-self-start" disabled={active || (!left && !error)} onClick={play}>
      {active ? "Đang tải hoặc đang phát…" : error ? "Thử phát lại" : `Phát bản ghi · còn ${left} lượt`}
    </button>
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
  </div>;
}
