import { Fragment } from "react";
import { formatMockWritingPoints } from "@/lib/timed-mock/paper";
import type { LearnerQuestion } from "@/lib/timed-mock/progress";
import type { MockReviewItem } from "@/lib/timed-mock/review";
import { countWords } from "@/lib/writing-grader-shared";
import { describeWritingLength, writingParagraphs } from "@/lib/writing-task";

const requirementLabels = { met: "Đạt", partial: "Một phần", missing: "Còn thiếu" } as const;

function OriginalWriting({ id, text, item }: { id: string; text: string; item: MockReviewItem }) {
  const paragraphs = writingParagraphs(text);
  const evidence = [...(item.feedback?.annotations ?? []), ...(item.feedback?.strengths ?? [])];
  return <div className="grid gap-2">
    <h4 className="text-sm font-semibold">Bài của bạn</h4>
    <p className="text-xs text-ink-soft">{item.feedback?.wordCount ?? countWords(text)} từ
      {item.length ? ` · ${describeWritingLength(item.length)}` : null}
    </p>
    <div lang={paragraphs.length ? "en" : "vi"} className="whitespace-pre-wrap break-words rounded-lg border border-line p-3 text-sm leading-7">
      {paragraphs.length ? paragraphs.map(({ id: paragraph, start, text: line }, index) => {
        const previous = paragraphs[index - 1];
        const previousEnd = previous ? previous.start + previous.text.length : 0;
        const spans = evidence.flatMap(note =>
          note.evidence?.paragraphId === paragraph && note.evidence.span ? [note.evidence.span] : [],
        ).sort((a, b) => a.start - b.start);
        let cursor = start;
        return <Fragment key={paragraph}>
          {text.slice(previousEnd, start)}
          <span id={`${id}-paragraph-${paragraph}`} tabIndex={-1} className="scroll-mt-24 rounded-sm focus:outline-2 focus:outline-accent">
            {spans.map(span => {
              if (span.end <= cursor) return null;
              const markStart = Math.max(cursor, span.start);
              const before = text.slice(cursor, markStart);
              cursor = span.end;
              return <Fragment key={markStart}>{before}<mark className="rounded bg-warning-soft text-foreground">{text.slice(markStart, span.end)}</mark></Fragment>;
            })}
            {text.slice(cursor, start + line.length)}
          </span>
          {index === paragraphs.length - 1 ? text.slice(start + line.length) : null}
        </Fragment>;
      }) : "Bỏ trống"}
    </div>
  </div>;
}

