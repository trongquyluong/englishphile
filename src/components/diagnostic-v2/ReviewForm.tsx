"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { levels, type ProductiveForm, type TaskRatings } from "@/lib/diagnostic-v2/types";
import { requestError, sendPilot } from "./client-request";

export function ReviewForm({ id, form, round }: { id: string; form: ProductiveForm; round: number }) {
  const router = useRouter();
  const lastRequest = useRef<{ signature: string; mutationId: string } | undefined>(undefined);
  const [evaluation, setEvaluation] = useState<"RATINGS" | "AUDIO" | "INSUFFICIENT">("RATINGS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <form className="surface grid gap-4 rounded-2xl p-5" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(event.currentTarget);
    const ratings = Object.fromEntries(form.tasks.map(task => [task.id,
      Object.fromEntries(form.rubric.criteria.map(criterion => [criterion.id, values.get(`${task.id}-${criterion.id}`)])),
    ])) as TaskRatings;
    const payload = { id, round, audioIssue: evaluation === "AUDIO", insufficientEvidence: evaluation === "INSUFFICIENT",
      ratings: evaluation === "RATINGS" ? ratings : undefined, rationale: values.get("rationale") };
    const signature = JSON.stringify(payload);
    const mutationId = lastRequest.current?.signature === signature ? lastRequest.current.mutationId : crypto.randomUUID();
    lastRequest.current = { signature, mutationId };
    try {
      await sendPilot("/api/admin/diagnostic-v2", { ...payload, mutationId });
      router.push("/admin/diagnostic-v2");
      router.refresh();
    } catch (reason) { setError(requestError(reason)); setBusy(false); }
  }}>
    <h2 className="text-xl font-semibold">Phiếu chấm · {form.rubric.version}</h2>
    <p className="text-sm text-ink-soft">Chọn mức có bằng chứng trong từng nhiệm vụ. Ghi chi tiết hoặc mốc thời gian giúp đối chiếu. Với phần Nói, đánh giá độ dễ hiểu và diễn đạt từ bản ghi.</p>
    <fieldset className="grid gap-2" disabled={busy}>
      <legend className="mb-2 font-medium">Bằng chứng có thể chấm</legend>
      <label className="flex gap-2">
        <input type="radio" name="evaluation" checked={evaluation === "RATINGS"} onChange={() => setEvaluation("RATINGS")} />
        Chấm cả hai nhiệm vụ theo rubric
      </label>
      <label className="flex gap-2">
        <input type="radio" name="evaluation" checked={evaluation === "INSUFFICIENT"} onChange={() => setEvaluation("INSUFFICIENT")} />
        Bài trả lời thiếu bằng chứng để gán mức
      </label>
      {form.skill === "SPEAKING" ? <label className="flex gap-2">
        <input type="radio" name="evaluation" checked={evaluation === "AUDIO"} onChange={() => setEvaluation("AUDIO")} />
        Âm thanh lỗi hoặc thiếu đoạn cần thiết
      </label> : null}
    </fieldset>
    {evaluation === "RATINGS" ? form.tasks.map((task, index) => <fieldset className="grid gap-3" disabled={busy} key={task.id}>
      <legend className="mb-2 font-semibold">Nhiệm vụ {index + 1}</legend>
      {form.rubric.criteria.map(criterion => <label key={criterion.id} className="grid min-w-0 gap-1 text-sm">
        {criterion.label}
        <select required name={`${task.id}-${criterion.id}`} defaultValue="" className="w-full rounded-lg border border-line bg-paper p-2">
          <option value="" disabled>Chọn mức</option>
          {levels.map((level, i) => <option key={level} value={level}>{level} · {criterion.anchors[i]}</option>)}
        </select>
      </label>)}
    </fieldset>) : null}
    <label className="grid gap-2">
      Bằng chứng và lý do chấm
      <textarea required minLength={12} maxLength={1000} disabled={busy} name="rationale" rows={3} className="rounded-lg border border-line bg-paper p-2" />
    </label>
    <button type="submit" className="btn btn-primary justify-self-start" disabled={busy}>{busy ? "Đang ghi nhận…" : "Gửi phiếu chấm"}</button>
    {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
  </form>;
}
