import type { MouseEvent } from "react";

export function requestPracticeFullscreen(event?: MouseEvent<HTMLAnchorElement>) {
  if (event && (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
  if (document.fullscreenElement) return;
  const root = document.documentElement;
  if (typeof root.requestFullscreen !== "function") return;
  void root.requestFullscreen().catch(() => { /* The practice layout also works in the browser window. */ });
}

export function exitPracticeFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}
