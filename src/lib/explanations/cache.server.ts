import "server-only";

import { Prisma } from "@prisma/client";
import { isWritingGraderEnabled } from "@/lib/ai/writing-grader";
import { prisma } from "@/lib/prisma";
import { checkConfiguredRateLimitInTransaction, RateLimitRejected, reserveRateLimitsInTransaction } from "@/lib/security/rate-limit";
import { hashRateLimitSubject } from "@/lib/security/rate-limit-core";
import { wrongExplanationChoiceIds, type ExplanationContent } from "./content.server";
import { explanationSchema } from "./contracts";
import { generateExplanation } from "./provider.server";

const cacheSelect = { summary: true, distractors: true, takeaway: true, evidenceQuote: true };
const dayMs = 24 * 60 * 60 * 1000;
const vietnamOffsetMs = 7 * 60 * 60 * 1000;

export async function getQuestionExplanation(
  { prompt, sectionId, ...key }: ExplanationContent,
  userId?: string,
) {
  const where = { paperSlug_questionId_contentHash_locale: key };
  const wrongChoiceIds = wrongExplanationChoiceIds(prompt);
  const readCache = async (db: Pick<Prisma.TransactionClient, "questionExplanation">) => {
    const row = await db.questionExplanation.findUnique({ where, select: cacheSelect });
    if (!row) return null;
    const stored = explanationSchema.safeParse({ ...row, distractors: row.distractors ?? [] });
    if (!stored.success) return null;
    const explained = new Set(stored.data.distractors.map(({ choiceId }) => choiceId));
    if (stored.data.distractors.length !== wrongChoiceIds.length || !wrongChoiceIds.every(id => explained.has(id))) return null;
    return stored.data;
  };

  const existing = await readCache(prisma);
  if (existing) return { status: "ok", cached: true, explanation: existing } as const;
  if (!userId) return { status: "login" } as const;
  if (!isWritingGraderEnabled(true)) return { status: "unavailable" } as const;

  const now = new Date();
  const localDay = Math.floor((now.getTime() + vietnamOffsetMs) / dayMs);
  const lease = {
    action: "question-explanation-in-flight",
    subject: hashRateLimitSubject(JSON.stringify(key)),
    policy: { limit: 1, windowSeconds: 120 },
  };
  const daily = {
    action: "question-explanation-daily",
    subject: hashRateLimitSubject(JSON.stringify([userId, localDay])),
    policy: { limit: 20, windowSeconds: 48 * 60 * 60 },
  };

  try {
    const claim = await prisma.$transaction(async tx => {
      const decision = await checkConfiguredRateLimitInTransaction(tx, lease, now);
      if (decision.status === "infrastructure-error") return { status: "unavailable" } as const;
      if (decision.status === "rate-limited") return { status: "busy" } as const;
      const cached = await readCache(tx);
      if (!cached) await reserveRateLimitsInTransaction(tx, [daily], now);
      return { status: "claimed", cached } as const;
    });
    if (claim.status !== "claimed") return claim;
    try {
      if (claim.cached) return { status: "ok", cached: true, explanation: claim.cached } as const;
      const generated = await generateExplanation({ ...key, sectionId, prompt });
      const saved = await prisma.questionExplanation.upsert({
        where, select: cacheSelect,
        create: { ...key, sectionId, ...generated },
        update: { ...generated, sectionId },
      }).catch(async (error: unknown) => {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
        const winner = await readCache(prisma);
        if (!winner) throw error;
        return winner;
      });
      return { status: "ok", cached: false, explanation: explanationSchema.parse(saved) } as const;
    } finally {
      // Only release the lease from this request, even if its window has expired.
      await prisma.rateLimitBucket.deleteMany({
        where: { action: lease.action, subject: lease.subject, windowStart: now },
      }).catch(() => { /* The bucket expires automatically. */ });
    }
  } catch (error) {
    if (error instanceof RateLimitRejected && error.decision.status === "rate-limited") {
      const retryAfter = Math.max(1, Math.ceil(((localDay + 1) * dayMs - vietnamOffsetMs - Date.now()) / 1000));
      return { status: "limited", retryAfter } as const;
    }
    return { status: "unavailable" } as const;
  }
}
