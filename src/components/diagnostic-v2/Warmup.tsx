"use client";

import { useState } from "react";
import { type Skill } from "@/lib/diagnostic-v2/types";
import { Recorder } from "./Recorder";

export function Warmup({ skill }: { skill: Skill }) {
  const [choice, setChoice] = useState<string>();
  async function playTones() {
    const context = new AudioContext();
    await context.resume();
    for (const offset of [0, 0.4]) {
      const wave = context.createOscillator();
      const volume = context.createGain();
      volume.gain.value = 0.12;
      wave.connect(volume).connect(context.destination);
      wave.start(context.currentTime + offset);
      wave.stop(context.currentTime + offset + 0.2);
      if (offset) wave.onended = () => { void context.close(); };
    }
  }
  return (
    <details className="surface rounded-2xl p-5" open>
      <summary className="cursor-pointer font-semibold">Làm quen thao tác · không tính điểm</summary>
      <div className="mt-3 grid gap-3">
        {skill === "SPEAKING" ? <>
          <p lang="en">Say one thing you like doing after school.</p>
          <p className="text-sm text-ink-soft">Thử mic rồi nghe lại. Đoạn thử chỉ ở trong trang này.</p>
          <Recorder />
        </> : skill === "WRITING" ? <>
          <label className="grid gap-2">
            <span lang="en">Write one sentence about something you can see.</span>
            <textarea className="rounded-lg border border-line bg-paper p-3" rows={2} />
          </label>
        </> : <>
          {skill === "LISTENING" ? <button className="btn btn-secondary justify-self-start" type="button" onClick={() => {
            void playTones().catch(() => setChoice("Không phát được âm thanh. Hãy kiểm tra thiết bị."));
          }}>Phát âm thử</button> : <p lang="en">Class starts at ten.</p>}
          <p lang="en">{skill === "LISTENING" ? "How many tones did you hear?" : "When does class start?"}</p>
          <div className="flex flex-wrap gap-2">
            {(skill === "LISTENING" ? ["One", "Two", "Three"] : ["At nine", "At ten", "At eleven"]).map((text, index) =>
              <button key={text} lang="en" className="btn btn-secondary" type="button" onClick={() =>
                setChoice(index === 1 ? "Đúng rồi." : "Bạn có thể chọn lại.")}>{text}</button>)}
          </div>
          {choice ? <p role="status" className="text-sm">{choice}</p> : null}
        </>}
      </div>
    </details>
  );
}
