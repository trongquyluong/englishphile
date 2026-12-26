"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { formatPracticeClock } from "@/components/problems/GymTimer";
import type { ListeningPresentationDTO } from "@/lib/questions/listening-contract";

export type ReadyListening = Extract<ListeningPresentationDTO, { state: "READY" }>;

const rates = [0.75, 1, 1.25, 1.5];
const control = "btn btn-ghost min-h-11 min-w-11 px-2 text-xs focus-visible:outline-2 focus-visible:outline-accent";

export function clampListeningSeek(time: number, duration: number) {
  return Number.isFinite(time) && Number.isFinite(duration) && duration > 0
    ? Math.max(0, Math.min(time, duration))
    : 0;
}

export function ListeningPracticePlayer({ asset, onFailure }: { asset: ReadyListening; onFailure: (failed: boolean) => void }) {
  const media = useRef<HTMLAudioElement>(null);
  const infoId = useId();
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [failure, setFailure] = useState("");
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [volumeSupported, setVolumeSupported] = useState(true);
  const [rate, setRate] = useState(1);
  const [native, setNative] = useState(false);

  function seek(next: number) {
    if (!media.current || !duration) return;
    media.current.currentTime = clampListeningSeek(next, duration);
    setTime(media.current.currentTime);
  }

  const sourceFailed = useCallback(() => {
    setBuffering(false);
    setPlaying(false);
    setFailure("Không thể tải bản ghi âm.");
    onFailure(true);
  }, [onFailure]);

  const syncMetadata = useCallback((audio: HTMLAudioElement) => {
    const previous = audio.volume;
    audio.volume = 0.5;
    setVolumeSupported(audio.volume === 0.5);
    audio.volume = previous;
    setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    setBuffering(false);
    onFailure(false);
  }, [onFailure]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const audio = media.current;
      if (audio?.error) sourceFailed();
      else if (audio && audio.readyState >= audio.HAVE_METADATA) syncMetadata(audio);
    });
    return () => cancelAnimationFrame(frame);
  }, [sourceFailed, syncMetadata]);

  async function togglePlayback() {
    const audio = media.current;
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
      if (audio.readyState >= audio.HAVE_METADATA && !duration) syncMetadata(audio);
      setFailure("");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (audio.error) {
        sourceFailed();
      } else {
        setBuffering(false);
        setFailure("Không thể phát âm thanh. Hãy thử lại hoặc dùng điều khiển của trình duyệt.");
        setNative(true);
      }
    }
  }

  function retry() {
    setFailure("");
    setTime(0);
    setDuration(0);
    setBuffering(true);
    media.current?.load();
  }

  const current = formatPracticeClock(Math.floor(time));
  const total = formatPracticeClock(Math.ceil(duration || asset.durationMs / 1_000));
  return <div className="grid min-w-0 gap-3 border-y border-line bg-paper px-3 py-3 sm:px-5" role="group" aria-label="Trình phát bài nghe">
    <audio
      ref={media} className={native ? "w-full" : "hidden"} controls={native}
      src={asset.src} preload="metadata" aria-label="Âm thanh bài nghe" aria-describedby={asset.attributionText ? infoId : undefined}
      onLoadedMetadata={(event) => syncMetadata(event.currentTarget)}
      onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
      onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
      onPlaying={() => { setPlaying(true); setBuffering(false); }}
      onPause={() => { setPlaying(false); setBuffering(false); }}
      onWaiting={() => setBuffering(true)}
      onEnded={() => { setPlaying(false); setBuffering(false); }}
      onError={sourceFailed}
      onRateChange={(event) => setRate(event.currentTarget.playbackRate)}
      onVolumeChange={(event) => { setMuted(event.currentTarget.muted); setVolume(event.currentTarget.volume); }}
    >Trình duyệt của bạn không hỗ trợ phát âm thanh.</audio>
    <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1 sm:gap-x-2">
      <button type="button" className="btn btn-primary min-h-11 min-w-11 px-2.5" onClick={togglePlayback} aria-label={playing ? "Tạm dừng" : "Phát âm thanh"}>
        {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
        <span className="hidden sm:inline">{playing ? "Tạm dừng" : "Phát"}</span>
      </button>
      <button type="button" className={control} disabled={!duration} onClick={() => seek((media.current?.currentTime ?? 0) - 10)} aria-label="Lùi 10 giây">−10</button>
      <button type="button" className={control} disabled={!duration} onClick={() => seek((media.current?.currentTime ?? 0) + 10)} aria-label="Tiến 10 giây">+10</button>
      <select aria-label="Tốc độ phát" className="field min-h-11 min-w-11 px-1.5 text-xs sm:px-2.5" value={rate} onChange={(event) => {
        const next = Number(event.target.value);
        if (media.current) {
          media.current.defaultPlaybackRate = next;
          media.current.playbackRate = next;
        }
        setRate(next);
      }}>
        {rates.map((value) => <option key={value} value={value}>{value}×</option>)}
      </select>
      <button type="button" className={control} aria-label={muted ? "Bật tiếng" : "Tắt tiếng"} onClick={() => { if (media.current) media.current.muted = !media.current.muted; }}>
        {muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
      </button>
      {volumeSupported ? <details className="relative hidden sm:block">
        <summary className="cursor-pointer rounded-md px-2 py-3 text-xs font-semibold">Âm lượng</summary>
        <div className="absolute right-0 z-10 rounded-md border border-line bg-panel px-3 shadow-sm">
          <input type="range" aria-label="Âm lượng" min={0} max={1} step={0.05} value={volume}
            className="h-11 w-28 accent-[var(--accent)]" onChange={(event) => { if (media.current) media.current.volume = Number(event.target.value); }} />
        </div>
      </details> : null}
      <div className="flex min-w-0 basis-full items-center gap-2 sm:flex-1 sm:basis-44">
        <input type="range" aria-label="Vị trí phát" aria-valuetext={current + " trên " + total} disabled={!duration}
          min={0} max={duration || 1} step="any" value={clampListeningSeek(time, duration)}
          className="h-11 min-w-0 flex-1 accent-[var(--accent)]" onChange={(event) => seek(Number(event.target.value))}
          onKeyDown={(event) => {
            if (!duration || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
            event.preventDefault();
            seek((media.current?.currentTime ?? 0) + (event.key === "ArrowLeft" ? -5 : 5));
          }} />
        <span className="whitespace-nowrap text-sm tabular-nums text-ink-soft">{current} / {total}</span>
      </div>
    </div>
    {asset.attributionText ? <p id={infoId} className="text-xs leading-5 text-ink-soft">Nguồn âm thanh: {asset.attributionText}</p> : null}
    {buffering ? <p role="status" className="text-sm text-ink-soft">Đang tải âm thanh…</p> : null}
    {failure ? <div className="flex flex-wrap items-center gap-x-3">
      <p role="status" className="text-sm text-danger">{failure}</p>
      <button type="button" className={control} onClick={retry}>Thử tải lại</button>
      <button type="button" className={control} aria-pressed={native} onClick={() => setNative(!native)}>Điều khiển của trình duyệt</button>
    </div> : null}
  </div>;
}
