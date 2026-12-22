"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MockPrompt } from "@/components/contests/MockDesk";
import { MockQuestionInput } from "@/components/contests/MockQuestionInput";
import { ReviewAnswer } from "@/components/contests/MockReview";
import type { LearnerContestPractice } from "@/lib/gym/contest-projection";
import type { ContestPracticeGrade } from "@/lib/gym/contest-practice-grading.server";
import { catalogHref, formatPracticeScore } from "@/lib/gym/catalog";
import type { MockAnswers } from "@/lib/timed-mock/paper";
import { answerProgress } from "@/lib/timed-mock/progress";
import { getSafeSessionStorage } from "@/lib/writing-draft";
import type { MockReviewStatus } from "@/lib/timed-mock/review";

const statuses: Record<MockReviewStatus, string> = {
  correct: "Đúng", partial: "Đúng một phần", incorrect: "Sai", blank: "Bỏ trống",
  unscored: "Không tính điểm", graded: "Đã chấm", pending: "Chờ chấm",
};

export function ContestPracticeForm({ practice, practiceHref, fromWriting, signedIn, draftKey, initialGrade, previousScore, submit }: {
  practice: LearnerContestPractice;
  practiceHref: string;
  fromWriting: boolean;
  signedIn: boolean;
  draftKey: string;
  initialGrade?: ContestPracticeGrade;
  previousScore?: { score: number; max: number };
  submit: (token: string, answers: MockAnswers) => Promise<{ error?: string; grade?: ContestPracticeGrade; saved?: boolean }>;
}) {
  const { title, section, level, format, bank } = practice;
  const base = fromWriting ? "/gym/writing" : "/gym/" + bank;
  const backHref = catalogHref(base, { level, format: [format] });
  const router = useRouter();
  const [answers, setAnswers] = useState<MockAnswers>({});
  const [grade, setGrade] = useState(initialGrade);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const submissionToken = useRef<string | null>(null);
  const edited = useRef(false);
  const hasMaterial = Boolean(section.passage || section.supplementalPassage || section.numberedLines || section.wordBank || section.sharedOptions);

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
  const gradeScore = grade && formatPracticeScore(grade.score, grade.max);
  const oldScore = previousScore && formatPracticeScore(previousScore.score, previousScore.max);

  return <section className="mx-auto grid w-full min-w-0 max-w-6xl gap-6">
    <header className="page-intro">
      <Link href={backHref} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">Về kho bài luyện</Link>
      <h1 className="page-title">{title}</h1>
      <p className="mt-2 text-sm tabular-nums text-ink-soft">{grade || previousScore ? `${section.questions.length} câu` :
        `Đã trả lời ${answered}/${section.questions.length} câu`}</p>
      {bank === "reading" && hasMaterial ? <a href="#cau-hoi" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline lg:hidden">Đến câu hỏi</a> : null}
    </header>
    {previousScore ? <section className="grid gap-3 rounded-xl border border-line bg-panel p-4">
      <h2 className="section-title">Kết quả · {oldScore ? oldScore + " điểm" : "Không tính điểm"}</h2>
      <p>Bài luyện đã cập nhật. Bạn vẫn có thể xem điểm của lượt nộp này.</p>
      <Link className="btn btn-secondary justify-self-start" href={practiceHref}>Làm lại bài</Link>
    </section> : null}
    {grade ? <section className="grid gap-3 rounded-xl border border-line bg-panel p-4">
      <h2 ref={resultHeading} tabIndex={-1} className="section-title scroll-mt-24">Kết quả · {gradeScore ? gradeScore + " điểm" : "Không tính điểm"}</h2>
      {saved ? <p role="status" className="text-sm text-ink-soft">Đã lưu lượt nộp.</p> : null}
      {initialGrade ? <Link className="btn btn-secondary justify-self-start" href={practiceHref}>Làm lại bài</Link> :
        <button type="button" className="btn btn-secondary justify-self-start" onClick={() => {
          submissionToken.current = null;
          setAnswers({}); setGrade(undefined); setError(""); setSaved(false);
          requestAnimationFrame(() => document.getElementById("contest-practice-first")?.focus());
        }}>Làm lại bài</button>}
    </section> : null}
    {!previousScore ? <div className={hasMaterial ? "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "grid min-w-0 gap-3"}>
      {section.instructions || hasMaterial ? <aside id="ngu-lieu" aria-label="Hướng dẫn và ngữ liệu" lang="en" tabIndex={hasMaterial ? 0 : undefined}
        className={`grid min-w-0 gap-4 rounded-xl border border-line bg-paper p-3 leading-relaxed wrap-anywhere scroll-mt-24 sm:p-5 ${hasMaterial ? "lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto" : ""}`}>
        {section.instructions ? <p className="whitespace-pre-line"><MockPrompt text={section.instructions} /></p> : null}
        {[section.passage, section.supplementalPassage].map((passage, index) => passage
          ? <p key={index} className="whitespace-pre-wrap"><MockPrompt text={passage} /></p> : null)}
        {section.numberedLines ? <ol start={0} className="list-decimal space-y-2 pl-6">
          {section.numberedLines.map((line, index) => <li key={index}><MockPrompt text={line} /></li>)}
        </ol> : null}
        {section.wordBank ? <dl className="grid gap-2">
          {section.wordBank.map(row => <div key={row.label} className="flex flex-wrap gap-x-2"><dt className="font-semibold">{row.label}</dt><dd>{row.words.join(" · ")}</dd></div>)}
        </dl> : null}
        {section.sharedOptions ? <ul className="grid gap-1">
          {section.sharedOptions.map(option => <li key={option.id}><strong>{option.id.toUpperCase()}.</strong> <MockPrompt text={option.text} /></li>)}
        </ul> : null}
      </aside> : null}
      <form id="cau-hoi" className="grid min-w-0 scroll-mt-24 gap-4" onSubmit={async event => {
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
            setSaved(Boolean(result.saved));
            if (result.saved) router.refresh();
            requestAnimationFrame(() => resultHeading.current?.focus());
          } else setError(result.error ?? "Chưa thể chấm bài. Hãy thử nộp lại.");
        } catch {
          setError("Chưa thể chấm bài. Hãy kiểm tra kết nối rồi nộp lại.");
        } finally {
          setPending(false);
          submitting.current = false;
        }
      }}>
        {bank === "reading" && hasMaterial ? <a href="#ngu-lieu" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline lg:hidden">Về đoạn đọc</a> : null}
        {section.questions.map((question, index) => {
          const group = section.groups?.find(group => group.first === index + 1);
          const item = grade?.items[question.id];
          return <div key={question.id} className="grid min-w-0 gap-3">
            {group ? <div lang="en" className="grid gap-2 whitespace-pre-wrap wrap-anywhere">
              <p><MockPrompt text={group.instructions} /></p>
              {group.passage ? <p><MockPrompt text={group.passage} /></p> : null}
            </div> : null}
            <fieldset disabled={pending || Boolean(grade)} className="min-w-0 rounded-xl border border-line bg-panel px-3 pb-4 sm:px-5"
              onKeyDown={event => {
                if (question.type !== "choice" || pending || grade || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
                if (!(event.target instanceof HTMLInputElement) || event.target.type !== "radio" || !/^[1-4]$/.test(event.key)) return;
                const choiceIndex = Number(event.key) - 1;
                const choice = question.choices[choiceIndex];
                if (!choice) return;
                event.preventDefault();
                updateAnswer(question.id, choice.id);
                event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]')[choiceIndex]?.focus();
              }}>
              <legend className="flex flex-wrap items-baseline gap-x-2 px-1 font-semibold">Câu {question.number ?? index + 1}
                {item ? <span className={`inline-flex items-center gap-1 text-sm font-normal ${item.status === "correct" ? "text-success" :
                  item.status === "incorrect" ? "text-danger" : "text-ink-soft"}`}>
                  {item.status === "correct" ? <Check className="size-4" aria-hidden="true" /> :
                    item.status === "incorrect" ? <X className="size-4" aria-hidden="true" /> : null}
                  {statuses[item.status]}
                </span> : null}</legend>
              <div className="grid gap-3 wrap-anywhere">
                {question.type === "choice" && question.material ? <p lang="en" className="whitespace-pre-wrap"><MockPrompt text={question.material} /></p> : null}
                <p id={index === 0 ? "contest-practice-first" : undefined} tabIndex={index === 0 ? -1 : undefined}
                  lang="en" className="min-w-0 whitespace-pre-wrap"><MockPrompt text={question.prompt} /></p>
                {item ? <ReviewAnswer question={question} item={item} scoreScale={grade!.scale} /> :
                  <MockQuestionInput question={question} value={answers[question.id]}
                    onChange={answer => updateAnswer(question.id, answer)} />}
              </div>
            </fieldset>
          </div>;
        })}
        {error ? <p role="alert" className="rounded-lg bg-danger-soft p-3 text-danger">{error}</p> : null}
        {!grade ? <div className="grid gap-2 justify-items-start">
          {!signedIn ? <p className="text-sm text-ink-soft">Đăng nhập để lưu điểm và xem lại lượt nộp.</p> : null}
          <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Đang chấm…" : "Nộp bài"}</button>
        </div> : null}
      </form>
    </div> : null}
  </section>;
}
