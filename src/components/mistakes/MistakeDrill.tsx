"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { MockPrompt } from "@/components/contests/MockDesk";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionExplanationPanel } from "@/components/exam/QuestionExplanationPanel";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import type { ExamPassage } from "@/components/exam/exam-questions";
import type { ReviewQuestion } from "@/components/exam/review-model";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";
import { QuestionCard } from "@/components/questions/QuestionCard";
import type { DrillGrade, DrillStart } from "@/lib/mistakes/drill.server";
import type { DrillFilters } from "@/lib/mistakes/contracts";
import { gymTaskRoute } from "@/lib/diagnostics/weakness-summary";
import type { SubmissionResultPayload } from "@/lib/problem-types";

const dates = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const exit = "/mistakes";

export function MistakeDrill({ category, level, taskType }: DrillFilters) {
  const [start, setStart] = useState<DrillStart>();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [grade, setGrade] = useState<DrillGrade>();
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/mistakes/drill", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
      body: JSON.stringify({ category, level, taskType }),
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!abort.signal.aborted) setStart(data);
    }).catch((error: Error) => {
      if (!abort.signal.aborted) setError(error instanceof TypeError ? "Hãy kiểm tra kết nối rồi thử lại." : error.message);
    });
    return () => abort.abort();
  }, [category, level, taskType, reloadKey]);

  const workspace = useMemo(() => {
    const passages = new Map<string, ExamPassage>();
    const questions: ReviewQuestion[] = (start?.questions ?? []).map((question, index) => {
      if (question.passage) {
        const group = passages.get(question.passage);
        if (group) group.questionIds.push(question.id);
        else passages.set(question.passage, { text: question.passage, questionIds: [question.id], formatted: true });
      }
      return { id: question.id, number: index + 1, prompt: question.prompt, formatted: true,
        options: question.type === "choice" ? question.choices : undefined };
    });
    return { questions, passages: [...passages.values()] };
  }, [start]);

  const review: SubmissionResultPayload | undefined = useMemo(() => grade ? {
    status: "ACCEPTED", score: grade.score, total: grade.items.length, listeningTranscripts: [],
    answers: grade.items.map(item => ({
      questionId: item.id, isCorrect: item.correct, studentAnswer: item.answer || null,
      correctOptionId: item.key.type === "choice" ? item.key.choices[0]?.id : undefined,
      correctOptionIds: item.key.type === "choice" ? item.key.choices.map(choice => choice.id) : undefined,
      correctAnswer: item.key.type === "text" ? item.key.variants.join(" / ") : undefined,
      explanation: item.explanation, feedback: "",
    })),
  } : undefined, [grade]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!start?.session || sending.current || grade) return;
    sending.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/mistakes/drill/submit", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: start.session, answers }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error);
      else {
        setGrade(data);
        requestAnimationFrame(() => heading.current?.focus());
      }
    } catch {
      setError("Hãy kiểm tra kết nối rồi thử nộp lại.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  if (!start?.session) return <section className="mx-auto w-full max-w-2xl space-y-4 py-8">
    <h1 className="page-title">Ôn lại câu sai</h1>
    <p role="status" className="text-ink-soft">{error || (taskType
      ? (start ? "Bạn không còn câu đang theo dõi thuộc dạng này." : "Đang chọn câu theo dạng bài…")
      : (start ? "Chưa có câu đến hạn phù hợp với bộ lọc." : "Đang chọn câu đến hạn…"))}</p>
    <div className="flex flex-wrap gap-2">
      <Link href={exit} className="btn btn-secondary">Về Sổ lỗi sai</Link>
      {taskType && start ? <Link href={gymTaskRoute(taskType)} className="btn btn-primary">Chọn câu mới trong Gym</Link> : null}
      {error ? <button type="button" className="btn btn-primary" onClick={() => { setError(""); setReloadKey(value => value + 1); }}>Thử chọn lại</button> : null}
    </div>
  </section>;

  return <form className="contents" onSubmit={submit}>
    <ExamShell title="Ôn lại câu sai" exitHref={exit} exitLabel="Về Sổ lỗi sai" headingRef={heading}
      answered={Object.values(answers).filter(value => value.trim()).length} total={workspace.questions.length}
      confirmExit={!grade && Object.values(answers).some(value => value.trim())}
      action={grade ? <Link href={exit} className="exam-submit btn btn-secondary">Về Sổ lỗi sai</Link>
        : <button type="submit" className="exam-submit btn btn-primary" disabled={pending}>{pending ? "Đang chấm…" : "Nộp bài"}</button>}
      result={review ? { score: review.score ?? 0, total: workspace.questions.length } : undefined}>
      {error ? <p role="alert" className="shrink-0 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <QuestionWorkspace questions={workspace.questions} passages={workspace.passages} answers={answers} review={review} initialReviewFilter="all" highlightScope="mistake-drill"
        renderReviewAction={({ question }) => {
          const item = grade?.items.find(item => item.id === question.id);
          return grade && item ? <>
            <p className="mt-2 text-sm text-ink-soft">{item.status === "MASTERED" ? "Đã làm chủ câu này." : "Ôn lại từ " + dates.format(new Date(item.nextReviewAt)) + "."}</p>
            <QuestionExplanationPanel access={{ kind: "mistake", receipt: grade.receipt }} questionId={question.id} signInNext="/mistakes/drill" />
          </> : null;
        }}>
        {start.questions.map((question, index) => {
          const display = workspace.questions[index];
          const answer = answers[question.id] ?? "";
          const update = (value: string) => setAnswers(previous => ({ ...previous, [question.id]: value }));
          return <QuestionCard key={question.id} question={display} prompt={display.prompt} answer={answer}>
            {question.instructions.length ? <p lang="en" className="mb-2 whitespace-pre-line text-sm text-ink-soft">
              <MockPrompt text={question.instructions.join("\n")} />
            </p> : null}
            {question.audio ? <audio aria-label="Bản ghi câu hỏi" className="mb-2 w-full" controls preload="none" src={question.audio} /> : null}
            {question.type === "choice" ? <ChoiceOptions options={question.choices} label={`Phương án câu ${index + 1}`}
              name={question.id} value={answer} onChange={update} formatted disabled={pending} /> : <>
              {question.wordBank?.length ? <dl className="mb-2 text-sm" lang="en">{question.wordBank.map(row => (
                <div key={row.label}><dt className="font-semibold">{row.label}</dt><dd>{row.words.join(", ")}</dd></div>
              ))}</dl> : null}
              <label className="grid gap-1 text-sm font-semibold">
                {question.wordLimit ? `Tối đa ${question.wordLimit} từ` : `Câu trả lời cho câu ${index + 1}`}
                {question.requiredWord ? <span className="text-ink-soft">Giữ nguyên từ <strong lang="en">{question.requiredWord}</strong></span> : null}
                <span className="flex flex-wrap items-baseline gap-2" lang="en">
                  {question.gap?.prefix && <span>{question.gap.prefix}</span>}
                  <input className="field min-h-11 min-w-0 flex-1 px-3 text-base" value={answer} maxLength={500}
                    disabled={pending} onChange={event => update(event.target.value)} />
                  {question.gap?.suffix && <span>{question.gap.suffix}</span>}
                </span>
              </label>
              {question.cleanLine ? <button type="button" className="btn btn-secondary mt-2" aria-pressed={answer === "✓"}
                disabled={pending} onClick={() => update(answer === "✓" ? "" : "✓")}>Dòng đúng</button> : null}
            </>}
          </QuestionCard>;
        })}
      </QuestionWorkspace>
    </ExamShell>
  </form>;
}
