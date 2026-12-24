"use client";

import { useState } from "react";
import type { AnswerMap, ClientQuestion, SubmissionResultPayload } from "@/lib/problem-types";
import { ExamShell } from "@/components/exam/ExamShell";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { collectPassages, isAnswered } from "@/components/exam/exam-questions";
import { practiceQuestionItems, QuestionRenderer } from "@/components/questions/QuestionRenderer";
import { withSubmittedAnswers } from "@/components/exam/review-model";
import { parseSubmissionResult } from "@/lib/submission-result-client";

type PracticeClientProps = {
  questions: ClientQuestion[];
  questionSetVersion: string;
  scopeNotice?: string;
};

export function PracticeClient({ questions, questionSetVersion, scopeNotice }: PracticeClientProps) {
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [result, setResult] = useState<SubmissionResultPayload | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = practiceQuestionItems(questions);
  const passages = collectPassages(questions);
  const answeredCount = questions.filter((question) => isAnswered(answers[question.id])).length;

  const onChange = (questionId: string, value: unknown) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  };

  const submit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/practice/random", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionIds: questions.map((question) => question.id), questionSetVersion, answers }),
      });
      if (response.status === 409) {
        setError("Nội dung đã thay đổi. Hãy tải lại trang để mở phiên luyện mới.");
        return;
      }
      if (!response.ok) throw new Error("Submission unavailable");
      const saved = parseSubmissionResult(await response.json(), questions.map((question) => question.id));
      setResult(withSubmittedAnswers(saved, answers));
      setAnswers({});
    } catch {
      setError("Không thể xác nhận kết quả. Hãy kiểm tra lịch sử trước khi nộp lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ExamShell title="Phiên luyện ngẫu nhiên" exitHref="/problems" answered={answeredCount} total={questions.length}
      confirmExit={answeredCount > 0 && !result} result={result ?? undefined} action={
        result ? (
          <button type="button" onClick={() => setResult(null)} className="exam-submit btn btn-secondary">Làm lại</button>
        ) : (
          <button type="button" onClick={submit} disabled={isSubmitting} className="exam-submit btn btn-primary">
            {isSubmitting ? "Đang chấm…" : "Nộp bài"}
          </button>
        )
      }>
      {error ? <p role="alert" className="bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p> : null}
      {scopeNotice ? <p className="px-3 py-2 text-xs text-ink-soft">{scopeNotice}</p> : null}
      <QuestionWorkspace questions={items} answers={answers} passages={passages} review={result} highlightScope={`random-${questionSetVersion}`}>
        <QuestionRenderer questions={items} answers={answers} onChange={onChange} disabled={isSubmitting} />
      </QuestionWorkspace>
    </ExamShell>
  );
}
