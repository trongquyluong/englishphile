"use client";

import { practiceDirections, questionPromptForGym, readingPromptForPractice } from "@/lib/problems/practice-copy";
import { ListeningPractice } from "./ListeningPractice";
import { QuestionWorkspace } from "@/components/exam/QuestionWorkspace";
import { collectPassages } from "@/components/exam/exam-questions";
import type { AnswerMap, ClientProblem, ClientQuestion } from "@/lib/problem-types";
import { ErrorIdentificationQuestion } from "@/components/questions/ErrorIdentificationQuestion";
import { ListeningQuestion } from "@/components/questions/ListeningQuestion";
import { MultipleChoiceQuestion } from "@/components/questions/MultipleChoiceQuestion";
import { OpenClozeQuestion } from "@/components/questions/OpenClozeQuestion";
import { PronunciationQuestion } from "@/components/questions/PronunciationQuestion";
import { QuestionCard } from "@/components/questions/QuestionCard";
import { SentenceTransformationQuestion } from "@/components/questions/SentenceTransformationQuestion";
import { TriosQuestion } from "@/components/questions/TriosQuestion";
import { WordFormationQuestion } from "@/components/questions/WordFormationQuestion";
import { WritingQuestion } from "@/components/questions/WritingQuestion";
import { questionNumber, usedOptions } from "@/components/exam/exam-questions";

type Props = {
  questions: ReturnType<typeof practiceQuestionItems>;
  problem?: ClientProblem;
  questionType?: ClientProblem["questionType"];
  answers: AnswerMap;
  onChange: (questionId: string, value: unknown) => void;
  disabled?: boolean;
};

const specialized = {
  PRONUNCIATION_ODD_ONE_OUT: PronunciationQuestion,
  WORD_FORMATION: WordFormationQuestion,
  SENTENCE_TRANSFORMATION: SentenceTransformationQuestion,
  ERROR_IDENTIFICATION: ErrorIdentificationQuestion,
  TRIOS_GAPPED_SENTENCES: TriosQuestion,
  WRITING_PROMPT: WritingQuestion,
  LISTENING_MCQ: ListeningQuestion,
  LISTENING_SHORT_ANSWER: ListeningQuestion,
};

export function practiceQuestionItems(questions: ClientQuestion[]) {
  return questions.map((question, index) => ({ ...question, number: questionNumber(question.prompt, index + 1) }));
}

export function orderedQuestions(questions: ClientQuestion[]) {
  return [...questions].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function gymQuestionItems(problem: ClientProblem, preview = false) {
  const ordered = orderedQuestions(problem.questions);
  const reading = problem.skillType === "READING";
  let passage = reading ? ordered.find((question) => question.passage?.trim())?.passage ?? null : null;
  return practiceQuestionItems(ordered.map((question) => {
    if (question.passage?.trim()) passage = question.passage;
    return {
      ...question,
      passage: reading ? passage : question.passage,
      prompt: problem.skillType === "READING"
        ? readingPromptForPractice(problem.slug, problem.sourceTitle ?? problem.title, question.prompt)
        : preview ? question.prompt : questionPromptForGym(problem.slug, question.prompt),
    };
  }));
}

export function QuestionRenderer({ questions, problem, questionType, answers, onChange, disabled }: Props) {
  const directions = problem ? practiceDirections(problem) : [];
  const instruction = directions.length ? (
    <div className="grid gap-1 p-2 text-sm leading-6 text-ink-soft">{directions.map((line) => <p key={line}>{line}</p>)}</div>
  ) : null;
  if (problem?.skillType === "LISTENING" && questions.length && questions.every((q) => q.type === "LISTENING_MCQ" || q.type === "LISTENING_SHORT_ANSWER")) {
    return <ListeningPractice problem={problem} questions={questions} answers={answers} onChange={onChange} disabled={disabled}
      highlightScope={`gym-${problem.id}`} />;
  }
  const readingDirections = [...new Set(questions.flatMap(({ readingTask }) => readingTask?.directions ? [readingTask.directions] : []))];
  const cards = <QuestionCards questions={questions} problem={problem} questionType={questionType} answers={answers} onChange={onChange} disabled={disabled} />;
  return problem ? <QuestionWorkspace questions={questions} answers={answers} passages={collectPassages(questions)}
    highlightScope={`gym-${problem.id}`} notice={instruction}>{readingDirections.map((direction) => <p key={direction} className="px-3 text-sm leading-6 text-ink-soft">{direction}</p>)}{cards}</QuestionWorkspace> : cards;
}

function QuestionCards({ questions, problem, questionType, answers, onChange, disabled }: Props) {
  const passageCount = new Set(questions.map((question) => question.passage?.trim()).filter(Boolean)).size;
  return (
    <div className="grid gap-2">
      {questions.map((question) => {
        const input = { question, value: answers[question.id], onChange, disabled };
        const groupChoice = question.type === "READING_MCQ" || question.type === "GUIDED_CLOZE" || question.type === "MCQ";
        const shortAnswer = question.type === "SHORT_ANSWER" && !question.transformation && !question.options?.length;
        const openCloze = questionType === "OPEN_CLOZE" || (!groupChoice && question.type === "OPEN_CLOZE");
        const Specialized = question.transformation ? SentenceTransformationQuestion : !groupChoice && specialized[question.type as keyof typeof specialized];
        const passage = question.passage?.trim();
        const siblings = question.readingTask
          ? questions.filter((sibling) => sibling.readingTask?.id === question.readingTask?.id)
          : questionType && passageCount <= 1 ? questions
            : passage ? questions.filter((sibling) => sibling.passage?.trim() === passage) : [];
        return (
          <div key={question.id} data-practice-question={question.id}><QuestionCard question={question} answer={input.value} prompt={openCloze || !Specialized ? question.prompt : undefined}>
            {shortAnswer ? (
              <textarea aria-label={problem?.skillType === "SENTENCE_TRANSFORMATION" ? "Câu hoàn chỉnh" : "Câu trả lời"}
                className="field min-h-24 w-full p-3" disabled={disabled}
                value={typeof input.value === "string" ? input.value : ""}
                onChange={(event) => onChange(question.id, event.target.value)} />
            ) : openCloze ? <OpenClozeQuestion {...input} /> : Specialized ? <Specialized {...input} /> : (
              <MultipleChoiceQuestion {...input} used={usedOptions(question, siblings, answers)} />
            )}
          </QuestionCard></div>
        );
      })}
    </div>
  );
}
