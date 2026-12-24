"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import styles from "./mock-desk.module.css";

const contestStorageKey = "englishphile:mock-split:v1";
const defaultRatio = 0.52;
const minColumn = 310;

export function MockSplit({ material, children, gym = false }: { material: ReactNode; children: ReactNode; gym?: boolean }) {
  const handleWidth = gym ? 20 : 16;
  const storageKey = gym ? "englishphile:gym-reading-split:v1" : contestStorageKey;
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; offset: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [ratio, setRatio] = useState(defaultRatio);
  const [width, setWidth] = useState(0);
  const materialId = useId();
  const available = Math.max(width - handleWidth, minColumn * 2);
  const min = minColumn / available;
  const clamped = Math.min(1 - min, Math.max(min, ratio));

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const saved = Number(localStorage.getItem(storageKey));
        if (saved > 0 && saved < 1) setRatio(saved);
      } catch { /* The preference is optional. */ }
    });
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (area.current) observer.observe(area.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [storageKey]);

  function saveRatio(value: number) {
    setRatio(value);
    try { localStorage.setItem(storageKey, String(value)); } catch { /* The preference is optional. */ }
  }

  function pointerRatio(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (active?.pointer !== event.pointerId || !area.current) return;
    const rect = area.current.getBoundingClientRect();
    return Math.min(1 - min, Math.max(min, (event.clientX - rect.left - active.offset) / (rect.width - handleWidth)));
  }

  function stop(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return <div className={styles.workContainer} data-gym={gym || undefined}>
    <div ref={area} className={styles.workArea} data-split={material !== null} data-dragging={dragging}
      style={{
        "--mock-material-share": `${clamped * 100}%`,
        "--mock-material-adjustment": `${clamped * handleWidth}px`,
        "--mock-min-column": `${minColumn}px`,
        "--mock-divider-width": `${handleWidth}px`,
      } as CSSProperties}>
      {material !== null ? <section key="material" id={materialId} data-mock-material className={styles.material} aria-label={gym ? "Đoạn văn đọc hiểu" : "Ngữ liệu"} tabIndex={gym ? 0 : undefined}>{material}</section> : null}
      {material !== null ? <div key="separator" className={styles.separator} tabIndex={0} role="separator"
        aria-label={gym ? "Độ rộng đoạn văn đọc hiểu" : "Độ rộng cột ngữ liệu. Dùng phím mũi tên để chỉnh, Home để đặt lại"}
        aria-orientation="vertical" aria-controls={materialId}
        aria-valuenow={Math.round(clamped * 100)} aria-valuemin={Math.round(min * 100)} aria-valuemax={Math.round((1 - min) * 100)}
        aria-valuetext={Math.round(clamped * 100) + "%"}
        onPointerDown={event => {
          if (event.button !== 0 || drag.current) return;
          event.preventDefault();
          if (gym) event.currentTarget.focus({ preventScroll: true });
          drag.current = { pointer: event.pointerId, offset: event.clientX - event.currentTarget.getBoundingClientRect().left };
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
        }}
        onPointerMove={event => {
          const value = pointerRatio(event);
          if (value !== undefined) setRatio(value);
        }}
        onPointerUp={event => {
          const value = pointerRatio(event);
          if (value !== undefined) saveRatio(value);
          stop(event);
        }}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onDoubleClick={() => saveRatio(defaultRatio)}
        onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home") return;
          event.preventDefault();
          const step = event.key === "ArrowLeft" ? -0.03 : 0.03;
          saveRatio(event.key === "Home" ? defaultRatio : Math.min(1 - min, Math.max(min, clamped + step)));
        }} /> : null}
      {children}
    </div>
  </div>;
}
