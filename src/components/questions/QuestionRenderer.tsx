"use client";

import { practiceDirections, readingPromptForPractice } from "@/lib/problems/practice-copy";
import type { AnswerMap, ClientProblem } from "@/lib/problem-types";
import { ErrorIdentificationQuestion } from "@/components/questions/ErrorIdentificationQuestion";
import { GuidedClozeQuestion } from "@/components/questions/GuidedClozeQuestion";
import { ListeningPractice } from "./ListeningPractice";
import { ListeningQuestion } from "@/components/questions/ListeningQuestion";
import { MultipleChoiceQuestion } from "@/components/questions/MultipleChoiceQuestion";
import { OpenClozeQuestion } from "@/components/questions/OpenClozeQuestion";
import { PronunciationQuestion } from "@/components/questions/PronunciationQuestion";
import { ReadingQuestion } from "@/components/questions/ReadingQuestion";
import { SentenceTransformationQuestion } from "@/components/questions/SentenceTransformationQuestion";
import { TriosQuestion } from "@/components/questions/TriosQuestion";
import { WordFormationQuestion } from "@/components/questions/WordFormationQuestion";
import { WritingQuestion } from "@/components/questions/WritingQuestion";

type Props = {
  problem: ClientProblem;
  answers: AnswerMap;
  onChange: (questionId: string, value: unknown) => void;
  disabled?: boolean;
  practice?: boolean;
  gymWorkspace?: boolean;
};

export function QuestionRenderer({ problem, answers, onChange, disabled, practice = false, gymWorkspace = false }: Props) {
  const questions = [...problem.questions].sort((a, b) => a.orderIndex - b.orderIndex);

  const directions = practice ? practiceDirections(problem) : [];
  const instruction = directions.length ? (
    <div className="grid gap-1 text-sm leading-6 text-ink-soft">
      {directions.map((line) => <p key={line}>{line}</p>)}
    </div>
  ) : null;

  if (gymWorkspace && problem.skillType === "LISTENING" && questions.every((question) => question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER")) {
    return <ListeningPractice questions={questions} answers={answers} onChange={onChange} disabled={disabled} instruction={instruction} />;
  }

  if (problem.questionType === "READING_MCQ" || (problem.skillType === "READING" && questions.some(question => question.readingTask))) {
    return <ReadingQuestion questions={practice ? questions.map(question => ({
      ...question, prompt: readingPromptForPractice(problem.slug, problem.sourceTitle ?? problem.title, question.prompt),
    })) : questions} answers={answers} onChange={onChange} disabled={disabled} instruction={instruction} gymWorkspace={gymWorkspace} />;
  }

  if (problem.questionType === "GUIDED_CLOZE") {
    return <div className="grid gap-4">{instruction} <GuidedClozeQuestion questions={questions} answers={answers} onChange={onChange} disabled={disabled} /></div>;
  }

  if (problem.questionType === "OPEN_CLOZE") {
    return <div className="grid gap-4">{instruction} <OpenClozeQuestion questions={questions} answers={answers} onChange={onChange} disabled={disabled} /></div>;
  }


  return (
    <div className="grid min-w-0 gap-6">
      {instruction}
      {questions.map((question) => {
        if (question.type === "PRONUNCIATION_ODD_ONE_OUT") {
          return (
            <PronunciationQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "WORD_FORMATION") {
          return (
            <WordFormationQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "SHORT_ANSWER") {
          const sentenceBuilding = problem.skillType === "SENTENCE_TRANSFORMATION";
          return (
            <label key={question.id} className="grid gap-3">
              <span className="text-sm font-semibold leading-6 whitespace-pre-line">{question.prompt}</span>
              <span className="text-xs text-ink-soft">
                {sentenceBuilding ? "Dùng các từ gợi ý để viết một câu hoàn chỉnh." : "Nhập câu trả lời."}
              </span>
              <textarea
                aria-label={sentenceBuilding ? "Câu hoàn chỉnh" : "Câu trả lời"}
                className="field min-h-24 p-3"
                value={typeof answers[question.id] === "string" ? answers[question.id] as string : ""}
                disabled={disabled}
                onChange={(event) => {
                  if (!disabled) onChange(question.id, event.target.value);
                }}
              />
            </label>
          );
        }

        if (question.type === "SENTENCE_TRANSFORMATION") {
          return (
            <SentenceTransformationQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "ERROR_IDENTIFICATION") {
          return (
            <ErrorIdentificationQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "TRIOS_GAPPED_SENTENCES") {
          return (
            <TriosQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "WRITING_PROMPT") {
          return (
            <WritingQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        if (question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER") {
          return (
            <ListeningQuestion
              key={question.id}
              question={question}
              value={answers[question.id]}
              onChange={onChange}
              disabled={disabled}
            />
          );
        }

        return (
          <MultipleChoiceQuestion
            key={question.id}
            question={question}
            value={answers[question.id]}
            onChange={onChange}
            disabled={disabled}
          />
        );
      })}
    </div>
  );
}
