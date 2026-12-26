"use client";

import { Fragment, useRef, useState, type ReactNode } from "react";
import { ExamText } from "./ExamText";
import type { AnswerMap } from "@/lib/problem-types";
import { getGapTargets, splitRemovedParagraphs, type ExamPassage, type ExamQuestion } from "./exam-questions";
import { reviewKeyLabel, reviewOptionLabel, reviewStatusLabels, type ReviewRow } from "./review-model";
import { highlightPieces } from "./passage-highlights";
import { PassageHighlightTools } from "./PassageHighlightTools";
import { usePassageHighlights } from "./use-passage-highlights";

type GapPlacement = { label: string; text: string; start: number; status: ReviewRow["status"] };

function splitPassageMarkers(text: string, markers = /\[\d+\]/g) {
  const parts: { part: string; start: number; marker: boolean }[] = [];
  let start = 0;
  for (const match of text.matchAll(markers)) {
    parts.push({ part: text.slice(start, match.index), start, marker: false });
    parts.push({ part: match[0], start: match.index, marker: true });
    start = match.index + match[0].length;
  }
  parts.push({ part: text.slice(start), start, marker: false });
  return parts;
}

function PassageText({ text, renderText, targets, answers, review, placements, jump }: {
  text: string;
  renderText: (text: string, start: number) => ReactNode;
  targets: Map<number, ExamQuestion>;
  answers: AnswerMap;
  review?: Map<string, ReviewRow>;
  placements?: Map<number, GapPlacement>;
  jump: (id: string) => void;
}) {
  if (!targets.size) return <div className="exam-passage" data-passage-flow>{renderText(text, 0)}</div>;
  return (
    <div className="exam-passage" data-passage-flow>
      {splitPassageMarkers(text).map(({ part, start, marker: isMarker }, index) => {
        if (!isMarker) return <Fragment key={index}>{renderText(part, start)}</Fragment>;
        const target = targets.get(Number(part.slice(1, -1)));
        if (!target) return <Fragment key={index}>{renderText(part, start)}</Fragment>;
        const answer = target.options?.find((option) => option.id === answers[target.id]);
        const row = review?.get(target.id);
        const picked = row ? reviewOptionLabel(row) : undefined;
        const key = row ? reviewKeyLabel(row) : undefined;
        const shortKey = key && key.length <= 6 ? key : undefined;
        const arrow = shortKey ? ` → ${shortKey}` : "";
        const marker = row?.status === "correct" ? `✓${shortKey ? ` ${shortKey}` : ""}`
          : row?.status === "wrong" ? `✕${picked ? ` ${picked}` : ""}${arrow}`
            : row?.status === "blank" ? `—${arrow}` : row ? `?${arrow}` : answer?.id;
        const paragraph = placements?.get(target.number);
        return (
          <Fragment key={index}>
            <button type="button" className={row ? "exam-gap review-gap" : "exam-gap"}
              data-review-tone={row?.status} data-answered={!row && Boolean(answer)}
              aria-label={`Đến câu ${target.number}${row ? `, ${reviewStatusLabels[row.status]}${picked ? `, đã chọn ${picked}` : ""}${shortKey ? `, đáp án ${shortKey}` : ""}` : answer ? `, đã chọn ${answer.id}` : ""}`}
              onClick={() => jump(target.id)}>
              {marker ? `[${target.number} · ${marker}]` : part}
            </button>
            {paragraph ? (
              <aside data-review-tone={paragraph.status} className="review-insertion my-2 rounded-md border-s-2 px-3 py-2">
                <p className="mb-1 text-xs font-semibold">Đoạn {paragraph.label} — Đáp án đúng cho [{target.number}] · {reviewStatusLabels[paragraph.status]}</p>
                <p data-passage-flow>{renderText(paragraph.text, paragraph.start)}</p>
              </aside>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}

export function WorkspacePassage({ passage, questions, answers, review, jump, highlightScope, plainClassName, heading = "Bài đọc", language = "en", markNumberedBlanks }: {
  passage: ExamPassage;
  questions: ExamQuestion[];
  answers: AnswerMap;
  review?: Map<string, ReviewRow>;
  jump: (id: string) => void;
  highlightScope?: string;
  plainClassName?: string;
  heading?: string;
  language?: string;
  markNumberedBlanks?: boolean;
}) {
  const [separated, setSeparated] = useState(false);
  const [insert, setInsert] = useState(false);
  const article = useRef<HTMLElement>(null);
  const annotations = usePassageHighlights(article, highlightScope, passage.text);
  const removed = plainClassName ? null : splitRemovedParagraphs(passage.text);
  const targets = getGapTargets(removed?.passage ?? passage.text, questions.filter((question) => passage.questionIds.includes(question.id)));
  const split = separated && removed;
  const placements = new Map<number, GapPlacement>();
  const used = new Map<string, number[]>();
  if (review && removed) {
    for (const [number, target] of targets) {
      const row = review.get(target.id);
      if (!row) continue;
      const label = (row.correctOptionId ?? reviewKeyLabel(row))?.trim().toUpperCase();
      const paragraph = removed.paragraphs.find((item) => item.label === label);
      if (!paragraph) continue;
      placements.set(number, {
        label: paragraph.label,
        text: paragraph.text,
        start: paragraph.start + paragraph.source.length - paragraph.text.length,
        status: row.status,
      });
      used.set(paragraph.label, [...(used.get(paragraph.label) ?? []), number]);
    }
  }

  function renderText(text: string, start: number, formatted = passage.formatted) {
    return <ExamText text={text} formatted={formatted} renderText={highlightScope ? (part, offset) =>
      highlightPieces(part, start + offset, annotations.highlights).map((piece) => {
        const { highlight } = piece;
        const content = <span data-passage-offset={piece.start}>{piece.text}</span>;
        return highlight ? (
          <mark key={piece.start} data-highlight-color={highlight.color} role="button" tabIndex={0}
            aria-label={`Sửa highlight: ${piece.text}`} onClick={(event) => annotations.edit(highlight, event.currentTarget)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              annotations.edit(highlight, event.currentTarget);
              requestAnimationFrame(() => article.current?.querySelector<HTMLElement>("[data-passage-toolbar] button")?.focus({ preventScroll: true }));
            }}>{content}</mark>
        ) : <Fragment key={piece.start}>{content}</Fragment>;
      }) : undefined} />;
  }

  const annotatedList = removed && used.size > 0 ? (
    <div className="exam-passage">
      <p className="mb-3 font-semibold">{removed.heading}</p>
      {removed.paragraphs.map((entry) => (
        <div className="mb-4 last:mb-0" key={entry.label}>
          {used.has(entry.label) ? (
            <span data-review-tone="correct" className="review-tint mb-1 inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold">
              Đoạn {entry.label} · Đáp án của {used.get(entry.label)?.map((number) => `[${number}]`).join(", ")}
            </span>
          ) : null}
          <p data-passage-flow>{renderText(entry.source, entry.start)}</p>
        </div>
      ))}
    </div>
  ) : null;
  const passageText = (text: string) => <PassageText text={text} renderText={renderText} targets={targets} answers={answers} review={review}
    placements={insert ? placements : undefined} jump={jump} />;

  return (
    <article ref={article} className="flex min-h-0 flex-col" aria-label={heading === "Bài đọc" ? "Đoạn văn" : heading}>
      {highlightScope ? <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <h2 tabIndex={-1} data-passage-heading className="text-sm font-semibold">{heading}</h2>
        {annotations.highlights.length ? <button type="button" className="exam-tool px-2" onClick={() => annotations.remove()}>Xóa highlight</button> : null}
      </div> : null}
      {removed ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-line px-3 py-1">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Cách xem đoạn văn">
            <button type="button" aria-pressed={!separated} onClick={() => setSeparated(false)} className="min-h-9 rounded-md px-2 text-xs font-semibold aria-pressed:bg-accent-soft aria-pressed:text-accent-strong">Đọc liền</button>
            <button type="button" aria-pressed={separated} onClick={() => setSeparated(true)} className="min-h-9 rounded-md px-2 text-xs font-semibold aria-pressed:bg-accent-soft aria-pressed:text-accent-strong">Tách đoạn {removed.range}</button>
          </div>
          {placements.size ? (
            <label className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-xs font-semibold text-accent-strong hover:bg-panel-muted">
              <input type="checkbox" role="switch" checked={insert} onChange={(event) => setInsert(event.target.checked)} className="size-4 accent-accent" />
              Lắp đoạn đúng vào bài
            </label>
          ) : null}
        </div>
      ) : null}
      {plainClassName ? (
        <div className={plainClassName} lang={language} data-passage-flow>
          {markNumberedBlanks ? splitPassageMarkers(passage.text, /\(\d+\)[ \t]*_{2,}/g).map(({ part, start, marker }) => marker
            ? <span key={start} data-listening-blank className="font-semibold whitespace-nowrap text-accent-strong">{renderText(part, start)}</span>
            : <Fragment key={`text-${start}`}>{renderText(part, start)}</Fragment>)
            : renderText(passage.text, 0)}
        </div>
      ) : split ? (
        <div className="grid min-h-0 grid-rows-2">
          <div tabIndex={0} role="region" aria-label="Đoạn văn chính" className="exam-scroll min-h-0 max-md:max-h-[40dvh] max-md:overflow-y-auto">
            {passageText(split.passage)}
          </div>
          <div tabIndex={0} role="region" aria-label={`Các đoạn ${split.range}`} className="exam-scroll min-h-0 border-t border-line max-md:max-h-[40dvh] max-md:overflow-y-auto">
            {annotatedList ?? <div className="exam-passage" data-passage-flow>{renderText(split.removed, passage.text.length - split.removed.length, false)}</div>}
          </div>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Nội dung đoạn văn" className="exam-scroll min-h-0">
          {annotatedList && removed ? <>{passageText(removed.passage)}{annotatedList}</> : passageText(passage.text)}
        </div>
      )}
      {annotations.active ? <PassageHighlightTools key={`${annotations.active.start}-${annotations.active.end}-${Boolean(review)}`}
        selection={annotations.active} review={Boolean(review)} paint={annotations.paint} remove={annotations.remove} close={annotations.close}
        currentColor={annotations.highlights.find(({ id }) => id === annotations.active?.markId)?.color} /> : null}
    </article>
  );
}
