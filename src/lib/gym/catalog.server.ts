import "server-only";

import { Prisma, type SkillType } from "@prisma/client";
import { getAuthSecret } from "@/lib/config";
import { hasListeningContent } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";
import { questionSetVersion } from "@/lib/question-set-version";
import { classifyProblem, formatPracticeScore, type CatalogRow } from "./catalog";

// The source and reuse evidence for these assets is stored with their packs.
const authenticListeningProblems = new Set([
  "keeping-a-conversation-going-v2",
  "an-outdoor-laboratory-at-a-museum-v2",
  "drones-on-the-night-shift-v1",
  "observing-earth-from-orbit-v1",
]);

export async function getProblemCatalog(skills: SkillType[], listeningEnabled: boolean) {
  const inspectOptions = skills.includes("READING") || skills.includes("LISTENING");
  const problems = await prisma.problem.findMany({
    where: { skillType: { in: skills }, contentStatus: "PUBLISHED", questions: { some: { contentStatus: "PUBLISHED" } } },
    orderBy: [{ orderIndex: "asc" }, { title: "asc" }, { id: "asc" }],
    select: {
      id: true, slug: true, title: true, sourceTitle: true, gymLevel: true, gymNumber: true, skillType: true, questionType: true,
      problemTopics: { select: { topic: { select: { name: true } } } },
      questions: {
        where: listeningEnabled ? { contentStatus: "PUBLISHED" } : undefined,
        select: { id: true, updatedAt: true, type: true, skillType: true, contentStatus: true, metadata: inspectOptions || !listeningEnabled, options: inspectOptions },
      },
    },
  });
  return problems.flatMap(problem => {
    if (!listeningEnabled && hasListeningContent(problem, problem.questions)) return [];
    const questions = problem.questions.filter(row => row.contentStatus === "PUBLISHED");
    const topics = (problem.problemTopics ?? []).map(({ topic }) => topic.name);
    const classification = classifyProblem(problem.skillType, questions, topics, problem.slug);
    if (problem.skillType === "LISTENING" && authenticListeningProblems.has(problem.slug)) classification.genres = ["authentic"];
    const row: CatalogRow = {
      id: problem.id,
      title: problem.title,
      href: "/problems/" + encodeURIComponent(problem.slug),
      search: [problem.title, problem.sourceTitle, ...topics].join(" "),
      ...classification,
      level: problem.gymLevel ?? classification.level,
      number: problem.gymNumber ?? undefined,
    };
    return [{ row, questions }];
  });
}

type PracticeSubmission = { id: string; problemId: string; score: number | null; total: number | null };

export async function addPracticeResults(rows: CatalogRow[], entries: Awaited<ReturnType<typeof getProblemCatalog>>, userId?: string) {
  const ids = rows.map(row => row.id);
  const results = userId && ids.length ? await prisma.$queryRaw<PracticeSubmission[]>`
    SELECT DISTINCT ON (s."problemId") s."id", s."problemId",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' THEN s."score" END AS "score",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' THEN s."total" END AS "total"
    FROM "Submission" s
    WHERE s."userId" = ${userId} AND s."problemId" IN (${Prisma.join(ids)})
      AND s."mode" IN ('SINGLE_PROBLEM', 'RANDOM_PRACTICE')
      AND NOT EXISTS (SELECT 1 FROM "AssignmentProblemSubmission" legacy WHERE legacy."submissionId" = s."id")
    ORDER BY s."problemId",
      CASE WHEN s."status" <> 'NEEDS_REVIEW' AND s."score" IS NOT NULL AND s."total" > 0 THEN 0 ELSE 1 END,
      s."createdAt" DESC, s."id" DESC
  ` : [];
  const resultById = new Map(results.map(result => [result.problemId, result]));
  const questionsById = new Map(entries.map(entry => [entry.row.id, entry.questions]));
  const secret = rows.length ? getAuthSecret() : null;

  for (const row of rows) {
    const result = resultById.get(row.id);
    if (result) {
      row.score = formatPracticeScore(result.score, result.total);
      row.reviewHref = row.href + "?submission=" + encodeURIComponent(result.id);
    }
    const questions = questionsById.get(row.id);
    if (questions && secret) {
      const version = questionSetVersion(questions, secret);
      const practiceKey = "englishphile:practice-draft:" + row.id + ":" + version;
      row.draft = { practiceKey, pendingKey: userId ? practiceKey + ":pending:" + userId : null };
    }
  }
}
