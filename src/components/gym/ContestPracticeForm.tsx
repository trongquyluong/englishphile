"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { MockPrompt } from "@/components/contests/MockDesk";
import { MockQuestionInput } from "@/components/contests/MockQuestionInput";
import { ReviewAnswer } from "@/components/contests/MockReview";
import type { LearnerContestPractice } from "@/lib/gym/contest-projection";
import type { ContestPracticeGrade } from "@/lib/gym/contest-practice-grading.server";
import { catalogHref, formatPracticeScore } from "@/lib/gym/catalog";
import type { MockAnswers } from "@/lib/timed-mock/paper";
import type { MockReviewStatus } from "@/lib/timed-mock/review";

const statuses: Record<MockReviewStatus, string> = {
  correct: "Đúng", partial: "Đúng một phần", incorrect: "Sai", blank: "Bỏ trống",
  unscored: "Không tính điểm", graded: "Đã chấm", pending: "Chờ chấm",
};

export function ContestPracticeForm({ practice, submit }: {
  practice: LearnerContestPractice;
  submit: (answers: MockAnswers) => Promise<{ error?: string; grade?: ContestPracticeGrade }>;
}) {
  const { title, section, level, format } = practice;
  const backHref = catalogHref(format === "transformation" ? "/gym/writing" : "/gym/use-of-english", { level, format: [format] });
  const [answers, setAnswers] = useState<MockAnswers>({});
  const [grade, setGrade] = useState<ContestPracticeGrade>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const hasMaterial = Boolean(section.passage || section.supplementalPassage || section.numberedLines || section.wordBank || section.sharedOptions);

  return <section className="mx-auto grid w-full min-w-0 max-w-6xl gap-6">
    <header className="page-intro">
      <Link href={backHref} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong hover:underline">Về kho bài luyện</Link>
      <h1 className="page-title">{title}</h1>
      <p className="mt-2 text-sm text-ink-soft">{section.questions.length} câu</p>
    </header>
    {grade ? <section className="grid gap-3 rounded-xl border border-line bg-panel p-4">
      <h2 ref={resultHeading} tabIndex={-1} className="section-title scroll-mt-24">Kết quả · {formatPracticeScore(grade.score, grade.max)} điểm</h2>
      <button type="button" className="btn btn-secondary justify-self-start" onClick={() => {
        setAnswers({}); setGrade(undefined); setError("");
        requestAnimationFrame(() => document.getElementById("contest-practice-first")?.focus());
      }}>Làm lại bài</button>
    </section> : null}
    <div className={hasMaterial ? "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : "grid min-w-0 gap-3"}>
      {section.instructions || hasMaterial ? <aside aria-label="Hướng dẫn và ngữ liệu" lang="en"
        className={`grid min-w-0 gap-4 rounded-xl border border-line bg-paper p-3 leading-relaxed wrap-anywhere sm:p-5 ${hasMaterial ? "lg:sticky lg:top-18 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto" : ""}`}>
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
      <form className="grid min-w-0 gap-4" onSubmit={async event => {
        event.preventDefault();
        if (submitting.current || grade) return;
        submitting.current = true;
        setPending(true);
        setError("");
        try {
          const result = await submit(answers);
          if (result.grade) {
            setGrade(result.grade);
            requestAnimationFrame(() => resultHeading.current?.focus());
          } else setError(result.error ?? "Chưa thể chấm bài. Hãy thử nộp lại.");
        } catch {
          setError("Chưa thể chấm bài. Hãy kiểm tra kết nối rồi nộp lại.");
        } finally {
          setPending(false);
          submitting.current = false;
        }
      }}>
        {section.questions.map((question, index) => {
          const group = section.groups?.find(group => group.first === index + 1);
          const item = grade?.items[question.id];
          return <div key={question.id} className="grid min-w-0 gap-3">
            {group ? <div lang="en" className="grid gap-2 whitespace-pre-wrap wrap-anywhere">
              <p><MockPrompt text={group.instructions} /></p>
              {group.passage ? <p><MockPrompt text={group.passage} /></p> : null}
            </div> : null}
            <fieldset disabled={pending || Boolean(grade)} className="min-w-0 rounded-xl border border-line bg-panel px-3 pb-4 sm:px-5">
              <legend className="flex items-baseline gap-2 px-1 font-semibold">Câu {question.number ?? index + 1}
                {item ? <span className="text-sm font-normal text-ink-soft">· {statuses[item.status]}</span> : null}</legend>
              <div className="grid gap-3 wrap-anywhere">
                {question.type === "choice" && question.material ? <p lang="en" className="whitespace-pre-wrap"><MockPrompt text={question.material} /></p> : null}
                <p id={index === 0 ? "contest-practice-first" : undefined} tabIndex={index === 0 ? -1 : undefined}
                  lang="en" className="min-w-0 whitespace-pre-wrap"><MockPrompt text={question.prompt} /></p>
                {item ? <ReviewAnswer question={question} item={item} scoreScale={grade!.scale} /> :
                  <MockQuestionInput question={question} value={answers[question.id]}
                    onChange={answer => setAnswers(previous => ({ ...previous, [question.id]: answer }))} />}
              </div>
            </fieldset>
          </div>;
        })}
        {error ? <p role="alert" className="rounded-lg bg-danger-soft p-3 text-danger">{error}</p> : null}
        {!grade ? <button className="btn btn-primary justify-self-start" type="submit" disabled={pending}>{pending ? "Đang chấm…" : "Nộp bài"}</button> : null}
      </form>
    </div>
  </section>;
}
