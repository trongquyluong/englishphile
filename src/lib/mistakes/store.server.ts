import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { MistakeSource } from "./capture.server";
import type { MistakeEdit, MistakeFilters } from "./contracts";
import { loadMistakeSources, mistakeAnswerKey, toMistakeQuestion } from "./source.server";

export function mistakeScope(filters: Pick<MistakeFilters, "category" | "level">) {
  return { category: filters.category, level: filters.level };
}

const size = 15;

export async function readNotebook(userId: string, filters: MistakeFilters) {
  const due = { userId, status: "ACTIVE", nextReviewAt: { lte: new Date() } };
  const where = {
    userId, status: filters.status, ...mistakeScope(filters), errorTag: filters.errorTag,
    ...(filters.dueOnly ? { nextReviewAt: due.nextReviewAt, AND: { status: "ACTIVE" } } : {}),
  } satisfies Prisma.MistakeEntryWhereInput;
  const [rows, dueCount, activeCount, masteredCount, filteredDueCount] = await Promise.all([
    prisma.mistakeEntry.findMany({
      where, orderBy: [{ nextReviewAt: "asc" }, { lastAttemptAt: "desc" }, { id: "asc" }], skip: (filters.page - 1) * size, take: size + 1,
    }),
    prisma.mistakeEntry.count({ where: due }),
    prisma.mistakeEntry.count({ where: { userId, status: "ACTIVE" } }),
    prisma.mistakeEntry.count({ where: { userId, status: "MASTERED" } }),
    prisma.mistakeEntry.count({ where: { ...due, ...mistakeScope(filters) } }),
  ]);
  const page = rows.slice(0, size);
  const sources = await loadMistakeSources(page);
  const cached = sources.length ? await prisma.questionExplanation.findMany({
    where: { locale: "vi", OR: sources.map(({ content }) => ({
      paperSlug: content.paperSlug, questionId: content.questionId, contentHash: content.contentHash,
    })) },
    select: { paperSlug: true, questionId: true, contentHash: true },
  }) : [];
  const sourceMap = new Map(sources.map(source => [source.entry.id, source]));
  return {
    dueCount, activeCount, masteredCount, filteredDueCount, page: filters.page, hasNext: rows.length > size,
    entries: page.map(({ id, category, level, wrongCount, correctStreak, status, errorTag, userNote, nextReviewAt, lastUserAnswer }) => {
      const source = sourceMap.get(id);
      const question = source && toMistakeQuestion(source);
      return {
        id, category, level, wrongCount, correctStreak, status, errorTag, userNote, nextReviewAt: nextReviewAt.toISOString(),
        lastUserAnswer: question?.type === "choice"
          ? question.choices.find(choice => choice.id === lastUserAnswer)?.text ?? lastUserAnswer
          : lastUserAnswer,
        question: question ? {
          prompt: question.prompt,
          context: question.passage.length > 240 ? question.passage.slice(0, 240).replace(/\s+\S*$/, "") + "…" : question.passage,
          gap: question.type === "text" ? question.gap : undefined,
          choices: question.type === "choice" && question.choices.length <= 6 ? question.choices : undefined,
        } : null,
        answer: source ? mistakeAnswerKey(source) : null,
        hasExplanation: Boolean(source && cached.some(row =>
          row.paperSlug === source.content.paperSlug && row.questionId === source.content.questionId && row.contentHash === source.content.contentHash)),
      };
    }),
  };
}

export type Notebook = Awaited<ReturnType<typeof readNotebook>>;

export async function savedMistakeQuestionIds(userId: string, paperSlug: string, sectionId?: string) {
  try {
    const rows = await prisma.mistakeEntry.findMany({
      where: { userId, paperSlug, sectionId, status: { not: "ARCHIVED" } }, select: { questionId: true },
    });
    return rows.map(row => row.questionId);
  } catch {
    return [];
  }
}

export async function toggleMistake(userId: string, source: MistakeSource, saved: boolean) {
  const { paperSlug, questionId } = source;
  const where = { userId, paperSlug, questionId };
  const now = new Date();
  if (!saved) {
    await prisma.mistakeEntry.updateMany({ where: { ...where, status: { not: "ARCHIVED" } }, data: { status: "ARCHIVED" } });
    return;
  }
  await prisma.$transaction(async tx => {
    await tx.mistakeEntry.createMany({
      data: [{ ...source, userId, wrongCount: 0, nextReviewAt: now, lastAttemptAt: now }], skipDuplicates: true,
    });
    await tx.mistakeEntry.updateMany({ where: { ...where, status: "ARCHIVED" }, data: {
      status: "ACTIVE", correctStreak: 0, nextReviewAt: now,
    } });
  });
}

export async function editMistake(userId: string, id: string, input: MistakeEdit) {
  const entry = await prisma.mistakeEntry.findFirst({ where: { id, userId }, select: { status: true, updatedAt: true } });
  if (!entry) return "missing";
  const now = new Date(Math.max(Date.now(), entry.updatedAt.getTime() + 1));
  const rescheduled = input.status === "ACTIVE" && entry.status !== "ACTIVE";
  const updated = await prisma.mistakeEntry.updateMany({
    where: { id, userId, updatedAt: entry.updatedAt },
    data: { ...input, ...(rescheduled ? { nextReviewAt: now, correctStreak: 0 } : {}), updatedAt: now },
  });
  return updated.count === 1 ? "ok" : "stale";
}
