"use client";

import { Fragment, useState } from "react";
import { ExamText } from "./ExamText";
import type { AnswerMap } from "@/lib/problem-types";
import { getGapTargets, splitRemovedParagraphs, type ExamPassage, type ExamQuestion } from "./exam-questions";
import { reviewKeyLabel, reviewOptionLabel, reviewStatusLabels, type ReviewRow } from "./review-model";

type GapPlacement = { label: string; text: string; status: ReviewRow["status"] };

function PassageText({ text, formatted, targets, answers, review, placements, jump }: {
  text: string;
  formatted?: boolean;
  targets: Map<number, ExamQuestion>;
  answers: AnswerMap;
  review?: Map<string, ReviewRow>;
  placements?: Map<number, GapPlacement>;
  jump: (id: string) => void;
}) {
  if (!targets.size) return <div className="exam-passage"><ExamText text={text} formatted={formatted} /></div>;
  return (
    <div className="exam-passage">
      {text.split(/(\[\d+\])/g).map((part, index) => {
        if (index % 2 === 0) return <ExamText key={index} text={part} formatted={formatted} />;
        const target = targets.get(Number(part.slice(1, -1)));
        if (!target) return part;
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
                <p><ExamText text={paragraph.text} formatted={formatted} /></p>
              </aside>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}

export function WorkspacePassage({ passage, questions, answers, review, jump }: {
  passage: ExamPassage;
  questions: ExamQuestion[];
  answers: AnswerMap;
  review?: Map<string, ReviewRow>;
  jump: (id: string) => void;
}) {
  const [separated, setSeparated] = useState(false);
  const [insert, setInsert] = useState(false);
  const removed = splitRemovedParagraphs(passage.text);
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
      placements.set(number, { label: paragraph.label, text: paragraph.text, status: row.status });
      used.set(paragraph.label, [...(used.get(paragraph.label) ?? []), number]);
    }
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
          <p><ExamText text={entry.source} formatted={passage.formatted} /></p>
        </div>
      ))}
    </div>
  ) : null;
  const passageText = (text: string) => <PassageText text={text} formatted={passage.formatted} targets={targets} answers={answers} review={review}
    placements={insert ? placements : undefined} jump={jump} />;

  return (
    <article className="flex min-h-0 flex-col" aria-label="Đoạn văn">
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
      {split ? (
        <div className="grid min-h-0 grid-rows-2">
          <div tabIndex={0} role="region" aria-label="Đoạn văn chính" className="exam-scroll min-h-0 max-md:max-h-[40dvh] max-md:overflow-y-auto">
            {passageText(split.passage)}
          </div>
          <div tabIndex={0} role="region" aria-label={`Các đoạn ${split.range}`} className="exam-scroll min-h-0 border-t border-line max-md:max-h-[40dvh] max-md:overflow-y-auto">
            {annotatedList ?? <div className="exam-passage">{split.removed}</div>}
          </div>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Nội dung đoạn văn" className="exam-scroll min-h-0">
          {annotatedList && removed ? <>{passageText(removed.passage)}{annotatedList}</> : passageText(passage.text)}
        </div>
      )}
    </article>
  );
}
