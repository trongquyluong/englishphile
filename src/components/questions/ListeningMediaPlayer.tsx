"use client";

import { useId, useState, type ReactNode } from "react";
import {
  isReadyListeningPresentation,
  type ListeningPresentationDTO,
} from "@/lib/questions/listening-contract";

type ListeningMediaPlayerProps = {
  presentation: ListeningPresentationDTO;
  children?: ReactNode;
  disabled?: boolean;
  layout?: (player: ReactNode, enabled: boolean) => ReactNode;
};

const UNAVAILABLE_NOTICE =
  "Nội dung nghe chưa sẵn sàng. Bạn chưa thể trả lời câu hỏi này.";

export function ListeningMediaPlayer({
  presentation,
  children,
  disabled = false,
  layout,
}: ListeningMediaPlayerProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const instanceId = useId();
  const headingId = `${instanceId}-listening-heading`;
  const descriptionId = `${instanceId}-listening-player-description`;
  const readyPresentation = isReadyListeningPresentation(presentation)
    ? presentation
    : null;

  if (!readyPresentation || failedSource === readyPresentation.src) {
    const unavailable = (
      <div
        role="status"
        aria-live="polite"
        aria-labelledby={headingId}
        className="rounded-2xl bg-panel px-4 py-3 text-sm text-ink-soft shadow-[inset_0_0_0_1px_var(--line)]"
      >
        <span id={headingId} className="sr-only">
          Bài nghe
        </span>
        {UNAVAILABLE_NOTICE}
      </div>
    );
    return layout ? layout(unavailable, false) : unavailable;
  }

  const handleSourceError = () => setFailedSource(readyPresentation.src);

  const player = (
    <div className="grid gap-2">
      {readyPresentation.partLabel ? (
        <p className="text-xs text-ink-soft">{readyPresentation.partLabel}</p>
      ) : null}
      <audio
        controls
        preload="metadata"
        className={`w-full max-w-xl${disabled ? " pointer-events-none opacity-60" : ""}`}
        aria-label="Trình phát âm thanh bài nghe"
        aria-describedby={descriptionId}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onError={handleSourceError}
      >
        <source
          src={readyPresentation.src}
          type={readyPresentation.mimeType}
          onError={handleSourceError}
        />
        Trình duyệt của bạn không hỗ trợ phát âm thanh.
      </audio>
      <p id={descriptionId} className="text-xs leading-5 text-ink-soft">
        Không tự động phát. Hãy dùng các điều khiển của trình duyệt để phát,
        tạm dừng, tua và điều chỉnh âm lượng.
      </p>
      {readyPresentation.attributionText ? <p className="text-xs leading-5 text-ink-soft">
        Nguồn âm thanh: {readyPresentation.attributionText}
      </p> : null}
    </div>
  );
  return layout ? layout(player, true) : (
    <div className="grid gap-4">
      {player}
      {children}
    </div>
  );
}
