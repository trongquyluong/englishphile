import "server-only";

import type { MistakeEntry } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { explanationContent } from "@/lib/explanations/content.server";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { mockPaperSchema } from "@/lib/timed-mock/paper";
import { isMistakeQuestion } from "./capture.server";

type Location = Pick<MistakeEntry, "id" | "paperSlug" | "sectionId" | "questionId" | "sourceKind">;

export async function loadMistakeSources<T extends Location>(entries: T[]) {
  if (!entries.length) return [];
  const contests = await prisma.contest.findMany({
    where: {
      slug: { in: [...new Set(entries.map(entry => entry.paperSlug))] },
      contestType: "PAST_EXAM", status: "ENDED", startsAt: null, endsAt: null,
      visibility: { in: ["PUBLIC", "UNLISTED"] }, timedMockPaper: { isNot: null },
    },
    select: { slug: true, title: true, sourceName: true, visibility: true, timedMockPaper: { select: { paper: true } } },
  });
  const papers = new Map(contests.flatMap(contest => {
    const parsed = mockPaperSchema.safeParse(contest.timedMockPaper?.paper);
    return parsed.success ? [[contest.slug, { paper: parsed.data, contest }] as const] : [];
  }));
  const listening = isListeningLearnerEnabled();
  return entries.flatMap(entry => {
    const source = papers.get(entry.paperSlug);
    if (!source || (entry.sourceKind === "GYM" && source.contest.visibility !== "PUBLIC")) return [];
    const { paper, contest } = source;
    const section = paper.sections.find(section => section.id === entry.sectionId);
    if (!section || (section.category === "LISTENING" && !listening)) return [];
    const index = section.questions.findIndex(question => question.id === entry.questionId);
    const question = section.questions[index];
    if (!isMistakeQuestion(question)) return [];
    const attribution = [contest.title, contest.sourceName ?? "", contest.slug, paper.source.url];
    const content = explanationContent(contest.slug, section, index, attribution);
    if (!content) return [];
    return [{ entry, paper, section, question, content, index, attribution }];
  });
}

export type ResolvedMistake = Awaited<ReturnType<typeof loadMistakeSources>>[number];

export function toMistakeQuestion({ entry, content, section, index, attribution }: ResolvedMistake) {
  // Listening uses the existing approved playback URL. Its transcript is review material.
  const stimulus = section.transcript ? explanationContent(entry.paperSlug, { ...section, transcript: undefined }, index, attribution)?.prompt : content.prompt;
  const question = content.prompt;
  const base = {
    id: entry.id, prompt: question.prompt, passage: stimulus?.passage ?? "",
    instructions: question.instructions, audio: section.audio?.playbackUrl,
  };
  return question.type === "choice"
    ? { ...base, type: question.type, choices: question.choices }
    : { ...base, type: question.type, gap: question.gap, wordLimit: question.wordLimit, minWords: question.minWords,
      requiredWord: question.requiredWord, wordBank: question.wordBank, cleanLine: Boolean(section.numberedLines) };
}

export function mistakeAnswerKey({ content }: ResolvedMistake) {
  const prompt = content.prompt;
  return prompt.type === "choice"
    ? { type: prompt.type, choices: prompt.choices.filter(({ id }) => prompt.key.includes(id)) }
    : { type: prompt.type, variants: prompt.variants };
}

export type MistakeQuestionView = ReturnType<typeof toMistakeQuestion>;
export type MistakeAnswerKey = ReturnType<typeof mistakeAnswerKey>;
