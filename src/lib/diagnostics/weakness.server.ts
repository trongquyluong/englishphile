import "server-only";

import { Prisma } from "@prisma/client";
import { toLearnerContestResult } from "@/lib/dto/contest-attempt";
import { taskFormat } from "@/lib/gym/catalog";
import { reviewSavedPractice } from "@/lib/gym/contest-practice-history.server";
import { contestPracticeQuestionId, materializeContestPractice, projectContestPracticeIndex, type ProjectedPractice } from "@/lib/gym/contest-projection";
import { hasListeningContent, isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { loadMistakeSources } from "@/lib/mistakes/source.server";
import { prisma } from "@/lib/prisma";
import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import { mockPaperSchema, type MockAnswers, type MockPaper } from "@/lib/timed-mock/paper";
import { allocateMockPoints } from "@/lib/timed-mock/scoring";
import { classifyTaskType, type TaskType } from "./classify-task-type";
import { classifyMockTask } from "./mock-task-type";
import { attemptWindow, summarizeWeakness, type TimeRange } from "./weakness-summary";

type Attempt = { key: TaskType; correct: boolean };

function hasResponse(value: unknown): boolean {
  if (typeof value === "string") return Boolean(value.trim());
  if (typeof value === "boolean" || typeof value === "number") return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).some(part => typeof part === "string" && part.trim());
}

function addAttempt(attempts: Attempt[], key: TaskType | null, correct: boolean | null, response: unknown) {
  if (key && typeof correct === "boolean" && hasResponse(response)) attempts.push({ key, correct });
}

function addMockAttempts(attempts: Attempt[], paper: MockPaper, answers: MockAnswers) {
  const points = allocateMockPoints(paper, answers, []);
  for (const section of paper.sections) {
    section.questions.forEach((question, index) => {
      if (question.type === "correction" && section.correctionsInAnyOrder) {
        const answer = answers[question.id];
        if (typeof answer === "object" && "line" in answer && section.questions.some(item =>
          item.type === "correction" && item.unscored && item.sourceLine === Number(answer.line),
        )) return;
      }
      addAttempt(attempts, classifyMockTask(section, question, index),
        points.get(question.id)?.points === question.points, answers[question.id]);
    });
  }
}

export async function getWeaknessSummary(userId: string | undefined, range: TimeRange = "all", now = new Date()) {
  if (!userId) return summarizeWeakness([], []);

  const period = attemptWindow(range, now);
  const [answers, contests, timed, mistakes] = await Promise.all([
    prisma.submissionAnswer.findMany({
      where: { submission: { userId, createdAt: period, assignmentProblemSubmissions: { none: {} } }, isCorrect: { not: null } },
      select: { isCorrect: true, studentAnswer: true, question: { select: {
        type: true, skillType: true, metadata: true, options: true, targetSentence: true,
        problem: { select: { title: true, skillType: true, questionType: true } },
      } } },
    }),
    prisma.contestAttempt.findMany({
      where: { userId, submittedAt: period, status: { in: ["SUBMITTED", "LATE", "NEEDS_REVIEW"] } },
      select: { answersJson: true },
    }),
    prisma.timedMockAttempt.findMany({
      where: { userId, submittedAt: period, result: { not: Prisma.DbNull } },
      select: { id: true, contestId: true, paper: true, answers: true, result: true },
    }),
    prisma.mistakeEntry.findMany({ where: { userId, status: "ACTIVE" },
      select: { id: true, paperSlug: true, sectionId: true, questionId: true, sourceKind: true } }),
  ]);

  const projectedIds = [...new Set(timed.filter(row => row.id.startsWith(gymMockAttemptPrefix)).map(row => row.contestId))];
  const [projectedPapers, mistakeSources] = await Promise.all([
    projectedIds.length ? prisma.contest.findMany({
      where: { id: { in: projectedIds }, contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC",
        startsAt: null, endsAt: null, timedMockPaper: { isNot: null } },
      select: { id: true, slug: true, title: true, sourceName: true, createdAt: true, timedMockPaper: { select: { paper: true } } },
    }) : [],
    loadMistakeSources(mistakes),
  ]);
  const practices = new Map<string, ProjectedPractice>();
  for (const contest of projectedPapers) {
    const paper = mockPaperSchema.safeParse(contest.timedMockPaper?.paper);
    if (!paper.success) continue;
    for (const card of projectContestPracticeIndex([{ ...contest, paper: paper.data }])) {
      const practice = materializeContestPractice(card, contest, paper.data);
      if (!practice) continue;
      for (const id of [card.id, ...(card.previousIds ?? [])]) practices.set(id, practice);
    }
  }

  const attempts: Attempt[] = [];
  const listeningEnabled = isListeningLearnerEnabled();
  for (const { question, isCorrect, studentAnswer } of answers) {
    if (!listeningEnabled && hasListeningContent(question.problem, [question])) continue;
    const category = ["READING", "WRITING", "LISTENING"].includes(question.problem.skillType)
      ? question.problem.skillType : question.skillType;
    addAttempt(attempts, classifyTaskType({
      category, questionType: question.type, title: question.problem.title, format: taskFormat(question, question.skillType),
    }), isCorrect, studentAnswer);
  }
  for (const contest of contests) {
    const result = toLearnerContestResult(contest.answersJson);
    if (!result || (!listeningEnabled && result.containsListening !== false)) continue;
    for (const { title, section, results } of result.problems) {
      for (const item of results) {
        if (item.type) addAttempt(attempts, classifyTaskType({ questionType: item.type, title: title + " " + section }), item.isCorrect, item.studentAnswer);
      }
    }
    for (const { sectionTitle, skillType, results } of result.sectionResults) {
      for (const item of results) {
        if (item.type) addAttempt(attempts, classifyTaskType({
          questionType: item.type, category: skillType, title: sectionTitle,
        }), item.isCorrect, item.studentAnswer);
      }
    }
  }
  for (const row of timed) {
    if (!row.result) continue;
    if (!row.id.startsWith(gymMockAttemptPrefix)) {
      const paper = mockPaperSchema.safeParse(row.paper);
      if (paper.success && row.answers && typeof row.answers === "object" && !Array.isArray(row.answers)) {
        addMockAttempts(attempts, paper.data, row.answers as MockAnswers);
      }
      continue;
    }
    if (!row.paper || typeof row.paper !== "object" || Array.isArray(row.paper) || typeof row.paper.practiceId !== "string") continue;
    const practice = practices.get(row.paper.practiceId);
    if (!practice || practice.contestId !== row.contestId) continue;
    const grade = reviewSavedPractice(practice, row);
    if (!grade) continue;
    const section = practice.paper.sections[0];
    section.questions.forEach((question, index) => {
      const item = grade.items[contestPracticeQuestionId(index)];
      if (item && item.status !== "unscored" && item.status !== "blank") {
        addAttempt(attempts, classifyMockTask(section, question, index), item.status === "correct", item.answer);
      }
    });
  }
  const activeMistakes = mistakeSources.flatMap(({ section, question, index }) => classifyMockTask(section, question, index) ?? []);
  return summarizeWeakness(attempts, activeMistakes);
}
