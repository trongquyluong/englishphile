import { z } from "zod";
import { levels, skills, type Level } from "./types";

const level = z.enum(levels);

const row = z.object({
  sample: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  split: z.enum(["calibration", "holdout"]),
  skill: z.enum(skills),
  version: z.string(),
  path: z.string(),
  reference: level.optional(),
  lower: level.optional(),
  upper: level.optional(),
  independentRatings: z.tuple([level, level]).optional(),
  items: z.array(z.object({ id: z.string(), cluster: z.string(), correct: z.boolean() })).optional(),
  // Pre-binned covariates: use broad labels and collect only with separate consent.
  accentGroup: z.string().optional(),
  deviceGroup: z.string().optional(),
}).refine(record => (!record.upper || (record.lower && levels.indexOf(record.upper) === levels.indexOf(record.lower) + 1)) &&
  (!record.items || new Set(record.items.map(item => item.id)).size === record.items.length));

export const calibrationInput = z.object({
  synthetic: z.boolean(),
  referenceMethod: z.string().min(1),
  minimumCellN: z.number().int().min(10),
  rows: z.array(row),
}).refine(data => {
  const seen = new Set<string>();
  const splits = new Map<string, string>();
  return data.rows.every(observation => {
    const key = JSON.stringify([observation.sample, observation.skill, observation.version]);
    if (seen.has(key) || (splits.has(observation.sample) && splits.get(observation.sample) !== observation.split)) return false;
    seen.add(key);
    splits.set(observation.sample, observation.split);
    return true;
  });
}, "Mẫu bị lặp hoặc xuất hiện ở cả hai tập.");

type Observation = z.infer<typeof row>;
type Input = z.infer<typeof calibrationInput>;

const fraction = (a: number, b: number) => b ? a / b : null;
const position = (value: Level) => levels.indexOf(value);

function agreement(pairs: Array<[Level, Level]>) {
  const n = pairs.length;
  const differences = pairs.map(([a, b]) => Math.abs(position(a) - position(b)));
  const observed = differences.reduce((sum, diff) => sum + (diff ** 2), 0);
  const left = levels.map(value => pairs.filter(([rating]) => rating === value).length);
  const right = levels.map(value => pairs.filter(([, rating]) => rating === value).length);
  const expected = left.reduce((sum, count, i) => sum + right.reduce((subtotal, other, j) => subtotal + count * other * ((i - j) ** 2), 0), 0);
  return { n, exact: fraction(differences.filter(diff => diff === 0).length, n),
    withinOne: fraction(differences.filter(diff => diff <= 1).length, n),
    oneApart: fraction(differences.filter(diff => diff === 1).length, n),
    weightedKappa: n && expected ? 1 - observed * n / expected : null };
}

function correlation(pairs: Array<[number, number]>) {
  if (pairs.length < 3) return null;
  const meanA = pairs.reduce((sum, [x]) => sum + x, 0) / pairs.length;
  const meanB = pairs.reduce((sum, [, y]) => sum + y, 0) / pairs.length;
  let cross = 0, squaresA = 0, squaresB = 0;
  for (const [x, y] of pairs) {
    cross += (x - meanA) * (y - meanB);
    squaresA += (x - meanA) ** 2;
    squaresB += (y - meanB) ** 2;
  }
  return squaresA && squaresB ? cross / Math.sqrt(squaresA * squaresB) : null;
}

function wilson(errors: number, n: number) {
  if (!n) return null;
  const z = 1.96;
  const p = errors / n;
  const total = 1 + z ** 2 / n;
  const mean = (p + z ** 2 / (2 * n)) / total;
  const width = z * Math.sqrt(p * (1 - p) / n + z ** 2 / (4 * n ** 2)) / total;
  return [Math.max(0, mean - width), Math.min(1, mean + width)];
}

