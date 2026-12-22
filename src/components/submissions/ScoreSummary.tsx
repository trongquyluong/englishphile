import { submissionStatusLabels } from "@/lib/labels";
import type { SubmissionResultPayload } from "@/lib/problem-types";

export function ScoreSummary({ result, gym = false }: { result: SubmissionResultPayload; gym?: boolean }) {
  return (
    <div className="border-y border-line bg-paper px-4 py-5 sm:px-6">
      <p className="text-sm font-semibold">{gym && result.status === "NEEDS_REVIEW" ? "Chờ chấm" : submissionStatusLabels[result.status as keyof typeof submissionStatusLabels] ?? result.status}</p>
      <p className="tabular-nums mt-1 font-serif text-5xl leading-tight font-semibold text-accent-strong">
        {result.score}/{result.total}
      </p>
      {!gym ? (
        <p className="mt-1 text-sm text-ink-soft">
          {result.status === "NEEDS_REVIEW"
            ? "Một phần bài chưa được tính đúng hoặc sai."
            : "Điểm chỉ tính các câu có thể chấm tự động."}
        </p>
      ) : null}
    </div>
  );
}
