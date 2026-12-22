"use client";

import Link from "next/link";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  getExamTheme, getReadingSize, readingSizes, setExamTheme, setReadingSize, subscribeToExamPreferences,
} from "./exam-preferences";

export function ExamShell({
  title, exitHref, exitLabel = "Về kho bài luyện", answered, total, confirmExit, action, timer, result, children,
}: {
  title: string;
  exitHref: string;
  exitLabel?: string;
  answered: number;
  total: number;
  confirmExit: boolean;
  action?: ReactNode;
  timer?: ReactNode;
  result?: { score: number; total: number };
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const exit = useRef<HTMLAnchorElement>(null);
  const dialogId = useId();
  const size = useSyncExternalStore(subscribeToExamPreferences, getReadingSize, () => "base" as const);
  const theme = useSyncExternalStore(subscribeToExamPreferences, getExamTheme, () => "light" as const);
  const sizeIndex = readingSizes.indexOf(size);
  const accuracy = result && result.total > 0 ? Math.round(100 * result.score / result.total) : null;
  const resultTone = accuracy === null ? "ungraded" : accuracy >= 80 ? "correct" : accuracy >= 50 ? "blank" : "wrong";

  return (
    <div data-exam-shell className="exam-shell flex min-w-0 flex-col bg-background text-foreground">
      <header className="exam-topbar sticky top-0 z-20 grid h-[52px] shrink-0 items-center border-b border-line bg-panel px-1 sm:px-3">
        <Link
          href={exitHref}
          ref={exit}
          aria-label={result ? exitLabel : `Thoát: ${exitLabel}`}
          title={exitLabel}
          className="exam-tool justify-self-start gap-1 px-1.5 sm:px-2"
          onClick={(event) => {
            if (result || !confirmExit || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            dialog.current?.showModal();
          }}
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          {result ? (
            <>
              <span className="hidden sm:inline">{exitLabel}</span>
              <span className="hidden min-[390px]:inline sm:hidden">{exitLabel === "Về kho bài luyện" ? "Về kho" : "Quay lại"}</span>
            </>
          ) : <span>Thoát</span>}
        </Link>
        <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-center sm:gap-3">
          <h1 title={title} className="min-w-0 truncate text-xs font-semibold sm:text-sm">{title}</h1>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {result ? (
              <span role="status" data-review-tone={resultTone} className="review-tint shrink-0 rounded-md px-1 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums sm:px-1.5 sm:py-1">
                {accuracy === null ? "Chưa tính điểm" : (
                  <>{result.score}/{result.total}<span className="sr-only sm:not-sr-only"> đúng</span> · {accuracy}%</>
                )}
              </span>
            ) : (
              <span title="Tiến độ trả lời" className="shrink-0 whitespace-nowrap rounded-md bg-panel-muted px-1 py-0.5 text-xs font-semibold text-foreground tabular-nums sm:px-1.5 sm:py-1">
                {answered}/{total}<span className="hidden sm:inline"> câu</span>
              </span>
            )}
            {timer}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-0.5 sm:gap-1">
          <div className="flex items-center" role="group" aria-label="Cỡ chữ đoạn văn">
            <button type="button" className="exam-tool w-8 sm:w-10" aria-label="Giảm cỡ chữ" title="Giảm cỡ chữ" disabled={sizeIndex === 0} onClick={() => setReadingSize(readingSizes[sizeIndex - 1])}>A−</button>
            <button type="button" className="exam-tool w-8 sm:w-10" aria-label="Tăng cỡ chữ" title="Tăng cỡ chữ" disabled={sizeIndex === readingSizes.length - 1} onClick={() => setReadingSize(readingSizes[sizeIndex + 1])}>A+</button>
          </div>
          <button
            type="button"
            className="exam-tool w-9 sm:w-11"
            aria-label="Giao diện tối"
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
            onClick={() => setExamTheme(theme === "dark" ? "light" : "dark")}
          >
            <Moon className="exam-moon size-4" aria-hidden="true" />
            <Sun className="exam-sun size-4" aria-hidden="true" />
          </button>
          {action}
        </div>
        {!result ? <div className="absolute inset-x-0 -bottom-px h-0.5 overflow-hidden" aria-hidden="true">
          <div className="h-full origin-left bg-accent transition-transform duration-150 motion-reduce:transition-none" style={{ transform: `scaleX(${total ? answered / total : 0})` }} />
        </div> : null}
      </header>

      <div className="exam-body flex min-h-0 flex-1 flex-col">{children}</div>

      <dialog
        ref={dialog}
        aria-labelledby={dialogId}
        onClose={() => exit.current?.focus({ preventScroll: true })}
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-line bg-panel p-5 text-foreground shadow-(--shadow-float)"
      >
        <h2 id={dialogId} className="text-lg font-semibold">Bạn có chắc muốn thoát?</h2>
        <p className="mt-2 text-sm leading-6 text-ink-soft">Bài làm chưa nộp có thể sẽ không được lưu.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-primary btn-sm" autoFocus onClick={() => dialog.current?.close()}>Làm tiếp</button>
          <Link href={exitHref} className="btn btn-ghost btn-sm text-danger" onClick={() => dialog.current?.close()}>Thoát</Link>
        </div>
      </dialog>
    </div>
  );
}
