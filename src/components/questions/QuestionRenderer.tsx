"use client";

import { gymBankForSkill } from "@/lib/gym/catalog";
import { practiceDirections, questionPromptForGym, readingPromptForPractice } from "@/lib/problems/practice-copy";
import type { AnswerMap, ClientProblem, ClientQuestion } from "@/lib/problem-types";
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
  const questions = [...problem.questions].sort((a, b) => a.orderIndex - b.orderIndex).map(question =>
    gymWorkspace ? { ...question, prompt: questionPromptForGym(problem.slug, question.prompt) } : question,
  );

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

  const lexico = practice && gymBankForSkill(problem.skillType) === "LEXICO";
  if (!lexico && problem.questionType === "GUIDED_CLOZE") {
    return <div className="grid gap-4">{instruction} <GuidedClozeQuestion questions={questions} answers={answers} onChange={onChange} disabled={disabled} /></div>;
  }

  if (!lexico && problem.questionType === "OPEN_CLOZE") {
    return <div className="grid gap-4">{instruction} <OpenClozeQuestion questions={questions} answers={answers} onChange={onChange} disabled={disabled} /></div>;
  }


  function renderQuestion(question: ClientQuestion) {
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

    if (question.type === "SHORT_ANSWER" && !question.transformation) {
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

    if (question.type === "SENTENCE_TRANSFORMATION" || question.transformation) {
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
  }

  if (!lexico) return <div className="grid min-w-0 gap-6">{instruction}{questions.map(question => <div key={question.id} data-practice-question={question.id}>{renderQuestion(question)}</div>)}</div>;

  // A mixed Lexico set can contain a run of cloze questions sharing a passage.
  const groups: ClientQuestion[][] = [];
  const isGuided = (question: ClientQuestion) => question.type === "GUIDED_CLOZE" ||
    (problem.questionType === "GUIDED_CLOZE" && question.type === "MCQ" && Boolean(question.passage));
  for (const question of questions) {
    const group = groups.at(-1);
    const previous = group?.[0];
    if (group && previous?.type === question.type &&
      (isGuided(previous) || question.type === "OPEN_CLOZE") &&
      (!question.passage || question.passage === previous.passage)) {
      group.push(question);
    } else {
      groups.push([question]);
    }
  }

  return (
    <div className="grid min-w-0 gap-6">
      {instruction}
      {groups.map(group => {
        const question = group[0];
        if (isGuided(question)) {
          return <GuidedClozeQuestion key={question.id} questions={group} answers={answers} onChange={onChange} disabled={disabled} singleColumn />;
        }
        if (question.type === "OPEN_CLOZE") {
          return <OpenClozeQuestion key={question.id} questions={group} answers={answers} onChange={onChange} disabled={disabled} singleColumn />;
        }
        return <div key={question.id} data-practice-question={question.id} className="grid gap-2 border-b border-line pb-5">
          {gymWorkspace ? <p className="text-xs font-semibold text-ink-soft">Câu {questions.indexOf(question) + 1}</p> : null}
          {renderQuestion(question)}
        </div>;
      })}
    </div>
  );
}
