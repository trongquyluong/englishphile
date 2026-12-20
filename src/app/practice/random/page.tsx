import { getAuthSecret } from "@/lib/config";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { gymPracticeProblemWhere } from "@/lib/gym/publication";
import { Prisma, type Difficulty, type SkillType } from "@prisma/client";
import { randomInt } from "crypto";
import Link from "next/link";
import { PracticeClient } from "@/components/practice/PracticeClient";
import { requireUser } from "@/lib/auth/session";
import { returnPath } from "@/lib/auth/return-destination";
import {
  learnerQuestionPresentationSelect,
  toLearnerQuestionDTO,
} from "@/lib/dto/learner-question";
import { getLearnerWritingRubrics } from "@/lib/dto/learner-writing-rubric.server";
import { difficultyLabels, difficultyOrder, skillLabels, skillOrder } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function values(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.length > 0) return [value];
  return [];
}

function shuffleWithCrypto<T>(items: T[]) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export default async function RandomPracticePage({ searchParams }: PageProps) {
  const params = await searchParams;
  await requireUser(returnPath("/practice/random", params));
  const started = params.start === "1";
  const selectedSkills = values(params, "skill").filter((skill): skill is SkillType =>
    skillOrder.includes(skill as SkillType),
  );
  const selectedDifficulties = values(params, "difficulty").filter((difficulty): difficulty is Difficulty =>
    difficultyOrder.includes(difficulty as Difficulty),
  );
  const count = Number(params.count ?? 5);
  const take = [5, 10, 20].includes(count) ? count : 5;
  const listeningEnabled = isListeningLearnerEnabled();

  if (!started) {
    return (
      <section className="mx-auto grid w-full max-w-3xl gap-5">
        <div>
          <p className="text-sm font-semibold text-accent">Luyện tập ngẫu nhiên</p>
          <h1 className="page-title">Tạo phiên luyện ngẫu nhiên</h1>
          <p className="mt-2 text-sm text-ink-soft">Chọn kỹ năng, độ khó và số câu để bắt đầu.</p>
        </div>
        <form className="form-sheet grid gap-5 p-4 sm:p-6">
          <input type="hidden" name="start" value="1" />
          <div>
            <p className="text-sm font-semibold">Kỹ năng</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {skillOrder.filter((skill) => listeningEnabled || skill !== "LISTENING").map((skill) => (
                <label key={skill} className="flex min-h-10 items-center gap-2 rounded-md bg-panel px-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
                  <input type="checkbox" name="skill" value={skill} className="accent-[var(--accent)]" />
                  {skillLabels[skill]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold">Độ khó</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {difficultyOrder.map((difficulty) => (
                <label key={difficulty} className="flex min-h-10 items-center gap-2 rounded-md bg-panel px-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
                  <input type="checkbox" name="difficulty" value={difficulty} className="accent-[var(--accent)]" />
                  {difficultyLabels[difficulty]}
                </label>
              ))}
            </div>
          </div>
          <label className="grid gap-2 text-sm font-semibold">
            Số câu
            <select name="count" defaultValue="5" className="min-h-11 rounded-md bg-panel px-3 shadow-[inset_0_0_0_1px_var(--line-strong)]">
              <option value="5">5</option>
              <option value="10">10</option>
              <option value="20">20</option>
            </select>
          </label>
          <button className="min-h-11 rounded-md bg-foreground px-4 text-sm font-semibold text-background" type="submit">
            Bắt đầu
          </button>
        </form>
      </section>
    );
  }

  const baseWhere: Prisma.QuestionWhereInput = {
      contentStatus: "PUBLISHED",
      problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere },
      ...(selectedSkills.length ? { skillType: { in: selectedSkills } } : {}),
      ...(selectedDifficulties.length ? { difficulty: { in: selectedDifficulties } } : {}),
  };
  const { metadata: _metadata, ...metadataFreePresentationSelect } = learnerQuestionPresentationSelect;
  void _metadata;
  const { randomQuestions, questionSetVersion, truncated } = await prisma.$transaction(async (tx) => {
    if (listeningEnabled) {
      const rows = await tx.question.findMany({
        where: baseWhere,
        select: { ...learnerQuestionPresentationSelect, reviewRevision: true, problem: { select: { skillType: true, questionType: true, questions: { select: { skillType: true, type: true, metadata: true } } } } },
      });
      const questions = rows.map(({ problem: _problem, ...question }) => {
        void _problem;
        return question;
      });
      const selected = shuffleWithCrypto(questions).slice(0, take);
      const writingRubrics = await getLearnerWritingRubrics(selected.map((question) => question.id), tx);
      return { questionSetVersion: practiceQuestionSetVersion(selected, getAuthSecret()), randomQuestions: selected.map((question) => toLearnerQuestionDTO(question, writingRubrics.get(question.id) ?? null)), truncated: false };
    }

    // Both null representations mean absent metadata. Every sibling is
    // checked, including unpublished siblings; objects remain excluded.
    const rows = await tx.question.findMany({
      where: { AND: [
        baseWhere,
        { skillType: { not: "LISTENING" } },
        { type: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
        { problem: { is: {
          contentStatus: "PUBLISHED",
          skillType: { not: "LISTENING" },
          questionType: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] },
          questions: { none: { OR: [
            { skillType: "LISTENING" },
            { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
            { metadata: { not: Prisma.AnyNull } },
          ] } },
        } } },
      ] },
      select: { ...metadataFreePresentationSelect, reviewRevision: true },
      orderBy: { id: "asc" },
      take: 501,
    });
    const selected = shuffleWithCrypto(rows.slice(0, 500)).slice(0, take).map((question) => ({ ...question, metadata: null }));
    const writingRubrics = await getLearnerWritingRubrics(selected.map((question) => question.id), tx);
    return { questionSetVersion: practiceQuestionSetVersion(selected, getAuthSecret()), randomQuestions: selected.map((question) => toLearnerQuestionDTO(question, writingRubrics.get(question.id) ?? null)), truncated: rows.length > 500 };
  }, { isolationLevel: "RepeatableRead" });

  if (!randomQuestions.length) {
    return (
      <div className="surface rounded-lg p-6">
        <h1 className="text-2xl font-semibold">{listeningEnabled ? "Không có câu phù hợp" : "Chưa có câu trong phạm vi hiển thị"}</h1>
        <p className="mt-2 text-sm text-ink-soft">{listeningEnabled ? "Hãy chọn ít bộ lọc hơn." : "Một số câu có thể chưa hiển thị. Hãy thử bộ lọc khác."}</p>
        <Link href="/practice/random" className="mt-5 inline-flex min-h-10 items-center rounded-md bg-foreground px-4 text-sm font-semibold text-background">
          Chọn lại
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <p className="text-sm font-semibold text-accent">Luyện tập ngẫu nhiên</p>
        <h1 className="page-title">{randomQuestions.length} câu ngẫu nhiên</h1>
        {!listeningEnabled ? <p className="mt-2 text-sm text-ink-soft">Một số câu có thể chưa được đưa vào phạm vi luyện tập{truncated ? "; kết quả có thể chưa đầy đủ" : ""}.</p> : null}
      </div>
      <PracticeClient questions={randomQuestions} questionSetVersion={questionSetVersion} />
    </div>
  );
}
