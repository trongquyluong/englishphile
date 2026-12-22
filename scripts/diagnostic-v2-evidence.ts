import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { calibrationInput } from "../src/lib/diagnostic-v2/calibration";
import { diagnosticV2Enabled } from "../src/lib/diagnostic-v2/feature";
import { allModules } from "../src/lib/diagnostic-v2/scoring";
import { levels, type Form, type Outcome, type Progress } from "../src/lib/diagnostic-v2/types";

const manifest = z.strictObject({
  synthetic: z.boolean(),
  referenceMethod: z.string().min(1).max(200),
  minimumCellN: z.number().int().min(10),
  approvedAttempts: z.array(z.strictObject({
    attemptId: z.string().regex(/^[a-z0-9-]{1,64}$/),
    sample: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
    split: z.enum(["calibration", "holdout"]),
    reference: z.enum(levels).optional(),
    accentGroup: z.string().max(50).optional(),
    deviceGroup: z.string().max(50).optional(),
  })).min(1).max(5000),
}).refine(input => new Set(input.approvedAttempts.map(record => record.attemptId)).size === input.approvedAttempts.length);

async function main() {
  if (!diagnosticV2Enabled() || !process.env.DATABASE_URL || !process.argv[2]) {
    throw new Error("Cấu hình hoặc manifest chưa hợp lệ.");
  }
  const { approvedAttempts, ...context } = manifest.parse(JSON.parse(await readFile(process.argv[2], "utf8")));
  const prisma = new PrismaClient();
  try {
    const attempts = await prisma.diagnosticV2Attempt.findMany({
      where: { id: { in: approvedAttempts.map(row => row.attemptId) } },
      select: { id: true, userId: true, skill: true, formVersion: true, form: true, progress: true, round: true,
        reviews: { where: { slot: { in: ["FIRST", "SECOND"] } }, select: { round: true, outcome: true } } },
    });
    const byAttempt = new Map(attempts.map(attempt => [attempt.id, attempt]));
    const sampleByLearner = new Map<string, string>();
    const learnersBySample = new Map<string, string>();
    const rows = approvedAttempts.map(({ attemptId, ...approved }) => {
      const attempt = byAttempt.get(attemptId);
      if (!attempt) throw new Error("Manifest có mã bài không tồn tại.");
      const priorCode = sampleByLearner.get(attempt.userId);
      const priorLearner = learnersBySample.get(approved.sample);
      if ((priorCode && priorCode !== approved.sample) || (priorLearner && priorLearner !== attempt.userId)) {
        throw new Error("Mã giả phải thuộc duy nhất một người học.");
      }
      sampleByLearner.set(attempt.userId, approved.sample);
      learnersBySample.set(approved.sample, attempt.userId);

      const form = attempt.form as unknown as Form;
      const progress = attempt.progress as unknown as Progress;
      const stageIds = form.kind === "objective"
        ? new Map(allModules(form).flatMap(module => module.stimuli.flatMap(source => source.questions.map(item => [item.id, source.id] as const))))
        : undefined;
      const independentRatings = attempt.reviews.filter(review => review.round === attempt.round).map(review => review.outcome as unknown as Outcome)
        .flatMap(outcome => outcome.low && !outcome.high && outcome.status === "ESTIMATE" ? [outcome.low] : []);
      return {
        ...approved, skill: attempt.skill, version: attempt.formVersion,
        path: form.kind === "objective" ? progress.modules.join("/") : form.band,
        lower: progress.outcome?.low, upper: progress.outcome?.high,
        items: stageIds ? progress.evidence.map(item => ({ id: item.id, correct: item.correct, cluster: stageIds.get(item.id) })) : undefined,
        independentRatings: independentRatings.length === 2 ? independentRatings : undefined,
      };
    });
    console.log(JSON.stringify(calibrationInput.parse({ ...context, rows }), null, 2));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch(() => { console.error("Chưa thể xuất bằng chứng. Kiểm tra DB pilot và manifest mã giả đã được duyệt."); process.exitCode = 1; });
