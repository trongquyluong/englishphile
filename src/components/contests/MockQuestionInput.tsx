import type { MockAnswer } from "@/lib/timed-mock/paper";
import type { LearnerQuestion } from "@/lib/timed-mock/progress";
import styles from "./mock-desk.module.css";
import { countWords } from "@/lib/writing-grader-shared";
import { MockPrompt } from "./MockDesk";
import { describeWritingLength } from "@/lib/writing-task";
import { WritingReference } from "@/components/writing/WritingReference";

export function MockQuestionInput({ question, value, onChange }: {
  question: LearnerQuestion;
  value?: MockAnswer;
  onChange: (value: MockAnswer) => void;
}) {
  if (question.type === "choice") return <div className="grid gap-2">
    {question.choices.map(choice => <label key={choice.id} className={styles.option}>
      <input type="radio" name={question.id} value={choice.id} checked={value === choice.id} onChange={() => onChange(choice.id)} />
      <span lang="en">
        {question.number ? <><strong>{choice.id.toUpperCase()}.</strong>{" "}</> : null}<MockPrompt text={choice.text} />
      </span>
    </label>)}
  </div>;
  if (question.type === "correction") {
    const correction = typeof value === "object" && "mistake" in value ? value : { mistake: "", correction: "", line: "" };
    return <div className="grid gap-3 sm:grid-cols-3">
      {question.requireLine ? <label className="grid gap-1">Dòng
        <input className="field p-2" inputMode="numeric" maxLength={3} value={correction.line}
          onChange={event => onChange({ ...correction, line: event.target.value.replace(/\D/g, "") })} />
      </label> : null}
      <label className="grid gap-1">Lỗi
        <input className="field p-2" maxLength={500} value={correction.mistake} onChange={event => onChange({ ...correction, mistake: event.target.value })} />
      </label>
      <label className="grid gap-1">Cách sửa
        <input className="field p-2" maxLength={500} value={correction.correction} onChange={event => onChange({ ...correction, correction: event.target.value })} />
      </label>
    </div>;
  }
  if (question.type === "writing") {
    const writing = typeof value === "object" && "text" in value ? value : { text: "", choice: "" };
    const selected = question.choices.find(choice => choice.id === writing.choice);
    const length = selected?.length ?? question.length;
    const source = selected?.source ?? question.source;
    return <div className="grid gap-3">
      {question.choices.map(choice => <label key={choice.id} className={styles.option}>
        <input className="mt-1.5" type="radio" name={question.id} checked={selected?.id === choice.id}
          onChange={() => onChange({ ...writing, choice: choice.id })} />
        <span className="whitespace-pre-line">{choice.prompt}<span className="mt-2 block text-sm text-ink-soft">{choice.instructions}</span></span>
      </label>)}
      {source ? <WritingReference source={source} report={source.kind === "data"} /> : null}
      <label className="grid gap-1">Bài viết
        <textarea className="field min-h-52 p-3" value={writing.text} maxLength={8000}
          disabled={Boolean(question.choices.length && !selected)}
          onChange={event => onChange({ ...writing, text: event.target.value })} />
      </label>
      <p className="text-sm text-ink-soft">{countWords(writing.text)} từ{length ? ` · ${describeWritingLength(length)}` : null}</p>
    </div>;
  }
  return <div className="grid gap-3">
    <label className="grid gap-1">
      {question.minWords ? `Trả lời từ ${question.minWords} đến ${question.wordLimit} từ`
        : question.wordLimit ? `Trả lời tối đa ${question.wordLimit} từ` : "Câu trả lời"}
      {question.requiredWord ? <span className="text-sm text-ink-soft">Giữ nguyên từ <strong>{question.requiredWord}</strong></span> : null}
      <span className="flex flex-wrap items-baseline gap-2" lang="en">
        {question.gap?.prefix ? <span>{question.gap.prefix}</span> : null}
        <input className="field min-h-11 min-w-0 flex-1 px-3" maxLength={500} value={typeof value === "string" ? value : ""} onChange={event => onChange(event.target.value)} />
        {question.gap?.suffix ? <span>{question.gap.suffix}</span> : null}
      </span>
    </label>
    {question.cleanLine ? <button type="button" className={`${styles.secondary} justify-self-start`}
      aria-pressed={value === "✓"} onClick={() => onChange(value === "✓" ? "" : "✓")}>✓ Dòng đúng</button> : null}
  </div>;
}
