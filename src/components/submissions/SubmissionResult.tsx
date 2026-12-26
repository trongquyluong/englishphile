"use client";

import { BookOpen, Check, ChevronDown, CircleHelp, Minus, X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";
import { ListeningTranscriptCard } from "@/components/questions/ListeningTranscriptCard";
import { ScoreSummary } from "./ScoreSummary";
import { QuestionCard } from "@/components/questions/QuestionCard";
import { QuestionRootWord } from "@/components/questions/QuestionRootWord";
import { buildReviewRows, reviewKeyLabel, reviewOptionLabel, reviewStatusLabels, type ReviewRow } from "@/components/exam/review-model";
import type { SubmissionResultPayload } from "@/lib/problem-types";

const icons = { correct: Check, wrong: X, blank: Minus, ungraded: CircleHelp };
const answerLabels: Record<string, string> = {
  part: "Phần đã chọn",
  correction: "Cách sửa",
  thesis: "Luận điểm",
  mainIdea1: "Ý chính thứ nhất",
  mainIdea2: "Ý chính thứ hai",
  vocabulary: "Từ vựng",
  essay: "Bài viết",
};

export function SubmissionResult({ result, rows, isExpanded, toggleExplanation, gym, renderReviewAction, transcriptInWorkspace, sharedOptions }: {
  result: SubmissionResultPayload;
  gym?: boolean;
  transcriptInWorkspace?: boolean;
  sharedOptions?: ReadonlySet<string>;
  rows?: ReviewRow[];
  isExpanded?: (row: ReviewRow) => boolean;
  toggleExplanation?: (row: ReviewRow) => void;
  renderReviewAction?: (row: ReviewRow) => ReactNode;
}) {
  const displayed = rows ?? buildReviewRows(result, []);

  return (
    <>
      {gym && !rows ? <ScoreSummary result={result} gym /> : null}
      {displayed.map((row) => <ReviewedQuestion key={row.question.id} row={row}
        expanded={isExpanded?.(row) ?? row.status !== "correct"} onToggle={toggleExplanation ? () => toggleExplanation(row) : undefined}
        action={renderReviewAction?.(row)} optionsById={sharedOptions?.has(row.question.id)} />)}
      {displayed.length === 0 ? <p className="rounded-lg bg-panel p-3 text-sm text-ink-soft">Không có câu hỏi trong mục này.</p> : null}
      {!transcriptInWorkspace && result.listeningTranscripts.length > 0 ? (
        <div className="grid gap-2">
          {result.listeningTranscripts.map((transcript, index) => (
            <ListeningTranscriptCard key={`${transcript.partLabel ?? "listening"}-${index}`} {...transcript} />
          ))}
        </div>
      ) : null}
    </>
  );
}

function ReviewedQuestion({ row, expanded, onToggle, action, optionsById }: { row: ReviewRow; expanded: boolean; onToggle?: () => void; action?: ReactNode; optionsById?: boolean }) {
  const explanationId = useId();
  const { question, status, studentAnswer, selectedId, correctOptionId, correctOptionIds, correctAnswer, explanation, feedback } = row;
  const Icon = icons[status];
  const picked = reviewOptionLabel(row);
  const key = reviewKeyLabel(row);
  const inlineKey = (status === "wrong" || status === "blank") && key && (correctOptionId || key.length <= 24);
  const showAnswerText = correctAnswer && ((!inlineKey && !correctOptionId) || (correctOptionId && correctAnswer !== key));

  return (
    <QuestionCard question={question} prompt={question.prompt} answer={studentAnswer} status={status} header={
      <>
        <span className="review-tint inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold">
          <Icon size={13} aria-hidden="true" /> {reviewStatusLabels[status]}
        </span>
        {(status === "wrong" && picked) || inlineKey ? (
          <span className="min-w-0 text-xs font-normal break-words text-ink-soft">
            {status === "wrong" && picked ? <>Bạn chọn: <strong>{picked}</strong>{inlineKey ? " → " : null}</> : null}
            {inlineKey ? <>Đáp án: <strong>{key}</strong></> : null}
          </span>
        ) : null}
      </>
    }>
      {question.type && question.prompt && question.rootWord ? (
        <QuestionRootWord question={{ type: question.type, prompt: question.prompt, rootWord: question.rootWord }} className="mb-2" />
      ) : null}
      {!row.reviewUnavailable && question.options?.length ? (
        <ChoiceOptions options={optionsById ? question.options.map(({ id }) => ({ id, text: id })) : question.options} formatted={question.formatted} name={question.id} label={`Các lựa chọn của câu ${question.number}`}
          review={{ selectedId, correctOptionId, correctOptionIds, markedWrong: status === "wrong" }} />
      ) : null}
      {studentAnswer !== undefined && studentAnswer !== null && (!(selectedId || row.selectedLabel && status === "wrong") || typeof studentAnswer === "object") && status !== "blank" ? (
        typeof studentAnswer === "object" ? (
          <dl className="mt-1 grid gap-1 text-sm leading-relaxed">
            {Object.entries(studentAnswer).filter(([, value]) => value.trim()).map(([field, value]) => (
              <div key={field} className="rounded-md bg-panel-muted px-2 py-1.5">
                <dt className="text-xs font-semibold text-ink-soft">{answerLabels[field]}</dt>
                <dd className="whitespace-pre-wrap wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere"><strong>Bài làm:</strong> {String(studentAnswer)}</p>
      ) : null}
      {showAnswerText ? (
        <p className="mt-2 rounded-md bg-panel-muted px-2 py-1.5 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">
          <strong>{question.type === "WRITING_PROMPT" || question.type === "SENTENCE_TRANSFORMATION" ? "Đáp án mẫu:" : "Đáp án:"}</strong> {correctAnswer}
        </p>
      ) : null}
      {!correctOptionId && status !== "blank" ? <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{feedback}</p> : null}
      {row.reviewUnavailable ? <p className="mt-1.5 text-sm text-ink-soft">Chưa có lời giải được lưu cho lượt này.</p> : null}
      {explanation ? (
        <>
          {onToggle ? (
            <button type="button" aria-controls={explanationId} aria-expanded={expanded} onClick={onToggle}
              className="mt-1 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-accent-strong hover:bg-panel-muted">
              {expanded ? "Thu gọn giải thích" : "Xem giải thích"}
              <ChevronDown size={14} className={expanded ? "rotate-180" : undefined} aria-hidden="true" />
            </button>
          ) : null}
          <div id={explanationId} hidden={!expanded} className="mt-1 rounded-lg bg-panel-muted px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-accent-strong"><BookOpen size={14} aria-hidden="true" /> Giải thích</p>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{explanation}</p>
          </div>
        </>
      ) : null}
      {action}
    </QuestionCard>
  );
}
