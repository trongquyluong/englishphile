"use client";

import { Fragment, useId, useState } from "react";
import type { WritingAnnotation } from "@/lib/writing-grader-shared";

const kinds = {
  error: { label: "Lỗi cần sửa", color: "bg-danger-soft text-danger" },
  improve: { label: "Gợi ý nâng cấp", color: "bg-warning-soft text-warning" },
  praise: { label: "Điểm làm tốt", color: "bg-success-soft text-success" },
} as const;

export function WritingAnnotations({ text, annotations }: { text: string; annotations: WritingAnnotation[] }) {
  const id = useId();
  const [filter, setFilter] = useState<WritingAnnotation["kind"] | "all">("all");
  const [selected, setSelected] = useState<number | null>(null);
  const notes = annotations.map((note, index) => ({ ...note, index }))
    .filter(note => text.slice(note.start, note.end) === note.excerpt && note.start < note.end && note.end <= text.length);
  const visible = notes.filter(note => filter === "all" || filter === note.kind);
  const ordered = [...visible].sort((a, b) => Number(b.index === selected) - Number(a.index === selected) || a.index - b.index);
  const marks: typeof ordered = [];
  for (const note of ordered) {
    if (!marks.some(mark => note.start < mark.end && mark.start < note.end)) marks.push(note);
  }
  marks.sort((a, b) => a.start - b.start);
  const sourceId = (index: number) => `${id}-source-${index}`;
  const noteId = (index: number) => `${id}-note-${index}`;

  function focus(targetId: string) {
    requestAnimationFrame(() => {
      const target = document.getElementById(targetId);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
  }

  return <section className="grid min-w-0 gap-4">
    <h2 className="section-title">Nhận xét trong bài viết</h2>
    <div aria-label="Lọc nhận xét" role="group" className="flex flex-wrap gap-1.5">
      {(["all", "error", "improve", "praise"] as const).map(kind => <button key={kind} type="button"
        aria-pressed={filter === kind} onClick={() => { setFilter(kind); setSelected(null); }}
        className={`min-h-11 rounded-md border px-2 text-sm ${filter === kind ? "border-current font-semibold" : "border-transparent"}
          ${kind === "all" ? "bg-panel-muted" : kinds[kind].color}`}>
        {kind === "all" ? "Tất cả" : kinds[kind].label} ({kind === "all" ? notes.length : notes.filter(note => note.kind === kind).length})
      </button>)}
    </div>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <div lang="en" className="rounded-lg border border-line bg-panel p-3 font-serif text-lg leading-loose whitespace-pre-wrap wrap-anywhere sm:p-5">
        {marks.map((note, index) => <Fragment key={note.index}>
          {text.slice(marks[index - 1]?.end ?? 0, note.start)}
          <mark className={`${kinds[note.kind].color} rounded-sm font-semibold`}>
            <a href={`#${noteId(note.index)}`} id={sourceId(note.index)}
              className="scroll-mt-24 underline decoration-2 underline-offset-4"
              aria-label={`${kinds[note.kind].label} · ${note.excerpt}`}
              onClick={event => { event.preventDefault(); setSelected(note.index); focus(noteId(note.index)); }}>{note.excerpt}</a>
          </mark>
        </Fragment>)}
        {text.slice(marks.at(-1)?.end ?? 0)}
      </div>
      {visible.length ? <ul className="ruled-list min-w-0 bg-panel">
        {visible.map(note => <li key={note.index} id={noteId(note.index)} tabIndex={-1} className="grid scroll-mt-24 gap-1 p-3 text-sm wrap-anywhere">
          <span className={`justify-self-start rounded px-1.5 ${kinds[note.kind].color}`}>{kinds[note.kind].label}</span>
          <button type="button" lang="en" className="min-h-11 justify-self-start text-left underline"
            onClick={() => { setSelected(note.index); focus(sourceId(note.index)); }}><q>{note.excerpt}</q></button>
          {note.revision ? <p lang="en" className="font-semibold">{note.revision}</p> : null}
          <p className="text-ink-soft">{note.reason}</p>
        </li>)}
      </ul> : <p className="text-sm text-ink-soft">Chưa có nhận xét thuộc nhóm này.</p>}
    </div>
  </section>;
}
