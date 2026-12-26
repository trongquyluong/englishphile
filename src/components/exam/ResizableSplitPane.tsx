"use client";

import { GripVertical } from "lucide-react";
import { useId, useRef, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import {
  defaultSplitRatio, getSplitRatio, maxSplitRatio, minSplitRatio, setSplitRatio, subscribeToExamPreferences,
} from "./exam-preferences";

const clampRatio = (ratio: number) => Math.min(maxSplitRatio, Math.max(minSplitRatio, Math.round(ratio * 10) / 10));

export function ResizableSplitPane({
  passage, questions, mobileView, onViewChange, progress, review, listening,
}: {
  passage: ReactNode;
  questions: ReactNode;
  mobileView: "passage" | "questions";
  onViewChange: (view: "passage" | "questions") => void;
  progress: string;
  review?: boolean;
  listening?: { player?: ReactNode; passageLabel: string };
}) {
  const split = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; x: number; width: number; ratio: number } | null>(null);
  const ratio = useSyncExternalStore(subscribeToExamPreferences, getSplitRatio, () => defaultSplitRatio);
  const passageId = useId();
  const questionId = useId();

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
    setSplitRatio(getSplitRatio(), true);
  }

  return (
    <>
      <div className="mx-3 mt-2 flex shrink-0 rounded-lg border border-line bg-panel-muted p-0.5" data-listening-view={listening ? "" : undefined} data-exam-mobile-view role="group" aria-label="Chế độ xem bài">
        <button type="button" aria-controls={passageId} aria-pressed={mobileView === "passage"} onClick={() => onViewChange("passage")} className="min-h-10 flex-1 rounded-md text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-accent-strong">{listening?.passageLabel ?? "Đề bài"}</button>
        <button type="button" aria-controls={questionId} aria-pressed={mobileView === "questions"} onClick={() => onViewChange("questions")} className="min-h-10 flex-1 rounded-md text-sm font-semibold aria-pressed:bg-panel aria-pressed:text-accent-strong">
          {review ? "Kết quả & Giải thích" : `Câu hỏi (${progress})`}
        </button>
      </div>
      <div ref={split} className="exam-split exam-fill px-3 pt-2 pb-3 sm:px-4" data-mobile-view={mobileView} data-listening-split={listening ? "" : undefined} onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "grid-template-columns") delete event.currentTarget.dataset.resetting;
      }}>
        <div className="exam-pane exam-stimulus relative md:pr-2">
          <div id={listening ? undefined : passageId} className="flex h-full min-h-0 flex-col rounded-xl border border-line bg-paper">
            {listening ? <>
              {listening.player ? <div data-listening-player className="shrink-0 bg-paper">{listening.player}</div> : null}
              <div id={passageId} className="exam-fill flex min-h-0 flex-col" data-listening-pane>{passage}</div>
            </> : passage}
          </div>
          <div
            role="separator"
            aria-label="Độ rộng khung đề bài"
            aria-orientation="vertical"
            aria-controls={passageId}
            aria-valuemin={minSplitRatio}
            aria-valuemax={maxSplitRatio}
            aria-valuenow={ratio}
            aria-valuetext={`${ratio}% chiều rộng`}
            tabIndex={0}
            className="exam-separator focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || !split.current) return;
              delete split.current.dataset.resetting;
              const styles = getComputedStyle(split.current);
              const width = split.current.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
              if (!width) return;
              drag.current = { pointerId: event.pointerId, x: event.clientX, width, ratio: getSplitRatio() };
              event.currentTarget.dataset.dragging = "";
              event.currentTarget.setPointerCapture(event.pointerId);
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (start?.pointerId !== event.pointerId) return;
              setSplitRatio(clampRatio(start.ratio + ((event.clientX - start.x) / start.width) * 100), false);
            }}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onDoubleClick={() => {
              if (!split.current || getSplitRatio() === defaultSplitRatio) return;
              if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) split.current.dataset.resetting = "";
              setSplitRatio(defaultSplitRatio, true);
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              if (split.current) delete split.current.dataset.resetting;
              setSplitRatio(clampRatio(getSplitRatio() + (event.key === "ArrowLeft" ? -2 : 2)), true);
            }}
          >
            <GripVertical className="exam-grip h-8 w-3.5" aria-hidden="true" />
          </div>
        </div>
        <div id={questionId} className="exam-pane exam-questions flex flex-col md:pl-2">{questions}</div>
      </div>
    </>
  );
}
