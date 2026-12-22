import { bandLevels, levels, type Answers, type Evidence, type Module, type ObjectiveForm, type Outcome, type ProductiveForm, type Progress, type TaskRatings } from "./types";

export function allModules(form: ObjectiveForm) {
  const candidates = [form.stageOne, ...Object.values(form.routes), form.fallback, ...Object.values(form.confirmation)];
  return [...new Map(candidates.flatMap(part => part ? [[part.id, part] as const] : [])).values()];
}

export function currentModule(form: ObjectiveForm, progress: Progress) {
  return allModules(form).find(part => part.id === progress.modules.at(-1));
}

export function moduleReady(form: ObjectiveForm, part?: Module) {
  if (!part?.stimuli.length || new Set(part.stimuli.map(source => source.id)).size !== part.stimuli.length) return false;
  const questions = part.stimuli.flatMap(source => source.questions);
  return new Set(questions.map(question => question.id)).size === questions.length &&
    part.stimuli.every(source => source.questions.length >= 2 &&
      (form.skill === "READING" ? !!source.text?.trim() : !!(source.audio && source.source?.transcript.trim() && source.source.license)) &&
      source.questions.every(question => Number.isInteger(question.key) && question.key >= 0 &&
        question.key < question.options.length && question.options.length === 4 &&
        new Set(question.options.map(option => option.trim())).size === 4 && question.options.every(option => option.trim()) &&
        question.prompt.trim() && question.rationale.trim()));
}

export function validObjectiveDraft(part: Module, answers: Answers, complete = false) {
  const questions = part.stimuli.flatMap(source => source.questions);
  const byId = new Map(questions.map(question => [question.id, question]));
  return (!complete || Object.keys(answers).length === questions.length) &&
    Object.entries(answers).every(([id, index]) => /^[0-3]$/.test(index) && !!byId.get(id)?.options[Number(index)]);
}

const insufficient = (reason: Outcome["reason"]): Outcome => ({ status: "INSUFFICIENT", reason });
const tally = (part: Module, evidence: Evidence[]) => {
  const correct = new Set(evidence.filter(item => item.correct).map(item => item.id));
  return part.stimuli.map(source => ({ source, hits: source.questions.filter(question => correct.has(question.id)).length }));
};

function decide(form: ObjectiveForm, progress: Progress, route: Module): { result?: Outcome; next?: Module } {
  const sources = form.skill === "LISTENING" ? [...form.stageOne.stimuli, ...route.stimuli] : route.stimuli;
  const stats = tally({ id: route.id, stimuli: sources }, progress.evidence);
  const audited = (form.rules.decisionLevels[route.id] ?? []).flatMap(level => {
    const cut = form.rules.levelCuts[level];
    const samples = stats.filter(row => row.source.level === level);
    if (!cut || samples.length < cut.minimumSources || samples.reduce((n, row) => n + row.source.questions.length, 0) < cut.pass) return [];
    const hits = samples.reduce((n, row) => n + row.hits, 0);
    const confirmed = form.confirmation[level];
    const hasConfirmation = !!confirmed && progress.modules.includes(confirmed.id);
    const confirmationHits = hasConfirmation ? tally(confirmed, progress.evidence).reduce((n, row) => n + row.hits, 0) : 0;
    const confirmationTotal = confirmed?.stimuli.reduce((n, row) => n + row.questions.length, 0) ?? 0;
    const spread = samples.filter(row => row.hits > 0).length;
    const passed = hasConfirmation
      ? hits >= cut.near && spread >= cut.minimumSources && confirmationHits === confirmationTotal
      : hits >= cut.pass && spread >= cut.minimumSources;
    const near = hits >= cut.near && hits <= cut.pass && spread >= cut.minimumSources &&
      (!hasConfirmation || (confirmationHits > 0 && confirmationHits < confirmationTotal));
    return [{ level, near, supported: passed, confirmed }];
  });

  const first = audited[0];
  const second = audited[1];
  if (!first || audited.length !== 2) return { result: insufficient("thin-bank") };
  const boundary = second.near ? second : first.near && !second.supported ? first : undefined;
  if (progress.modules.length === 2 && boundary && moduleReady(form, boundary.confirmed)) return { next: boundary.confirmed };

  if (second.supported && !first.supported) return { result: insufficient("inconsistent") };
  if (!first.supported) return { result: insufficient(first.near ? "boundary" : "below-floor") };

  if (form.fallback?.id === route.id && form.rules.fallbackRange) {
    const { levels: [low, high], minHitsOnEachSource } = form.rules.fallbackRange;
    const lower = stats.filter(row => row.source.level === low);
    const upper = stats.filter(row => row.source.level === high);
    if (second.supported && lower.length && upper.length && [...lower, ...upper].every(row => row.hits >= minHitsOnEachSource)) {
      return { result: { status: "ESTIMATE", reason: "thin-bank", low, high } };
    }
    if ([...lower, ...upper].some(row => row.hits >= minHitsOnEachSource)) return { result: insufficient("thin-bank") };
  }

  if (second.near && (!second.supported || !second.confirmed)) {
    return { result: { status: "ESTIMATE", reason: "boundary", low: first.level, high: second.level } };
  }
  return { result: { status: "ESTIMATE", reason: "objective", low: second.supported ? second.level : first.level } };
}

