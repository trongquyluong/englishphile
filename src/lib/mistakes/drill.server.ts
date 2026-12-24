import "server-only";

import type { MistakeEntry } from "@prisma/client";
import { z } from "zod";
import { classifyMockTask } from "@/lib/diagnostics/mock-task-type";
import type { TaskType } from "@/lib/diagnostics/classify-task-type";
import { prisma } from "@/lib/prisma";
import { scrubContestAttribution } from "@/lib/gym/contest-projection";
import { allocateMockPoints, validAnswer } from "@/lib/timed-mock/scoring";
import { type DrillFilters, mistakeId } from "./contracts";
import { issueDrill, issueDrillReceipt, mistakeContentFingerprint, readDrill } from "./drill-token.server";
import { loadMistakeSources, mistakeAnswerKey, toMistakeQuestion, type ResolvedMistake } from "./source.server";
import { drillProgress } from "./srs";
import { mistakeScope } from "./store.server";

export const submitDrill = z.strictObject({
  session: z.string().min(1).max(2300),
  answers: z.record(mistakeId, z.string().max(500)).refine(answers => Object.keys(answers).length <= 10),
});

export class DrillConflict extends Error {}

function fingerprint(source: Awaited<ReturnType<typeof loadMistakeSources>>[number]) {
  return mistakeContentFingerprint(source.content.contentHash);
}

export function selectDrillQuestions<T extends Pick<ResolvedMistake, "section" | "question" | "index">>(sources: T[], taskType?: TaskType) {
  return (taskType ? sources.filter(source => classifyMockTask(source.section, source.question, source.index) === taskType) : sources).slice(0, 10);
}

export async function startMistakeDrill(userId: string, filters: DrillFilters, now = new Date()) {
  const includeUpcoming = Boolean(filters.taskType);
  const candidates = await prisma.mistakeEntry.findMany({
    where: { userId, status: "ACTIVE", ...(includeUpcoming ? {} : { nextReviewAt: { lte: now } }), ...mistakeScope(filters) },
    orderBy: [{ nextReviewAt: "asc" }, { id: "asc" }], ...(includeUpcoming ? {} : { take: 40 }),
  });
  const selected = selectDrillQuestions(await loadMistakeSources(candidates), filters.taskType);
  return {
    session: selected.length ? issueDrill(userId, selected.map(source => [
      source.entry.id, source.entry.updatedAt.getTime(), fingerprint(source),
    ]), now, includeUpcoming) : null,
    questions: selected.map(toMistakeQuestion),
  };
}

const conflict = () => new DrillConflict("Phiên ôn đã hết hạn, đã được chấm hoặc có câu vừa thay đổi. Hãy mở lượt ôn mới trong Sổ lỗi sai.");

function compareLocation(a: MistakeEntry, b: MistakeEntry) {
  return a.paperSlug.localeCompare(b.paperSlug) || a.questionId.localeCompare(b.questionId);
}

export async function gradeMistakeDrill(userId: string, input: z.infer<typeof submitDrill>, now = new Date()) {
  const claims = readDrill(userId, input.session, now);
  if (!claims) throw conflict();
  const identifiers = new Set(claims.questions.map(([id]) => id));
  if (identifiers.size !== claims.questions.length || Object.keys(input.answers).some(id => !identifiers.has(id))) throw conflict();
  const entries = await prisma.mistakeEntry.findMany({
    where: { id: { in: [...identifiers] }, userId, status: "ACTIVE", ...(claims.includeUpcoming ? {} : { nextReviewAt: { lte: now } }) },
  });
  const sources = new Map((await loadMistakeSources(entries)).map(source => [source.entry.id, source]));
  const grades = claims.questions.map(([id, version, hash]) => {
    const source = sources.get(id);
    if (!source || source.entry.updatedAt.getTime() !== version || fingerprint(source) !== hash) throw conflict();
    const answer = input.answers[id]?.trim() ?? "";
    if (!validAnswer(source.question, answer)) throw conflict();
    const allocation = allocateMockPoints(source.paper, { [source.question.id]: answer }, []);
    const correct = allocation.get(source.question.id)?.points === source.question.points;
    return { source, correct, answer, progress: drillProgress(correct, source.entry.correctStreak, now) };
  });
  await prisma.$transaction(async tx => {
    for (const { source: { entry }, correct, answer, progress } of [...grades].sort((a, b) => compareLocation(a.source.entry, b.source.entry))) {
      const updated = await tx.mistakeEntry.updateMany({
        where: { id: entry.id, userId, status: "ACTIVE", updatedAt: entry.updatedAt },
        data: {
          ...progress, ...(correct ? {} : { wrongCount: { increment: 1 } }),
          lastUserAnswer: answer || null, lastAttemptAt: now, updatedAt: new Date(Math.max(now.getTime(), entry.updatedAt.getTime() + 1)),
        },
      });
      if (updated.count !== 1) throw conflict();
    }
  });
  return {
    receipt: issueDrillReceipt(userId, grades.map(({ source }) => [source.entry.id, fingerprint(source)]), now),
    score: grades.filter(grade => grade.correct).length,
    items: grades.map(({ source, correct, answer, progress }) => ({
      id: source.entry.id, correct, answer, key: mistakeAnswerKey(source),
      explanation: source.question.explanation ? scrubContestAttribution(source.question.explanation, { attribution: source.attribution }).trim() : undefined,
      status: progress.status, correctStreak: progress.correctStreak, nextReviewAt: progress.nextReviewAt.toISOString(),
    })),
  };
}

export type DrillStart = Awaited<ReturnType<typeof startMistakeDrill>>;
export type DrillGrade = Awaited<ReturnType<typeof gradeMistakeDrill>>;
