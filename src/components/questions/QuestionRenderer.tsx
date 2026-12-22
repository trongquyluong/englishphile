"use client";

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

export function QuestionRenderer({ questions, questionType, answers, onChange, disabled }: Props) {
  const passageCount = new Set(questions.map((question) => question.passage?.trim()).filter(Boolean)).size;
  return (
    <div className="grid gap-2">
      {questions.map((question) => {
        const input = { question, value: answers[question.id], onChange, disabled };
        const groupChoice = questionType === "READING_MCQ" || questionType === "GUIDED_CLOZE";
        const openCloze = questionType === "OPEN_CLOZE" || (!groupChoice && question.type === "OPEN_CLOZE");
        const Specialized = !groupChoice && specialized[question.type as keyof typeof specialized];
        const passage = question.passage?.trim();
        const siblings = questionType && passageCount <= 1 ? questions
          : passage ? questions.filter((sibling) => sibling.passage?.trim() === passage) : [];
        return (
          <QuestionCard key={question.id} question={question} answer={input.value} prompt={openCloze || !Specialized ? question.prompt : undefined}>
            {openCloze ? <OpenClozeQuestion {...input} /> : Specialized ? <Specialized {...input} /> : (
              <MultipleChoiceQuestion {...input} used={usedOptions(question, siblings, answers)} />
            )}
          </QuestionCard>
        );
      })}
    </div>
  );
}
