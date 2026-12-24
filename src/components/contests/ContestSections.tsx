import type { ContestWithProblems } from "@/lib/contests";
import { ContestQuestion, ContestQuestionWorkspace } from "@/components/contests/ContestWorkspace";
import { collectPassages, questionNumber, type ExamQuestion } from "@/components/exam/exam-questions";
import { ListeningQuestion } from "@/components/questions/ListeningQuestion";
import { QuestionRootWord } from "@/components/questions/QuestionRootWord";
import { toLearnerQuestionDTO } from "@/lib/dto/learner-question";
import { projectListeningMediaPresentation } from "@/lib/questions/listening-contract";

function getOptions(options: unknown) {
  if (!Array.isArray(options)) return [];
  return options
    .map((option) => {
      const item = option && typeof option === "object" ? (option as Record<string, unknown>) : {};
      const id = String(item.id ?? item.label ?? "");
      const text = String(item.text ?? "");
      return id ? { id, text } : null;
    })
    .filter((item): item is { id: string; text: string } => Boolean(item));
}

function textQuestion(type: string) {
  return [
    "WORD_FORMATION",
    "OPEN_CLOZE",
    "SHORT_ANSWER",
    "TRIOS_GAPPED_SENTENCES",
    "SENTENCE_TRANSFORMATION",
    "LISTENING_SHORT_ANSWER",
  ].includes(type);
}

// --- Render a single question answer input ---

function QuestionAnswer({
  questionType,
  questionPrompt,
  rootWord,
  isSentenceTransformation,
  keyword,
  targetSentence,
  inputName,
  choice,
}: {
  questionType: string;
  questionPrompt: string | null;
  rootWord: string | null;
  isSentenceTransformation: boolean;
  keyword: string | null;
  targetSentence: string | null;
  inputName: string;
  choice: boolean;
}) {
  if (choice && !rootWord) return null;
  if (isSentenceTransformation) {
    return (
      <div className="mt-3 grid gap-2">
        <span className="text-xs font-semibold text-accent">Viết lại câu — giữ nghĩa, không thêm thông tin</span>
        <p className="text-sm font-semibold leading-7">{questionPrompt}</p>
        {keyword ? (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-soft/60 px-3 py-1.5 text-sm">
            <span className="text-xs font-normal text-ink-soft">Từ bắt buộc</span>
            <span className="font-bold text-foreground">{keyword}</span>
          </span>
        ) : null}
        {targetSentence ? (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-soft/60 px-3 py-1.5 text-sm">
            <span className="text-xs font-normal text-ink-soft">Bắt đầu bằng</span>
            <span className="font-normal italic text-foreground">{targetSentence}</span>
          </span>
        ) : null}
        <textarea name={inputName} aria-label={questionPrompt ?? "Câu trả lời"} rows={3} className="field mt-2 min-h-24 w-full p-3" />
      </div>
    );
  }

  return (
    <>
      {rootWord ? (
        <div className="mb-2">
          <QuestionRootWord question={{ type: questionType as never, prompt: questionPrompt ?? "", rootWord }} />
        </div>
      ) : null}
      {choice ? null : textQuestion(questionType) ? (
        <input name={inputName} aria-label={questionPrompt ?? "Câu trả lời"} className="field min-h-11 w-full" placeholder="Nhập câu trả lời" />
      ) : (
        <textarea name={inputName} aria-label={questionPrompt ?? "Câu trả lời"} className="field min-h-32 w-full p-3" placeholder="Viết câu trả lời" />
      )}
    </>
  );
}

function listeningType(type: string) {
  return type === "LISTENING_MCQ" || type === "LISTENING_SHORT_ANSWER";
}

function sectionNotice(statement: string | null, instructions: string | null) {
  if (!statement && !instructions) return null;
  return (
    <div className="space-y-1 rounded-lg border border-line bg-panel px-3 py-2 text-sm leading-6 text-ink-soft">
      {statement ? <p className="whitespace-pre-line">{statement}</p> : null}
      {instructions && instructions !== statement ? <p className="whitespace-pre-line">{instructions}</p> : null}
    </div>
  );
}

