import { useId } from "react";
import type { ListeningTranscriptReviewDTO } from "@/lib/listening-transcript-review";

export function ListeningTranscriptCard({
  partLabel,
  languageTag,
  transcript,
}: ListeningTranscriptReviewDTO) {
  const summaryId = `${useId()}-listening-transcript-summary`;

  return (
    <details
      aria-labelledby={summaryId}
      className="rounded-2xl bg-panel p-4 shadow-[inset_0_0_0_1px_var(--line)]"
    >
      <summary
        id={summaryId}
        className="cursor-pointer text-sm font-semibold text-foreground"
      >
        Xem transcript
      </summary>
      {partLabel ? (
        <p className="mt-3 text-xs font-semibold text-ink-soft">{partLabel}</p>
      ) : null}
      <p
        lang={languageTag}
        className="mt-3 whitespace-pre-line text-sm leading-6 text-foreground"
      >
        {transcript}
      </p>
    </details>
  );
}