export function submitObjective(form: ObjectiveForm, progress: Progress, answers: Answers): Progress | null {
  const part = currentModule(form, progress);
  if (!part || !moduleReady(form, part) || !validObjectiveDraft(part, answers, true)) return null;
  if (form.skill === "LISTENING" && part.stimuli.some(source => !progress.plays[source.id]?.length)) return null;

  const evidence = part.stimuli.flatMap(source => source.questions.map(question =>
    ({ id: question.id, sourceId: source.id, level: source.level, correct: Number(answers[question.id]) === question.key })));
  const updated = { ...progress, answers: { ...progress.answers, ...answers }, evidence: [...progress.evidence, ...evidence] };
  if (progress.modules.length === 1) {
    const correct = evidence.filter(item => item.correct).length;
    const band = correct <= form.rules.routeLowMax ? "LOW" : correct >= form.rules.routeHighMin ? "HIGH" : "MID";
    const route = form.routes[band];
    const next = moduleReady(form, route) && route!.stimuli.length >= form.rules.minimumRouteSources ? route :
      moduleReady(form, form.fallback) && form.fallback!.stimuli.length >= form.rules.minimumRouteSources ? form.fallback : undefined;
    return next ? { ...updated, modules: [...progress.modules, next.id] } : { ...updated, outcome: insufficient("thin-bank") };
  }

  const route = allModules(form).find(candidate => candidate.id === updated.modules[1]);
  if (!route) return { ...updated, outcome: insufficient("thin-bank") };
  const { next, result } = decide(form, updated, route);
  return next ? { ...updated, modules: [...updated.modules, next.id] } : { ...updated, outcome: result };
}

export function validTaskRatings(form: ProductiveForm, ratings: TaskRatings) {
  return Object.keys(ratings).length === form.tasks.length && form.tasks.every(({ id }) => {
    const marks = ratings[id];
    return marks && Object.keys(marks).length === form.rubric.criteria.length &&
      form.rubric.criteria.every(criterion => levels.includes(marks[criterion.id]));
  });
}

export function productiveOutcome(form: ProductiveForm, ratings: TaskRatings): Outcome {
  const [floor, ceiling] = bandLevels[form.band].map(level => levels.indexOf(level));
  const evidence = form.tasks.map(({ id }) => {
    const marks = form.rubric.criteria.map(criterion => levels.indexOf(ratings[id][criterion.id])).sort((a, b) => a - b);
    return { low: Math.min(marks[2], marks[0] + 1, levels.indexOf(ratings[id].task)), lowest: marks[0] };
  });
  const min = Math.min(...evidence.map(task => task.low));
  const max = Math.max(...evidence.map(task => task.low));
  if (min < floor || max > ceiling || max - min > 1 || evidence.some(task => task.lowest < floor - 1)) {
    return insufficient("limited-task");
  }
  return { status: "ESTIMATE", reason: "human", low: levels[min], ...(max > min ? { high: levels[max] } : {}) };
}

export function decisionsAgree(first: Outcome, second: Outcome) {
  return first.status === second.status && first.low === second.low && first.high === second.high &&
    (first.status !== "INSUFFICIENT" || first.reason === second.reason);
}
