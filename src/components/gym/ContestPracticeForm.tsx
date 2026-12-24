"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { MockPrompt } from "@/components/contests/MockDesk";
import { MockQuestionInput } from "@/components/contests/MockQuestionInput";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { QuestionExplanationPanel } from "@/components/exam/QuestionExplanationPanel";
import { MistakeSaveButton } from "@/components/mistakes/MistakeSaveButton";
import { usedOptions } from "@/components/exam/exam-questions";
import { QuestionCard } from "@/components/questions/QuestionCard";
import { ChoiceOptions } from "@/components/questions/ChoiceOptions";
import { contestPracticeReview, contestPracticeWorkspace } from "@/lib/gym/contest-practice-workspace";
import type { LearnerContestPractice } from "@/lib/gym/contest-projection";
import type { ContestPracticeGrade } from "@/lib/gym/contest-practice-grading.server";
import type { ExplanationAccess } from "@/lib/explanations/contracts";
import { catalogHref, formatPracticeScore } from "@/lib/gym/catalog";
import type { MockAnswers } from "@/lib/timed-mock/paper";
import { answerProgress } from "@/lib/timed-mock/progress";
import { getSafeSessionStorage } from "@/lib/writing-draft";
export function ContestPracticeForm({ practice, practiceHref, fromWriting, signedIn, draftKey, initialGrade, initialExplanationAccess, savedMistakeIds = [], previousScore, submit, history }: {
  practice: LearnerContestPractice;
  practiceHref: string;
  fromWriting: boolean;
  signedIn: boolean;
  draftKey: string;
  initialGrade?: ContestPracticeGrade;
  initialExplanationAccess?: ExplanationAccess;
  savedMistakeIds?: string[];
  history?: ReactNode;
  previousScore?: { score: number; max: number };
  submit: (token: string, answers: MockAnswers) => Promise<{ error?: string; grade?: ContestPracticeGrade; saved?: boolean; explanationAccess?: ExplanationAccess }>;
}) {
  const { title, section, level, format, bank } = practice;
  const base = fromWriting ? "/gym/writing" : "/gym/" + bank;
  const backHref = catalogHref(base, { level, format: [format] });
  const router = useRouter();
  const [answers, setAnswers] = useState<MockAnswers>({});
  const [grade, setGrade] = useState(initialGrade);
  const [explanationAccess, setExplanationAccess] = useState(initialExplanationAccess);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const submissionToken = useRef<string | null>(null);
  const edited = useRef(false);
  const { questions, passages, showSharedBank } = useMemo(() => contestPracticeWorkspace(practice), [practice]);
  const review = useMemo(() => grade ? contestPracticeReview(questions, grade) : null, [questions, grade]);

  useEffect(() => {
    if (initialGrade || previousScore) return;
    const frame = requestAnimationFrame(() => {
      if (edited.current) return;
      try {
        const raw = getSafeSessionStorage(window)?.getItem(draftKey);
        if (!raw) return;
        const draft = JSON.parse(raw) as { answers?: MockAnswers; token?: string };
        if (draft.answers && typeof draft.answers === "object" && !Array.isArray(draft.answers)) {
          setAnswers(draft.answers);
          submissionToken.current = draft.token ?? null;
        }
      } catch { /* An unavailable or invalid draft does not block practice. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, [draftKey, initialGrade, previousScore]);

  function updateAnswer(id: string, answer: MockAnswers[string]) {
    edited.current = true;
    submissionToken.current = null;
    const next = { ...answers, [id]: answer };
    setAnswers(next);
    try {
      const storage = getSafeSessionStorage(window);
      storage?.setItem(draftKey, JSON.stringify({ answers: next }));
    } catch { /* The current form remains usable. */ }
  }

  const answered = section.questions.filter(question => answerProgress(question, answers[question.id]) !== "empty").length;
  const displayAnswers = Object.fromEntries(section.questions.map(({ id, type }) => {
    const value = answers[id];
    return [id, type === "choice" && typeof value === "string" ? value.toUpperCase() : value];
  }));
  const result = grade ?? previousScore;
  const score = result && formatPracticeScore(result.score, result.max);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || grade) return;
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const token = submissionToken.current ?? crypto.randomUUID();
      submissionToken.current = token;
      try { getSafeSessionStorage(window)?.setItem(draftKey, JSON.stringify({ answers, token })); } catch { /* Retry still works in this tab. */ }
      const result = await submit(token, answers);
      if (result.grade) {
        try { getSafeSessionStorage(window)?.removeItem(draftKey); } catch { /* The grade has already been returned. */ }
        setGrade(result.grade);
        setExplanationAccess(result.explanationAccess);
        setSaved(Boolean(result.saved));
        if (result.saved) {
          const url = new URL(practiceHref, window.location.origin);
          url.searchParams.set("submission", token);
          router.replace(url.pathname + url.search, { scroll: false });
        }
        requestAnimationFrame(() => resultHeading.current?.focus());
      } else setError(result.error ?? "Chưa thể chấm bài. Hãy thử nộp lại.");
    } catch {
      setError("Chưa thể chấm bài. Hãy kiểm tra kết nối rồi nộp lại.");
    } finally {
      setPending(false);
      submitting.current = false;
    }
  }

  const stimulus = section.numberedLines || section.wordBank || showSharedBank ? (
    <aside aria-label="Ngữ liệu" lang="en" className="grid gap-4 p-3 leading-relaxed wrap-anywhere sm:p-5">
      {section.numberedLines ? <ol start={0} className="list-decimal space-y-2 pl-6">
        {section.numberedLines.map((line, index) => <li key={index}><MockPrompt text={line} /></li>)}
      </ol> : null}
      {section.wordBank ? <dl className="grid gap-2">
        {section.wordBank.map(row => <div key={row.label} className="flex flex-wrap gap-x-2"><dt className="font-semibold">{row.label}</dt><dd>{row.words.join(" · ")}</dd></div>)}
      </dl> : null}
      {showSharedBank ? <ul className="grid gap-1">
        {section.sharedOptions?.map(({ id, text }) => <li key={id}>
          {text.trim().toUpperCase() === id.toUpperCase()
            ? <strong>{id.toUpperCase()}</strong>
            : <><strong>{id.toUpperCase()}. </strong><MockPrompt text={text} /></>}
        </li>)}
      </ul> : null}
    </aside>
  ) : null;

  return <form className="contents" onSubmit={handleSubmit}>
    <ExamShell title={title} exitHref={backHref} answered={answered} total={questions.length}
      confirmExit={answered > 0 && !result}
      result={result && { score: result.score, total: result.max, label: score ? `${score} điểm` : undefined }}
      headingRef={resultHeading}
      action={
        initialGrade || previousScore || saved ? <Link className="exam-submit btn btn-secondary" href={practiceHref}>Làm lại bài</Link>
          : grade ? <button type="button" className="exam-submit btn btn-secondary" onClick={() => {
            submissionToken.current = null;
            setAnswers({}); setGrade(undefined); setExplanationAccess(undefined); setError(""); setSaved(false);
            requestAnimationFrame(() => resultHeading.current?.focus());
          }}>Làm lại bài</button>
            : <button className="exam-submit btn btn-primary" type="submit" disabled={pending}>{pending ? "Đang chấm…" : "Nộp bài"}</button>
      }>
      {error ? <p role="alert" className="shrink-0 bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      {saved ? <p role="status" className="shrink-0 px-3 py-1 text-sm text-ink-soft">Đã lưu lượt nộp.</p> : null}
      {!signedIn && !result ? <p className="shrink-0 px-3 py-1 text-xs text-ink-soft">Đăng nhập để lưu điểm và xem lại lượt nộp.</p> : null}
      {previousScore ? (
        <section className="mx-auto w-full max-w-3xl p-4">
          <h2 className="section-title">Kết quả đã lưu</h2>
          <p className="mt-2">Bài luyện đã cập nhật. Bạn vẫn có thể xem điểm của lượt nộp này.</p>
        </section>
      ) : (
        <QuestionWorkspace questions={questions} answers={displayAnswers} passages={passages} stimulus={stimulus} review={review} initialReviewFilter="all"
          highlightScope={`gym-section-${practiceHref}`}
          renderReviewAction={({ question }) => {
            const accepted = grade?.items[question.id]?.accepted;
            return explanationAccess && (accepted?.type === "choice" || accepted?.type === "text") ? (
              <QuestionExplanationPanel key={question.id} access={explanationAccess} questionId={question.id} signInNext={practiceHref}
                siblingAction={<MistakeSaveButton access={explanationAccess.kind === "gym" ? explanationAccess : undefined}
                  questionId={question.id} signInNext={practiceHref} initiallySaved={savedMistakeIds.includes(question.id)} />} />
            ) : null;
          }}
          notice={section.instructions ? <p lang="en" className="whitespace-pre-line px-3 py-2 text-sm leading-6"><MockPrompt text={section.instructions} /></p> : null}>
          {section.questions.map((question, index) => {
            const group = section.groups?.find(group => group.first === index + 1);
            const item = questions[index];
            return <div key={question.id} className="grid min-w-0 gap-2">
              {group ? <p lang="en" className="whitespace-pre-line px-2 text-sm"><MockPrompt text={group.instructions} /></p> : null}
              <QuestionCard question={item} prompt={item.prompt} answer={answers[item.id]}>
                {question.type === "choice" && item.options ? (
                  <div onKeyDown={event => {
                    if (pending || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
                    if (!(event.target instanceof HTMLInputElement) || event.target.type !== "radio" || !/^[1-4]$/.test(event.key)) return;
                    const choiceIndex = Number(event.key) - 1;
                    const choice = question.choices[choiceIndex];
                    if (!choice) return;
                    event.preventDefault();
                    updateAnswer(question.id, choice.id);
                    event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]')[choiceIndex]?.focus();
                  }}>
                    <ChoiceOptions options={item.options} formatted name={question.id} label={item.prompt ?? `Câu ${item.number}`}
                      value={displayAnswers[item.id]} disabled={pending} used={usedOptions(item, questions, displayAnswers)}
                      onChange={id => updateAnswer(question.id, id.toLowerCase())} />
                  </div>
                ) : (
                  <fieldset disabled={pending} className="min-w-0">
                    <MockQuestionInput question={question} value={answers[question.id]} onChange={answer => updateAnswer(question.id, answer)} />
                  </fieldset>
                )}
              </QuestionCard>
            </div>;
          })}
        </QuestionWorkspace>
      )}
      {history}
    </ExamShell>
  </form>;
}
