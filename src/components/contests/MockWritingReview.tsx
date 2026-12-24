"use client";

import Link from "next/link";
import { WritingUpgradesView } from "@/components/writing/WritingUpgrades";
import type { WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";
import { Fragment, useEffect, useId, useState } from "react";
import { formatMockWritingPoints } from "@/lib/timed-mock/paper";
import type { LearnerQuestion } from "@/lib/timed-mock/progress";
import type { MockReviewItem } from "@/lib/timed-mock/review";
import type { WritingFeedback } from "@/lib/timed-mock/writing-feedback";
import { countWords } from "@/lib/writing-grader-shared";
import { describeWritingLength, writingParagraphs } from "@/lib/writing-task";
import styles from "./mock-desk.module.css";

type Kind = "error" | "improve" | "praise";
type Note = {
  id: string;
  kind: Kind;
  evidence: WritingFeedback["annotations"][number]["evidence"];
  paragraphId: number | null;
  reason: string;
  revision: string | null;
  requirement?: string;
};
type Selection = { id: string; target: "source" | "note" };

const categories = {
  error: { label: "Lỗi cần sửa", filter: "Lỗi cần sửa" },
  improve: { label: "Gợi ý nâng cấp", filter: "Gợi ý nâng cấp" },
  praise: { label: "Điểm làm tốt", filter: "Điểm tốt" },
} as const;
const kinds = Object.keys(categories) as Kind[];
const requirementLabels = { met: "Đạt", partial: "Một phần", missing: "Còn thiếu" } as const;

function reviewNotes(feedback: WritingFeedback | undefined): Note[] {
  if (!feedback) return [];
  return [
    ...feedback.annotations.map((note, index) => ({
      ...note, id: `annotation-${index}`,
      requirement: feedback.requirements.find(item => item.id === note.requirementId)?.label,
    })),
    ...feedback.strengths.map(({ comment, evidence }, index) => ({
      id: `strength-${index}`, kind: "praise" as const, reason: comment, evidence, revision: null,
      paragraphId: evidence.paragraphId,
    })),
  ].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

function OriginalWriting({ prefix, text, notes, selection, onSelect }: {
  prefix: string;
  text: string;
  notes: Note[];
  selection: Selection | null;
  onSelect: (id: string) => void;
}) {
  const paragraphs = writingParagraphs(text);
  const priority = (note: Note) => note.id === selection?.id ? -1 : kinds.indexOf(note.kind);
  const ordered = [...notes].sort((a, b) => priority(a) - priority(b));
  const target = notes.find(note => note.id === selection?.id && !note.evidence?.span)?.paragraphId;
  return <div lang={paragraphs.length ? "en" : "vi"} className={styles.writingText}>
    {paragraphs.length ? paragraphs.map(({ id, start, text: line }, index) => {
      const end = start + line.length;
      const previous = paragraphs[index - 1];
      const previousEnd = previous ? previous.start + previous.text.length : 0;
      const marks: Array<{ note: Note; start: number; end: number }> = [];
      // Keep each mark clickable. Selecting a card gives its exact span priority
      // over any overlapping mark, without altering the learner's text.
      for (const note of ordered) {
        const span = note.evidence?.paragraphId === id ? note.evidence.span : null;
        if (span && span.start >= start && span.end <= end && span.start < span.end &&
            !marks.some(mark => mark.start < span.end && span.start < mark.end)) {
          marks.push({ note, ...span });
        }
      }
      marks.sort((a, b) => a.start - b.start);
      let cursor = start;
      return <Fragment key={id}>
        {text.slice(previousEnd, start)}
        <span id={`${prefix}-paragraph-${id}`} tabIndex={-1}
          className={styles.writingParagraph} data-selected={target === id || undefined}>
          {marks.map(mark => {
            const before = text.slice(cursor, mark.start);
            cursor = mark.end;
            return <Fragment key={mark.note.id}>{before}<mark data-kind={mark.note.kind}
              data-selected={mark.note.id === selection?.id || undefined} className={styles.writingMark}>
              <a id={`${prefix}-source-${mark.note.id}`} href={`#${prefix}-note-${mark.note.id}`}
                className={styles.writingMarkLink} aria-controls={`${prefix}-note-${mark.note.id}`}
                aria-label={`${categories[mark.note.kind].label} · ${text.slice(mark.start, mark.end)}`}
                onClick={event => { event.preventDefault(); onSelect(mark.note.id); }}>{text.slice(mark.start, mark.end)}</a>
            </mark></Fragment>;
          })}
          {text.slice(cursor, end)}
        </span>
        {index === paragraphs.length - 1 ? text.slice(end) : null}
      </Fragment>;
    }) : "Bỏ trống"}
  </div>;
}

export function MockWritingReview({ question, item, scoreScale, upgrades, revisionHref }: {
  question: Extract<LearnerQuestion, { type: "writing" }>;
  item: MockReviewItem;
  scoreScale: number;
  upgrades?: WritingUpgrades;
  revisionHref?: string;
}) {
  const prefix = useId();
  const [filter, setFilter] = useState<Kind | "all">("all");
  const [selection, setSelection] = useState<Selection | null>(null);
  const { answer, points, grade, feedback, explanation, modelAnswer, rubric, rubricLabel } = item;
  const writing = typeof answer === "object" && "text" in answer ? answer : null;
  const selected = question.choices.find(choice => choice.id === writing?.choice);
  const pointsText = (score: number) => formatMockWritingPoints(score, scoreScale);
  const notes = reviewNotes(feedback);
  const counts = { error: 0, improve: 0, praise: 0 };
  for (const note of notes) counts[note.kind]++;
  const visible = notes.filter(note => filter === "all" || note.kind === filter);

  useEffect(() => {
    if (!selection) return;
    const note = reviewNotes(feedback).find(note => note.id === selection.id);
    if (!note) return;
    const id = selection.target === "note" ? `${prefix}-note-${note.id}`
      : note.evidence?.span ? `${prefix}-source-${note.id}` : `${prefix}-paragraph-${note.paragraphId}`;
    const element = document.getElementById(id);
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [feedback, prefix, selection]);

  return <div className="mt-4 grid min-w-0 gap-5">
    {selected ? <div className="border-b border-line pb-4">
      <h4 className="text-sm font-semibold">Đề đã chọn</h4>
      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm" lang="en">{selected.prompt}</p>
      <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-sm text-ink-soft" lang="en">{selected.instructions}</p>
    </div> : null}
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <section className={styles.writingOriginal} aria-labelledby={`${prefix}-original`}>
        <h4 id={`${prefix}-original`} className="section-title">Bài của bạn</h4>
        <p className="mt-1 text-sm tabular-nums text-ink-soft">{feedback?.wordCount ?? countWords(writing?.text ?? "")} từ
          {item.length ? ` · ${describeWritingLength(item.length)}` : null}
        </p>
        {notes.length ? <div role="group" aria-label="Lọc nhận xét bài viết" className={styles.writingFilters}>
          <button type="button" aria-pressed={filter === "all"} onClick={() => { setFilter("all"); setSelection(null); }}>
            Tất cả ({notes.length})
          </button>
          {kinds.map(kind => <button key={kind} type="button" data-kind={kind} aria-pressed={filter === kind}
            onClick={() => { setFilter(kind); setSelection(null); }}>
            <span aria-hidden="true" />{categories[kind].filter} ({counts[kind]})
          </button>)}
        </div> : null}
        <OriginalWriting prefix={prefix} text={writing?.text ?? ""} notes={visible} selection={selection}
          onSelect={id => setSelection({ id, target: "note" })} />
      </section>

      <div className="grid min-w-0 gap-5 wrap-anywhere">
        <section className="grid gap-2 border-b border-line pb-4">
          <h4 className="section-title">Nhận xét bài viết</h4>
          {item.writingTitle && item.writingTitle !== "Bài viết" ? <p className="text-sm text-ink-soft">{item.writingTitle}</p> : null}
          <p className="font-serif text-2xl font-semibold tabular-nums text-accent-strong">
            {points === null ? "Chưa có điểm" : `${pointsText(points)} / ${pointsText(question.points)} điểm`}
          </p>
          {feedback ? <p className="text-sm leading-relaxed">{feedback.summary}</p>
            : grade ? <p className="text-sm text-ink-soft">Lượt này chỉ có điểm theo tiêu chí.</p> : null}
          {revisionHref ? <Link href={revisionHref} prefetch={false} className="btn btn-secondary justify-self-start">Viết lại từ bản này</Link> : null}
        </section>
        {grade ? <section className="grid gap-3">
          <h4 className="font-semibold">Điểm và nhận xét theo tiêu chí</h4>
          <dl className="grid gap-3">
            {grade.criteria.map(criterion => {
              const comment = feedback?.criteria.find(row => row.id === criterion.id)?.comment;
              return <div key={criterion.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-sm">
                <dt className="font-medium">{criterion.label}</dt>
                <dd className="tabular-nums font-medium">{pointsText(criterion.score)} / {pointsText(criterion.max)}</dd>
                <dd className="col-span-2">
                  <progress aria-label={criterion.label} value={criterion.score} max={criterion.max}
                    className={`${styles.scoreMeter} block`} />
                </dd>
                {comment ? <dd className="col-span-2 text-ink-soft">{comment}</dd> : null}
              </div>;
            })}
          </dl>
        </section> : null}
        {notes.length ? <section className="grid gap-2 border-t border-line pt-4">
          <h4 className="font-semibold">Chi tiết lỗi và gợi ý sửa</h4>
          {visible.length ? <ul className="grid gap-2">{visible.map(note => <li key={note.id}
            id={`${prefix}-note-${note.id}`} tabIndex={-1} data-kind={note.kind} data-selected={note.id === selection?.id || undefined}
            className={styles.writingNote}>
            <span data-kind={note.kind} className={styles.writingBadge}>{categories[note.kind].label}</span>
            {note.evidence ? <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm" lang="en">
              <button type="button" className="text-left underline underline-offset-2"
                onClick={() => setSelection({ id: note.id, target: "source" })}>
                {note.kind === "error" && note.revision ? <del className="decoration-ink-soft"><q>{note.evidence.excerpt}</q></del>
                  : <q>{note.evidence.excerpt}</q>}
              </button>
              {note.revision ? <><span aria-hidden="true">→</span><strong className={styles.writingSuggestion}>{note.revision}</strong></> : null}
            </p> : <>
              {note.requirement ? <p className="mt-2 text-sm font-medium">{note.requirement}</p> : null}
              {note.paragraphId ? <button type="button" className="mt-1 text-sm underline underline-offset-2"
                onClick={() => setSelection({ id: note.id, target: "source" })}>Đoạn {note.paragraphId}</button> : null}
              {note.revision ? <p lang="en" className="mt-1 text-sm font-semibold">{note.revision}</p> : null}
            </>}
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{note.reason}</p>
          </li>)}</ul> : <p role="status" className="text-sm text-ink-soft">Chưa có nhận xét thuộc nhóm này.</p>}
        </section> : null}
        {feedback?.requirements.length ? <section className="border-t border-line pt-4">
          <h4 className="font-semibold">Yêu cầu đề đã đáp ứng</h4>
          <ul className="mt-2 grid gap-2 text-sm">
            {feedback.requirements.map(requirement => <li key={requirement.id}>
              <p className="font-medium">{requirement.label}{requirement.required ? "" : " (khuyến nghị)"} · {requirementLabels[requirement.status]}</p>
              <p className="text-ink-soft">{requirement.comment}</p>
            </li>)}
          </ul>
        </section> : null}
        <WritingUpgradesView upgrades={upgrades} />
        {feedback?.revisionPlan.length ? <section className="border-t border-line pt-4">
          <h4 className="font-semibold">Ưu tiên sửa bài</h4>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
            {feedback.revisionPlan.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
        </section> : null}
        {rubric ? <details className="border-t border-line">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">{rubricLabel ?? "Tiêu chí của đề"}</summary>
          <dl className="grid gap-3 text-sm">
            {rubric.map(criterion => <div key={criterion.id}>
              <dt className="font-medium">{criterion.label} · tối đa {pointsText(criterion.max)} điểm</dt>
              <dd className="text-ink-soft">{criterion.anchors}</dd>
            </div>)}
          </dl>
        </details> : null}
        {explanation ? <p className="whitespace-pre-wrap text-sm">{explanation}</p> : null}
        {modelAnswer ? <details className="border-t border-line">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Bài mẫu của đề</summary>
          <p className="whitespace-pre-wrap text-sm" lang="en">{modelAnswer}</p>
        </details> : null}
      </div>
    </div>
  </div>;
}