function itemMetrics(rows: Observation[], minimum: number) {
  const grouped = new Map<string, { id: string; path: string; marks: boolean[]; itemRest: Array<[number, number]> }>();
  for (const row of rows) for (const item of row.items ?? []) {
    const key = JSON.stringify([row.path, item.id]);
    const group = grouped.get(key) ?? { id: item.id, path: row.path, marks: [], itemRest: [] };
    group.marks.push(item.correct);
    // Only compare with different stimuli, to reduce local item dependence.
    const rest = (row.items ?? []).filter(other => other.cluster !== item.cluster);
    if (rest.length) group.itemRest.push([Number(item.correct), rest.filter(other => other.correct).length / rest.length]);
    grouped.set(key, group);
  }
  return [...grouped.values()].map(group => ({
    id: group.id, path: group.path, n: group.marks.length, belowMinimum: group.marks.length < minimum,
    proportionCorrect: group.marks.length >= minimum ? fraction(group.marks.filter(Boolean).length, group.marks.length) : null,
    correctedItemRest: group.itemRest.length >= minimum ? correlation(group.itemRest) : null,
  }));
}

function cohortMetrics(rows: Observation[], key: "accentGroup" | "deviceGroup", minimum: number) {
  return [...new Set(rows.flatMap(row => row[key] ? [row[key]] : []))].flatMap(group => {
    const members = rows.filter(row => row[key] === group);
    if (members.length < minimum) return [];
    return [{ group, n: members.length, noEstimate: members.filter(row => !row.lower).length,
      comparison: referenceAgreement(members, minimum) }];
  });
}

function referenceAgreement(rows: Observation[], minimum: number) {
  const pointPairs = rows.flatMap(row => row.reference && row.lower && !row.upper ? [[row.reference, row.lower] as [Level, Level]] : []);
  const intervals = rows.filter(row => row.reference && row.lower && row.upper);
  const inRange = intervals.filter(row => position(row.reference!) >= position(row.lower!) && position(row.reference!) <= position(row.upper!));
  return {
    point: pointPairs.length >= minimum ? agreement(pointPairs) : { n: pointPairs.length, belowMinimum: true },
    range: { n: intervals.length, referenceCovered: intervals.length >= minimum ? fraction(inRange.length, intervals.length) : null },
  };
}

function cutMetrics(rows: Observation[], minimum: number) {
  return levels.slice(1).map((upper, index) => {
    const lower = levels[index];
    const local = rows.filter(row => row.reference === lower || row.reference === upper);
    const classified = local.filter(row => row.lower && !(row.upper && position(row.lower) < position(upper) && position(row.upper) >= position(upper)));
    const falseUp = classified.filter(row => row.reference === lower && position(row.lower!) >= position(upper)).length;
    const falseDown = classified.filter(row => row.reference === upper && position(row.lower!) < position(upper)).length;
    const denominators = { lower: classified.filter(row => row.reference === lower).length, upper: classified.filter(row => row.reference === upper).length };
    const adequate = Math.min(denominators.lower, denominators.upper) >= minimum;
    return { lower, upper, n: local.length, classified: classified.length, undecided: local.length - classified.length,
      denominators, belowMinimum: !adequate, falseUp: adequate ? falseUp : null, falseDown: adequate ? falseDown : null,
      disagreement: adequate ? fraction(falseUp + falseDown, classified.length) : null,
      disagreementWilson95: adequate ? wilson(falseUp + falseDown, classified.length) : null };
  });
}

export function calibrationReport(input: Input) {
  const min = input.minimumCellN;
  return {
    synthetic: input.synthetic,
    referenceMethod: input.referenceMethod,
    minimumCellN: min,
    forms: skills.flatMap(skill => [...new Set(input.rows.filter(row => row.skill === skill).map(row => row.version))].flatMap(version =>
      (["calibration", "holdout"] as const).map(split => {
        const rows = input.rows.filter(row => row.skill === skill && row.version === version && row.split === split);
        const rater = rows.flatMap(row => row.independentRatings ? [row.independentRatings] : []);
        return { skill, version, split, n: rows.length, noEstimate: rows.filter(row => !row.lower).length,
          levels: levels.map(level => {
            const reference = rows.filter(row => row.reference === level).length;
            return { level, reference, reported: rows.filter(row => row.lower === level || row.upper === level).length, belowMinimum: reference < min };
          }),
          items: itemMetrics(rows, min), ratings: rater.length >= min ? agreement(rater) : { n: rater.length, belowMinimum: true },
          referenceComparison: referenceAgreement(rows, min), boundaries: cutMetrics(rows, min),
          accentGroups: cohortMetrics(rows, "accentGroup", min), deviceGroups: cohortMetrics(rows, "deviceGroup", min),
        };
      }))),
  };
}