// Problem-backed contests keep the original form field namespace and question widgets.
export function ProblemSection({ contestProblem, problemIndex, questionOffset = 0, attemptId }: {
  contestProblem: ContestWithProblems["problems"][number];
  problemIndex: number;
  questionOffset?: number;
  attemptId?: string;
}) {
  const problem = contestProblem.problem;
  const isSentenceTransformation = problem.questions.some((question) => question.type === "SENTENCE_TRANSFORMATION");
  const items = problem.questions.map((question, index): ExamQuestion => ({
    id: `answer:${problem.id}:${question.id}`,
    number: questionNumber(question.prompt, questionOffset + index + 1),
    prompt: question.prompt,
    options: getOptions(question.options),
  }));
  const passages = collectPassages(problem.questions.map((question, index) => ({
    id: items[index].id,
    passage: listeningType(question.type) ? null : question.passage,
  })));
  if (passages.length === 1) passages[0].questionIds = items.map((item) => item.id);

  return (
    <ContestQuestionWorkspace questions={items} passages={passages} highlightScope={attemptId ? `contest-${attemptId}-problem:${problem.id}` : undefined}
      notice={sectionNotice(problem.statement, problem.instructions)}>
      {problem.questions.map((question, index) => {
        const item = items[index];
        const listening = listeningType(question.type) ? toLearnerQuestionDTO({ ...question, problem: { title: problem.title } }) : null;
        const choice = Boolean(!listening && !isSentenceTransformation && question.prompt && item.options?.length);
        const siblings = passages.length > 1
          ? items.filter((_, otherIndex) => question.passage?.trim() === problem.questions[otherIndex].passage?.trim())
          : items;
        return (
          <ContestQuestion key={item.id} item={item} siblings={siblings}
            prompt={listening || isSentenceTransformation ? undefined : question.prompt}
            choice={choice}>
            {listening ? <ListeningQuestion question={listening} inputName={item.id} /> : question.prompt ? (
              <QuestionAnswer inputName={item.id} questionType={question.type} questionPrompt={question.prompt}
                rootWord={question.rootWord} isSentenceTransformation={isSentenceTransformation} choice={choice}
                keyword={question.keyword} targetSentence={question.targetSentence} />
            ) : null}
          </ContestQuestion>
        );
      })}
      {items.length === 0 ? <p className="p-3 text-sm text-ink-soft">Phần ${problemIndex + 1} chưa có câu hỏi.</p> : null}
    </ContestQuestionWorkspace>
  );
}

export function BuilderSection({ section, globalQuestionOffset, attemptId }: {
  section: {
    id: string;
    title: string;
    skillType: string;
    instructions: string | null;
    audioUrl: string | null;
    passageText: string | null;
    metadata: unknown;
    questions: {
      id: string;
      type: string;
      prompt: string | null;
      optionsJson: unknown;
      rootWord: string | null;
      keyword?: string | null;
      targetSentence?: string | null;
    }[];
  };
  globalQuestionOffset: number;
  attemptId?: string;
}) {
  const isListening = section.questions.some((question) => listeningType(question.type));
  const isSentenceTransformation = section.questions.some((question) => question.type === "SENTENCE_TRANSFORMATION");
  const items = section.questions.map((question, index): ExamQuestion => ({
    id: `sectionAnswer:${section.id}:${question.id}`,
    number: questionNumber(question.prompt, globalQuestionOffset + index + 1),
    prompt: question.prompt,
    options: getOptions(question.optionsJson),
  }));
  const passage = !isListening ? section.passageText?.trim() : null;
  const questions = section.questions.map((question, index) => {
    const item = items[index];
    const choice = Boolean(!isSentenceTransformation && question.prompt && item.options?.length);
    return (
      <ContestQuestion key={item.id} item={item} siblings={items}
        prompt={isSentenceTransformation ? undefined : question.prompt}
        choice={choice}>
        {question.prompt ? (
          <QuestionAnswer inputName={item.id} questionType={question.type} questionPrompt={question.prompt}
            rootWord={question.rootWord} isSentenceTransformation={isSentenceTransformation} choice={choice}
            keyword={question.keyword ?? null} targetSentence={question.targetSentence ?? null} />
        ) : null}
      </ContestQuestion>
    );
  });
  return (
    <ContestQuestionWorkspace questions={items} highlightScope={attemptId ? `contest-${attemptId}-section:${section.id}` : undefined}
      passages={passage ? [{ text: passage, questionIds: items.map((item) => item.id) }] : []}
      listening={isListening ? projectListeningMediaPresentation(section.metadata) : undefined}
      notice={sectionNotice(null, section.instructions)}>
      {questions}
      {items.length === 0 ? <p className="p-3 text-sm text-ink-soft">Phần này chưa có câu hỏi.</p> : null}
    </ContestQuestionWorkspace>
  );
}
