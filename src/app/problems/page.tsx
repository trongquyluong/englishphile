import { Prisma, type Difficulty, type ProblemStatus, type SkillType } from "@prisma/client";
import { EmptyState } from "@/components/common/EmptyState";
import { ProblemFilters } from "@/components/problems/ProblemFilters";
import { ProblemTable } from "@/components/problems/ProblemTable";
import { getCurrentUser, isContentAdminUser } from "@/lib/auth/session";
import { difficultyOrder, skillOrder } from "@/lib/labels";
import type { ProblemListItem } from "@/lib/problem-types";
import { prisma } from "@/lib/prisma";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

export default async function ProblemsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const user = await getCurrentUser();

  const q = getParam(params, "q");
  const skill = getParam(params, "skill");
  const mode = getParam(params, "mode");
  const difficulty = getParam(params, "difficulty");
  const topic = getParam(params, "topic");
  const statusFilter = getParam(params, "status") as ProblemStatus | undefined;
  const source = getParam(params, "source");
  const personalized = getParam(params, "personalized");
  const includeDrafts = getParam(params, "includeDrafts") === "1";
  const canManageContent = isContentAdminUser(user);
  const listeningEnabled = isListeningLearnerEnabled();

  const where: Prisma.ProblemWhereInput = canManageContent && includeDrafts ? {} : { contentStatus: "PUBLISHED" };

  if (mode === "reading") {
    where.skillType = "READING";
  } else if (mode === "writing") {
    where.skillType = "WRITING";
  } else if (mode === "listening") {
    where.skillType = "LISTENING";
  } else if (mode === "use-of-english") {
    where.skillType = {
      in: [
        "PRONUNCIATION",
        "MULTIPLE_CHOICE",
        "OPEN_CLOZE",
        "GUIDED_CLOZE",
        "WORD_FORMATION",
        "SENTENCE_TRANSFORMATION",
        "ERROR_IDENTIFICATION",
        "TRIOS",
        "COLLOCATIONS",
        "PHRASAL_VERBS",
        "TRANSITIONS",
        "GRAMMAR_FOCUS",
      ],
    };
  }

  if (skill && skillOrder.includes(skill as SkillType)) {
    where.skillType = skill as SkillType;
  }

  if (difficulty && difficultyOrder.includes(difficulty as Difficulty)) {
    where.difficulty = difficulty as Difficulty;
  }

  if (topic) {
    where.problemTopics = { some: { topic: { slug: topic } } };
  }

  if (source) {
    where.sourceCollectionId = source;
  }

  let effectiveStatusFilter = listeningEnabled ? statusFilter : undefined;
  if (listeningEnabled && user && personalized) {
    if (personalized === "level" || personalized === "challenge") {
      const latestDiagnostic = await prisma.diagnosticAttempt.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
      const level = latestDiagnostic?.estimatedLevel ?? "B2";
      const levelIndex = difficultyOrder.indexOf(level);
      where.difficulty = personalized === "challenge" ? difficultyOrder[Math.min(difficultyOrder.length - 1, levelIndex + 1)] : level;
    }

    if (personalized === "weak-skill") {
      const weakSkills = await prisma.userSkillProfile.findMany({
        where: { userId: user.id, attempted: { gte: 3 }, accuracy: { lt: 0.7 } },
        select: { skillType: true },
      });
      where.skillType = { in: weakSkills.map((item) => item.skillType) };
    }

    if (personalized === "weak-topic") {
      const weakTopics = await prisma.userTopicProfile.findMany({
        where: { userId: user.id, attempted: { gte: 3 }, accuracy: { lt: 0.7 } },
        select: { topicId: true },
      });
      where.problemTopics = { some: { topicId: { in: weakTopics.map((item) => item.topicId) } } };
    }

    if (personalized === "not-attempted") {
      effectiveStatusFilter = "NOT_ATTEMPTED";
    }

    if (personalized === "wrong") {
      effectiveStatusFilter = "WRONG";
    }
  }

  if (q) {
    where.OR = [{ title: { contains: q } }, { statement: { contains: q } }];
  }

  // While the complete release boundary is unavailable, only rows whose
  // entire question set is metadata-free can be admitted. SQL NULL is the
  // only accepted metadata representation; JSON null is deliberately excluded.
  // The 51st row is a sentinel for the visible result limit, not a table row.
  const disabledResult = !listeningEnabled ? await prisma.$transaction(async (tx) => {
    const problems = await tx.problem.findMany({
    where: {
      AND: [
        where,
        { skillType: { not: "LISTENING" } },
        { questionType: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
        { questions: {
          some: { contentStatus: "PUBLISHED" },
          none: { OR: [
            { skillType: "LISTENING" },
            { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
            { metadata: { not: Prisma.DbNull } },
          ] },
        } },
      ],
    },
    select: {
      id: true, title: true, slug: true, skillType: true, difficulty: true, contentStatus: true,
      acceptanceRate: true, sourceCollectionId: true,
      sourceCollection: { select: { name: true } },
      problemTopics: { take: 2, orderBy: { topicId: "asc" }, select: { topicId: true, topic: { select: { name: true, slug: true } } } },
    },
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
      take: 51,
    });
    const visibleProblems = problems.slice(0, 50);
    // A selected topic may sort after the two topic labels shown on a row.
    // Only recover its label from an association to an already-visible safe
    // problem, in the same snapshot used for the listing.
    const selectedTopicAlreadyVisible = visibleProblems.some((problem) =>
      problem.problemTopics.some((entry) => entry.topic.slug === topic),
    );
    const selectedTopic = topic && visibleProblems.length > 0 && !selectedTopicAlreadyVisible
      ? await tx.problemTopic.findFirst({
        where: { problemId: { in: visibleProblems.map((problem) => problem.id) }, topic: { slug: topic } },
        select: { topicId: true, topic: { select: { name: true, slug: true } } },
      })
      : null;
    return { problems, selectedTopic };
  }, { isolationLevel: "RepeatableRead" }) : null;
  const disabledProblems = disabledResult?.problems;

  const [problems, topics, sources, statuses] = listeningEnabled ? await Promise.all([
    prisma.problem.findMany({
      where,
      include: {
        sourceCollection: { select: { name: true } },
        problemTopics: { include: { topic: { select: { name: true, slug: true } } } },
        questions: { select: { skillType: true, type: true, metadata: true } },
      },
      orderBy: [{ orderIndex: "asc" }],
    }),
    prisma.topic.findMany({
      where: canManageContent && includeDrafts ? undefined : { problemTopics: { some: { problem: { contentStatus: "PUBLISHED" } } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
    prisma.sourceCollection.findMany({
      where: canManageContent && includeDrafts ? undefined : { problems: { some: { contentStatus: "PUBLISHED" } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    user && listeningEnabled
      ? prisma.userProblemStatus.findMany({
          where: { userId: user.id },
          select: { problemId: true, status: true },
        })
      : Promise.resolve([]),
  ]) : [[], [], [], []];

  const statusByProblem = new Map(statuses.map((item) => [item.problemId, item.status]));
  const visibleProblems = listeningEnabled ? problems : (disabledProblems ?? []).slice(0, 50);
  const safeTopics = listeningEnabled ? topics : [...new Map([
    ...visibleProblems.flatMap((problem) => problem.problemTopics.map((entry) => [entry.topicId, { id: entry.topicId, ...entry.topic }] as const)),
    ...(disabledResult?.selectedTopic ? [[disabledResult.selectedTopic.topicId, { id: disabledResult.selectedTopic.topicId, ...disabledResult.selectedTopic.topic }] as const] : []),
  ]).values()];
  const selectedTopicAvailable = !topic || safeTopics.some((item) => item.slug === topic);
  const safeSources = listeningEnabled ? sources : [...new Map(visibleProblems.flatMap((problem) => problem.sourceCollectionId && problem.sourceCollection ? [[problem.sourceCollectionId, { id: problem.sourceCollectionId, name: problem.sourceCollection.name }] as const] : [])).values()];
  const items: ProblemListItem[] = listeningEnabled ? problems
      .map(({ questions, ...problem }) => {
        void questions;
        return {
          ...problem,
          contentStatus: problem.contentStatus,
          status: statusByProblem.get(problem.id) ?? "NOT_ATTEMPTED",
        };
      })
    .filter((problem) => !effectiveStatusFilter || problem.status === effectiveStatusFilter) :
    visibleProblems.map((problem) => ({ ...problem, status: "NOT_ATTEMPTED" }));

  return (
    <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
      <ProblemFilters
        topics={safeTopics}
        sources={safeSources}
        listeningEnabled={listeningEnabled}
        values={{
          q,
          skill,
          difficulty,
          topic: listeningEnabled || selectedTopicAvailable ? topic : undefined,
          status: effectiveStatusFilter,
          source,
          mode,
          personalized,
          includeDrafts: includeDrafts ? "1" : undefined,
        }}
        showContentToggle={Boolean(canManageContent)}
      />
      <section className="grid gap-4">
        <div>
          <p className="text-sm font-semibold text-accent">Kho luyện tập</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Duyệt bài theo kỹ năng</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Tìm Reading, Writing{listeningEnabled ? ", Listening" : ""} hoặc Use of English theo topic, độ khó, nguồn và trạng thái luyện tập cá nhân.
          </p>
          {!listeningEnabled ? <p className="mt-4 text-sm text-ink-soft">Gợi ý và trạng thái cá nhân tạm thời chưa khả dụng. Một số bài và bộ lọc có thể chưa hiển thị; mỗi bài hiện tối đa hai topic.</p> : null}
          {!listeningEnabled && !selectedTopicAvailable ? <p className="mt-4 text-sm text-ink-soft">Topic đã chọn không khả dụng trong phạm vi hiển thị. Hãy chọn topic khác.</p> : null}
          {!listeningEnabled && (disabledProblems?.length ?? 0) > 50 ? <p className="mt-4 text-sm text-ink-soft">Kết quả có thể chưa đầy đủ; hãy thu hẹp bộ lọc.</p> : null}
          {listeningEnabled ? <div className="mt-4 flex flex-wrap gap-2">
            {[
              ["/problems?personalized=level", "Phù hợp với trình độ"],
              ["/problems?personalized=weak-skill", "Dạng bài yếu"],
              ["/problems?personalized=weak-topic", "Topic yếu"],
              ["/problems?personalized=wrong", "Đã sai"],
              ["/problems?personalized=challenge", "Thử thách"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="rounded-lg bg-panel-muted px-3 py-2 text-sm font-semibold text-foreground hover:bg-accent-soft">
                {label}
              </a>
            ))}
          </div> : null}
        </div>
        {items.length ? (
          <ProblemTable problems={items} showProgress={listeningEnabled} />
        ) : (
          <EmptyState
            title={listeningEnabled ? "Không có bài phù hợp" : "Chưa có bài trong phạm vi hiển thị"}
            description={listeningEnabled ? "Thử bỏ bớt bộ lọc hoặc chọn kỹ năng khác." : "Một số bài có thể chưa hiển thị. Thử thay đổi bộ lọc."}
          />
        )}
      </section>
    </div>
  );
}
