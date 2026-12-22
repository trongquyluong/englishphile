import { readFileSync } from "node:fs";
import { z } from "zod";

const scores = z.record(z.string().regex(/^[a-z][a-z0-9-]{0,63}$/), z.number().nonnegative());
const feedbackReview = z.object({
  followsTask: z.boolean(), quotesAccurate: z.boolean(), labelsAppropriate: z.boolean(), actionable: z.boolean(),
}).strict();
const item = z.object({
  id: z.string().min(1).max(80),
  group: z.string().min(1).max(80),
  split: z.enum(["anchor", "holdout"]),
  genre: z.enum(["paragraph", "essay", "letter", "story"]),
  tolerance: z.number().positive(),
  criteriaMax: scores,
  reference: scores,
  independent: z.tuple([scores, scores]).optional(),
  baseline: z.array(scores).min(1).max(10),
  upgraded: z.array(scores).min(1).max(10),
  feedback: z.object({ baseline: feedbackReview.optional(), upgraded: feedbackReview.optional() }).strict().optional(),
}).strict();

const datasetSchema = z.object({
  kind: z.enum(["synthetic", "teacher"]),
  items: z.array(item).min(1),
}).strict();

type Case = z.infer<typeof item>;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const total = (values: z.infer<typeof scores>) => sum(Object.values(values));
const mean = (values: number[]) => values.length ? sum(values) / values.length : null;
const range = (values: number[]) => Math.max(...values) - Math.min(...values);
function groups<T>(rows: T[], key: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const label = key(row);
    const existing = grouped.get(label);
    if (existing) existing.push(row);
    else grouped.set(label, [row]);
  }
  return [...grouped];
}

function validateDataset(input: unknown) {
  const data = datasetSchema.safeParse(input);
  if (!data.success) throw Error("Invalid benchmark dataset shape");
  const ids = new Set<string>();
  const splitByGroup = new Map<string, Case["split"]>();
  for (const row of data.data.items) {
    const split = splitByGroup.get(row.group);
    if (ids.has(row.id) || (split && split !== row.split)) throw Error("Duplicate essay or overlapping anchor/holdout group");
    ids.add(row.id);
    splitByGroup.set(row.group, row.split);
    if (data.data.kind === "teacher" && !row.independent) throw Error("Teacher data requires both independent ratings");
    const criteria = Object.entries(row.criteriaMax);
    if (!criteria.length || criteria.some(([, max]) => max <= 0)) throw Error("Invalid criterion maximum");
    for (const grade of [row.reference, ...row.baseline, ...row.upgraded, ...(row.independent ?? [])]) {
      if (Object.keys(grade).length !== criteria.length ||
          criteria.some(([id, max]) => grade[id] === undefined || grade[id] > max)) throw Error("Grade does not match the criterion maxima");
    }
  }
  return data.data;
}

type Observation = { error: number; max: number; tolerance: number; spread: number | null };

function summarize(rows: Observation[]) {
  return {
    n: rows.length,
    mae: mean(rows.map(row => Math.abs(row.error))),
    signedBias: mean(rows.map(row => row.error)),
    withinTolerance: mean(rows.map(row => Number(Math.abs(row.error) <= row.tolerance))),
    normalizedMAE: mean(rows.map(row => Math.abs(row.error) / row.max)),
    normalizedSignedBias: mean(rows.map(row => row.error / row.max)),
    repeatedN: rows.filter(row => row.spread !== null).length,
    meanRepeatRange: mean(rows.flatMap(row => row.spread === null ? [] : [row.spread])),
    meanNormalizedRepeatRange: mean(rows.flatMap(row => row.spread === null ? [] : [row.spread / row.max])),
  };
}

function observations(rows: Case[], version: "baseline" | "upgraded", criterion?: string) {
  const getScore = (scores: Case["reference"]) => criterion ? scores[criterion] : total(scores);
  return rows.map(row => {
    const predicted = row[version].map(getScore);
    return {
      error: predicted[0] - getScore(row.reference),
      max: getScore(row.criteriaMax),
      tolerance: row.tolerance,
      spread: predicted.length > 1 ? range(predicted) : null,
    };
  });
}

function distribution(rows: Case[]) {
  return Object.fromEntries((["baseline", "upgraded"] as const).map(version => {
    const obs = observations(rows, version);
    const feedback = rows.flatMap(row => row.feedback?.[version] ? [row.feedback[version]] : []);
    return [version, {
      normalized: {
        n: obs.length, mae: mean(obs.map(row => Math.abs(row.error) / row.max)),
        signedBias: mean(obs.map(row => row.error / row.max)),
      },
      totalsByMaximum: Object.fromEntries(groups(obs, row => String(row.max)).map(([max, data]) => [max, summarize(data)])),
      criteriaByMaximum: Object.fromEntries(groups(
        rows.flatMap(row => Object.keys(row.criteriaMax).map(criterion => ({ criterion, row }))),
        ({ criterion, row }) => `${criterion}/${row.criteriaMax[criterion]}`,
      ).map(([label, data]) => [label, summarize(observations(data.map(item => item.row), version, data[0].criterion))])),
      feedback: {
        n: feedback.length,
        followsTask: mean(feedback.map(row => Number(row.followsTask))),
        quotesAccurate: mean(feedback.map(row => Number(row.quotesAccurate))),
        labelsAppropriate: mean(feedback.map(row => Number(row.labelsAppropriate))),
        actionable: mean(feedback.map(row => Number(row.actionable))),
        allFour: mean(feedback.map(row => Number(Object.values(row).every(Boolean)))),
      },
    }];
  }));
}

export function benchmarkWriting(input: unknown) {
  const dataset = validateDataset(input);
  const holdout = dataset.items.filter(row => row.split === "holdout");
  if (!holdout.length) throw Error("Holdout is empty");
  const teacherAgreement = holdout.flatMap(row => row.independent ? [{
    error: total(row.independent[0]) - total(row.independent[1]),
    max: total(row.criteriaMax), tolerance: row.tolerance, spread: null,
  }] : []);
  return {
    kind: dataset.kind, anchorN: dataset.items.length - holdout.length, holdoutN: holdout.length,
    teacherAgreement: Object.fromEntries(groups(teacherAgreement, row => String(row.max)).map(([max, rows]) => [max, summarize(rows)])),
    overall: distribution(holdout),
    byGenre: Object.fromEntries(groups(holdout, row => row.genre).map(([genre, rows]) => [genre, distribution(rows)])),
  };
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("/benchmark-writing.ts")) {
  try {
    const path = process.argv[2];
    if (!path) throw Error("Supply a local benchmark JSON file");
    console.log(JSON.stringify(benchmarkWriting(JSON.parse(readFileSync(path, "utf-8"))), null, 2));
  } catch {
    console.error("Benchmark failed. Check the dataset format, score limits and split.");
    process.exitCode = 1;
  }
}
