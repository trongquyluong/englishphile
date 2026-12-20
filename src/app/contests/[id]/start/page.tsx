import Link from "next/link";
import { redirect } from "next/navigation";
import { hasTimedMock } from "@/lib/timed-mock/feature";
import type { ContestAttempt } from "@prisma/client";
import { Clock, Eye } from "lucide-react";
import { startContestAction, submitContestAction } from "@/app/contests/actions";
import { TimedContestForm } from "@/components/contests/TimedContestForm";
import { ContestSubmitBar } from "@/components/contests/ContestSubmitBar";
import { ListeningMediaPlayer } from "@/components/questions/ListeningMediaPlayer";
import { ListeningQuestion } from "@/components/questions/ListeningQuestion";
import { QuestionRootWord } from "@/components/questions/QuestionRootWord";
import { isContentAdminUser, requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import {
  ContestAttemptUnavailable, contestContentChangedMessage, contestDraftFields, contestQuestionVersion,
  expiredContestWithoutSnapshotMessage, findContestByIdOrSlug, getContestAvailability, getContestPlayableCounts,
  hasTimedContestSnapshot, loadContestAttempt, submitContestAttempt,
  type ContestWithProblems,
} from "@/lib/contests";
import { toLearnerQuestionDTO } from "@/lib/dto/learner-question";
import { getContestAttemptAccess } from "@/lib/security/access-grant";
import { projectListeningMediaPresentation } from "@/lib/questions/listening-contract";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// --- Answer input helpers ---

function getOptions(options: unknown) {
  if (!Array.isArray(options)) return [];
  return options
    .map((option) => {
      const item = option && typeof option === "object" ? (option as Record<string, unknown>) : {};
      const id = String(item.id ?? item.label ?? "");
      const text = String(item.text ?? "");
      return id && text ? { id, text } : null;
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
  questionId,
  questionType,
  questionPrompt,
  options,
  rootWord,
  isSentenceTransformation,
  keyword,
  targetSentence,
  inputPrefix,
}: {
  questionId: string;
  questionType: string;
  questionPrompt: string | null;
  options: { id: string; text: string }[];
  rootWord: string | null;
  isSentenceTransformation: boolean;
  keyword: string | null;
  targetSentence: string | null;
  inputPrefix: string;
}) {
  const inputName = `${inputPrefix}:${questionId}`;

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
        <textarea name={inputName} rows={3} className="field mt-2 min-h-24 w-full p-3" />
      </div>
    );
  }

  return (
    <>
      <p className="mt-3 text-sm font-semibold leading-7">{questionPrompt}</p>
      {rootWord ? (
        <div className="mt-2">
          <QuestionRootWord question={{ type: questionType as never, prompt: questionPrompt ?? "", rootWord }} className="bg-panel" />
        </div>
      ) : null}
      {options.length ? (
        <div className="mt-3 grid gap-2">
          {options.map((option) => (
            <label key={option.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-panel px-4 text-sm shadow-[inset_0_0_0_1px_var(--line-strong)] transition-colors duration-150 hover:bg-accent-soft/40">
              <input type="radio" name={inputName} value={option.id} className="accent-[var(--accent)]" />
              <span className="font-semibold">{option.id}.</span>
              <span>{option.text}</span>
            </label>
          ))}
        </div>
      ) : textQuestion(questionType) ? (
        <input name={inputName} className="field mt-3 min-h-11 w-full" placeholder="Nhập câu trả lời" />
      ) : (
        <textarea name={inputName} className="field mt-3 min-h-32 w-full p-3" placeholder="Viết câu trả lời" />
      )}
    </>
  );
}

// --- Render problem-based section (backwards compatible) ---

export function ProblemSection({
  contestProblem,
  problemIndex,
}: {
  contestProblem: ContestWithProblems["problems"][number];
  problemIndex: number;
}) {
  const isSentenceTransformation = contestProblem.problem.questions.some((q) => q.type === "SENTENCE_TRANSFORMATION");

  return (
    <section className="min-w-0 border-y border-line bg-panel px-4 py-5 sm:px-6 sm:py-7">
      <p className="text-xs font-semibold text-accent">{contestProblem.section}</p>
      <h2 className="mt-2 text-xl font-semibold text-balance">
        {problemIndex + 1}. {contestProblem.problem.title}
      </h2>
      {contestProblem.problem.statement ? (
        <p className="mt-2 text-sm leading-6 text-ink-soft">{contestProblem.problem.statement}</p>
      ) : null}
      {contestProblem.problem.instructions ? (
        <p className="mt-2 text-sm leading-6 text-ink-soft">{contestProblem.problem.instructions}</p>
      ) : null}

      <div className="mt-5 grid gap-4">
        {contestProblem.problem.questions.map((question, questionIndex) => {
          const options = getOptions(question.options);
          const listeningQuestion =
            question.type === "LISTENING_MCQ" ||
            question.type === "LISTENING_SHORT_ANSWER"
              ? toLearnerQuestionDTO({
                  ...question,
                  problem: { title: contestProblem.problem.title },
                })
              : null;
          return (
            <article key={question.id} className="rounded-2xl bg-panel-muted p-4">
              <p className="text-sm font-semibold">Câu {questionIndex + 1}</p>
              {listeningQuestion ? (
                <div className="mt-3">
                  <ListeningQuestion
                    question={listeningQuestion}
                    inputName={`answer:${contestProblem.problem.id}:${question.id}`}
                  />
                </div>
              ) : question.prompt ? (
                <QuestionAnswer
                  questionId={question.id}
                  questionType={question.type}
                  questionPrompt={question.prompt}
                  options={options}
                  rootWord={question.rootWord}
                  isSentenceTransformation={isSentenceTransformation}
                  keyword={question.keyword}
                  targetSentence={question.targetSentence}
                  inputPrefix={`answer:${contestProblem.problem.id}`}
                />
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

// --- Render section-based content (standalone questions from ContestBuilder) ---

export function BuilderSection({
  section,
  globalQuestionOffset,
}: {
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
      keyword: string | null;
      targetSentence: string | null;
    }[];
  };
  globalQuestionOffset: number;
}) {
  const isListening = section.questions.some(
    (question) => question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER",
  );
  const isReading = section.skillType === "READING";
  const isSentenceTransformation = section.questions.some((q) => q.type === "SENTENCE_TRANSFORMATION");
  const questions = (
    <div className="mt-5 grid gap-4">
      {section.questions.map((question, qIndex) => {
        const options = getOptions(question.optionsJson);
        const globalNum = globalQuestionOffset + qIndex + 1;
        return (
          <article key={question.id} className="rounded-2xl bg-panel-muted p-4">
            <p className="text-sm font-semibold">Câu {globalNum}</p>
            {question.prompt ? (
              <QuestionAnswer
                questionId={question.id}
                questionType={question.type}
                questionPrompt={question.prompt}
                options={options}
                rootWord={question.rootWord}
                isSentenceTransformation={isSentenceTransformation}
                keyword={question.keyword}
                targetSentence={question.targetSentence}
                inputPrefix={`sectionAnswer:${section.id}`}
              />
            ) : null}
          </article>
        );
      })}
      {section.questions.length === 0 && (
        <p className="rounded-2xl bg-panel-muted p-4 text-sm text-ink-soft">Section này chưa có câu hỏi.</p>
      )}
    </div>
  );

  return (
    <section className="min-w-0 border-y border-line bg-panel px-4 py-5 sm:px-6 sm:py-7">
      {/* Section header */}
      <div className="flex items-center gap-2">
        <p className="text-xs font-semibold text-accent">{section.title}</p>
        {isListening ? <span className="rounded-full bg-panel-muted px-2 py-0.5 text-xs">🎧 Nghe</span> : null}
        {isReading ? <span className="rounded-full bg-panel-muted px-2 py-0.5 text-xs">📖 Đọc</span> : null}
      </div>

      {/* Reading passage */}
      {isReading && section.passageText ? (
        <div className="mt-4 rounded-2xl bg-panel p-4 text-sm leading-7 text-ink-soft shadow-[inset_0_0_0_1px_var(--line)]">
          {section.passageText}
        </div>
      ) : null}

      {/* Instructions */}
      {section.instructions ? (
        <p className="mt-3 text-sm leading-6 text-ink-soft italic">{section.instructions}</p>
      ) : null}

      {/* Questions */}
      {isListening ? (
        <div className="mt-4">
          <ListeningMediaPlayer presentation={projectListeningMediaPresentation(section.metadata)}>
            {questions}
          </ListeningMediaPlayer>
        </div>
      ) : questions}
    </section>
  );
}

// --- Main page ---

export default async function ContestStartPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser(returnPath(`/contests/${encodeURIComponent(id)}/start`, query));
  const attemptId = typeof query.attempt === "string" ? query.attempt : "";
  const error = typeof query.error === "string" ? query.error : "";
  const isPreview = query.preview === "1" && isContentAdminUser(user);
  const lookup = await findContestByIdOrSlug(id, { adminPreview: isPreview });
  if (!lookup) redirect("/contests");
  if (hasTimedMock(lookup)) redirect(`/contests/${lookup.slug}/mock`);
  let contest: ContestWithProblems = lookup;

  let renderedAtMs = Date.now();
  // Admin preview renders the candidate view without an attempt; nothing is saved.
  let attempt: ContestAttempt | null = null;
  let deadline: Date | null = null;
  let hasSnapshot = false;
  let version: string | null = null;
  if (!isPreview) {
    if (!attemptId) redirect(`/contests/${contest.slug}`);
    const access = await getContestAttemptAccess(user);
    const authorized = await loadContestAttempt(contest.id, attemptId, user.id, access, "resume");
    if (!authorized) redirect(`/contests/${contest.slug}`);
    ({ contest, attempt } = authorized);
    renderedAtMs = authorized.now.getTime();
    deadline = authorized.deadline;
    hasSnapshot = hasTimedContestSnapshot(attempt);
    version = contestQuestionVersion(contest);
    if (attempt.status === "IN_PROGRESS") {
      const expired = Boolean(deadline && deadline.getTime() <= renderedAtMs);
      if (!hasSnapshot && expired) return (
        <section className="surface grid gap-3 rounded-2xl p-6">
          <h1 className="text-2xl font-semibold">Lượt làm đã hết giờ</h1>
          <p className="text-sm text-ink-soft">{expiredContestWithoutSnapshotMessage}</p>
          <Link href={`/contests/${contest.slug}`} className="btn btn-primary justify-self-start">Quay lại trang đề</Link>
        </section>
      );
      if ((hasSnapshot && expired) || ((hasSnapshot || attempt.questionVersion) && attempt.questionVersion !== version)) {
        try {
          attempt = await submitContestAttempt(contest, attempt.id, user.id, {}, {}, { operation: "read" }, access);
        } catch (error) {
          if (error instanceof ContestAttemptUnavailable) redirect(`/contests/${contest.slug}`);
          throw error;
        }
      }
    }
    if (attempt.status === "CONTENT_CHANGED") {
      const canStart = getContestAvailability(contest).canStart && getContestPlayableCounts(contest).totalQuestions > 0;
      return (
        <section className="surface grid gap-3 rounded-2xl p-6">
          <h1 className="text-2xl font-semibold">Đề đã thay đổi</h1>
          <p className="text-sm text-ink-soft">{contestContentChangedMessage}</p>
          <div className="flex flex-wrap gap-3">
            {canStart ? (
              <form action={startContestAction}>
                <input type="hidden" name="contestId" value={contest.id} />
                <button type="submit" className="btn btn-primary">Bắt đầu lượt mới</button>
              </form>
            ) : null}
            <Link href={`/contests/${contest.slug}`} className="btn btn-ghost">Quay lại trang đề</Link>
          </div>
        </section>
      );
    }
    if (attempt.status !== "IN_PROGRESS") redirect(`/contests/${contest.slug}/result?attempt=${attempt.id}`);
    if (hasSnapshot && attempt.questionVersion !== version) redirect(`/contests/${contest.slug}/start?attempt=${attempt.id}`);
  }

  // Precompute cumulative offsets for section-based questions
  const problemCount = contest.problems.reduce((sum, cp) => sum + cp.problem.questions.length, 0);
  const sectionOffsets = contest.sections.map((section, i) => {
    let offset = problemCount;
    for (let j = 0; j < i; j++) {
      offset += contest.sections[j].questions.length;
    }
    return offset;
  });

  const examContent = (
    <>
      {/* Problem-based content (backwards compatible) */}
      {contest.problems.map((contestProblem, problemIndex) => (
        <ProblemSection key={contestProblem.id} contestProblem={contestProblem} problemIndex={problemIndex} />
      ))}

      {/* Section-based content (standalone questions from ContestBuilder) */}
      {contest.sections.map((section, sectionIndex) => (
        <BuilderSection
          key={section.id}
          section={section as never}
          globalQuestionOffset={sectionOffsets[sectionIndex]}
        />
      ))}
    </>
  );

  return (
    <div className="grid gap-6">
      <header className="page-intro">
        <p className="text-sm font-semibold text-accent">Contest</p>
        <h1 className="page-title">{contest.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2 text-sm text-ink-soft">
          <span className="inline-flex items-center gap-1 rounded-full bg-panel-muted px-2.5 py-1">
            <Clock className="size-4" aria-hidden="true" />
            {contest.durationMinutes ? `${contest.durationMinutes} phút` : "Không giới hạn"}
          </span>
          {attempt ? (
            <span className="rounded-full bg-panel-muted px-2.5 py-1">{hasSnapshot ? "Tự lưu và chốt bài khi hết giờ" : deadline ? "Hãy nộp bài trước khi hết giờ" : "Kết quả được lưu khi nộp bài"}</span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 font-semibold text-accent-strong">
              <Eye className="size-4" aria-hidden="true" />
              Chế độ xem trước
            </span>
          )}
        </div>
      </header>

      {attempt && hasSnapshot && deadline && version ? (
        <TimedContestForm contestId={contest.id} slug={contest.slug} attempt={attempt.id} version={version}
          deadline={deadline.getTime()} serverTime={renderedAtMs} fields={contestDraftFields(attempt.draftFields)}
          revision={attempt.draftRevision ?? 0} action={submitContestAction}>
          {error ? <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
          {examContent}
        </TimedContestForm>
      ) : attempt ? (
        <form action={submitContestAction} className="grid gap-5">
          <input type="hidden" name="contestId" value={contest.id} />
          <input type="hidden" name="attemptId" value={attempt.id} />
          <input type="hidden" name="questionVersion" value={version ?? ""} />
          {error ? <p className="rounded-2xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{error}</p> : null}

          {examContent}

          <ContestSubmitBar
            returnHref={`/contests/${contest.slug}`}
            startedAt={attempt.startedAt.toISOString()}
            durationMinutes={deadline ? (deadline.getTime() - attempt.startedAt.getTime()) / 60_000 : null}
            initialNowMs={renderedAtMs}
          />
        </form>
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-accent-soft/60 px-4 py-3">
            <p className="text-sm font-semibold">
              Bạn đang xem contest ở góc nhìn thí sinh. Câu trả lời trong chế độ này không được lưu hay chấm điểm.
            </p>
            <Link href={`/admin/contests-builder/${contest.id}/edit`} className="btn btn-sm btn-secondary">
              Quay lại builder
            </Link>
          </div>

          {examContent}

          <div className="exam-action-bar">
            <p className="text-sm text-ink-soft">Chế độ xem trước — nút nộp bài bị ẩn.</p>
            <Link href={`/admin/contests-builder/${contest.id}/edit`} className="inline-flex min-h-11 items-center rounded-lg bg-foreground px-5 text-sm font-semibold text-background">
              Quay lại builder
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