export function MockWritingReview({ question, item, scoreScale }: {
  question: Extract<LearnerQuestion, { type: "writing" }>;
  item: MockReviewItem;
  scoreScale: number;
}) {
  const { answer, points, grade, feedback, explanation, modelAnswer, rubric, rubricLabel } = item;
  const writing = typeof answer === "object" && "text" in answer ? answer : null;
  const selected = question.choices.find(choice => choice.id === writing?.choice);
  const pointsText = (score: number) => formatMockWritingPoints(score, scoreScale);
  const paragraphAnchor = (id: number) => `#${question.id}-paragraph-${id}`;

  return <div className="mt-4 grid min-w-0 gap-4">
    <div>
      <h4 className="font-semibold">{item.writingTitle}</h4>
      <p className="mt-1 text-sm font-semibold">{points === null ? "Chưa có điểm" : `Điểm · ${pointsText(points)} / ${pointsText(question.points)}`}</p>
      {rubricLabel ? <p className="mt-1 text-xs text-ink-soft">{rubricLabel}</p> : null}
    </div>
    {selected ? <div className="rounded-lg bg-background p-3">
      <h4 className="text-sm font-semibold">Đề đã chọn</h4>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm" lang="en">{selected.prompt}</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-xs text-ink-soft" lang="en">{selected.instructions}</p>
    </div> : null}
    <OriginalWriting id={question.id} text={writing?.text ?? ""} item={item} />
    {feedback ? <section className="rounded-lg border border-line p-3">
      <h4 className="text-sm font-semibold">Yêu cầu đề đã đáp ứng</h4>
      <ul className="mt-2 grid gap-3 text-sm">
        {feedback.requirements.map(requirement => <li key={requirement.id} className="break-words">
          <p className="font-medium">{requirement.label}{requirement.required ? "" : " (khuyến nghị)"} · {requirementLabels[requirement.status]}</p>
          <p className="text-ink-soft">{requirement.comment}</p>
        </li>)}
      </ul>
    </section> : grade ? <p className="text-sm text-ink-soft">Lượt này chưa có nhận xét chi tiết.</p> : null}
    {grade ? <section className="rounded-lg bg-panel-muted p-3">
      <h4 className="text-sm font-semibold">{feedback ? "Điểm và lý do theo tiêu chí" : "Tiêu chí chấm AI"}</h4>
      <dl className="mt-2 grid gap-3 text-sm">
        {grade.criteria.map(criterion => {
          const comment = feedback?.criteria.find(row => row.id === criterion.id)?.comment;
          const annotation = feedback?.annotations.findIndex(note => note.criterionId === criterion.id) ?? -1;
          return <div key={criterion.id} className="grid grid-cols-[1fr_auto] gap-x-2">
            <dt className="font-medium">{criterion.label}</dt>
            <dd className="tabular-nums">{pointsText(criterion.score)} / {pointsText(criterion.max)}</dd>
            {comment ? <dd className="col-span-2 break-words text-ink-soft">{comment} {annotation >= 0
              ? <a href={`#${question.id}-note-${annotation + 1}`} className="underline">Xem góp ý {annotation + 1}</a> : null}</dd> : null}
          </div>;
        })}
      </dl>
    </section> : null}
    {feedback && (feedback.annotations.length > 0 || feedback.strengths.length > 0) ? <section className="rounded-lg border border-line p-3">
      <h4 className="text-sm font-semibold">Nhận xét trên bài</h4>
      {feedback.strengths.length ? <ul className="mt-2 space-y-2 text-sm">
        {feedback.strengths.map(({ comment, evidence }, index) => <li key={index} className="break-words">
          <span className="font-semibold">Điểm làm tốt</span> · {comment}{" "}
          <a href={paragraphAnchor(evidence.paragraphId)} className="underline"><q lang="en">{evidence.excerpt}</q></a>
        </li>)}
      </ul> : null}
      <ol className="mt-2 divide-y divide-line text-sm">
        {feedback.annotations.map(({ evidence, reason, revision, requirementId, kind, paragraphId }, index) => <li
          id={`${question.id}-note-${index + 1}`} tabIndex={-1} className="scroll-mt-24 break-words py-3 focus:outline-2 focus:outline-accent" key={index}>
          <p className="font-semibold">{index + 1}. {kind === "error" ? "Lỗi cần sửa" : "Gợi ý nâng chất lượng"}</p>
          {evidence ? <p className="mt-1"><a href={paragraphAnchor(evidence.paragraphId)} className="underline">
            Đoạn {evidence.paragraphId} · <q lang="en">{evidence.excerpt}</q>
          </a></p> : <p className="mt-1">{feedback.requirements.find(item => item.id === requirementId)?.label}
            {paragraphId ? <> · <a href={paragraphAnchor(paragraphId)} className="underline">Đoạn {paragraphId}</a></> : null}
          </p>}
          <p className="mt-1 text-ink-soft">{reason}</p>
          {revision ? <p className="mt-1"><span className="font-medium">Ví dụ sửa bài</span> · <span lang="en">{revision}</span></p> : null}
        </li>)}
      </ol>
    </section> : null}
    {feedback ? <section className="rounded-lg bg-panel-muted p-3">
      <h4 className="text-sm font-semibold">Ưu tiên sửa</h4>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
        {feedback.revisionPlan.map((step, index) => <li key={index} className="break-words">{step}</li>)}
      </ol>
    </section> : null}
    {rubric ? <details className="rounded-lg bg-panel-muted p-3">
      <summary className="cursor-pointer text-sm font-semibold">{rubricLabel ?? "Tiêu chí của đề"}</summary>
      <dl className="mt-2 grid gap-3 text-sm">
        {rubric.map(criterion => <div key={criterion.id}>
          <dt className="font-medium">{criterion.label} · tối đa {pointsText(criterion.max)} điểm</dt>
          <dd>{criterion.anchors}</dd>
        </div>)}
      </dl>
    </details> : null}
    {explanation ? <p className="whitespace-pre-wrap text-sm">{explanation}</p> : null}
    {modelAnswer ? <details className="rounded-lg bg-panel-muted p-3">
      <summary className="cursor-pointer text-sm font-semibold">Bài mẫu của đề</summary>
      <p className="mt-2 whitespace-pre-wrap text-sm" lang="en">{modelAnswer}</p>
    </details> : null}
  </div>;
}
