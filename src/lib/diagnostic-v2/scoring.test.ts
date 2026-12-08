import { describe, expect, it } from "vitest";
import { diagnosticV2Enabled, pilotLearnerAllowed, reviewerSlot } from "./feature";
import { listeningForm } from "./pilot/listening";
import { productiveForm } from "./pilot/productive";
import { readingForm } from "./pilot/reading-form";
import { currentModule, decisionsAgree, productiveOutcome, submitObjective, validTaskRatings } from "./scoring";
import type { Level, ObjectiveForm, Progress, TaskRatings } from "./types";

function start(form: ObjectiveForm): Progress {
  return { modules: [form.stageOne.id], answers: {}, evidence: [], plays: {} };
}

function attempt(form: ObjectiveForm, progress: Progress, picks: boolean[]) {
  const part = currentModule(form, progress)!;
  const answers = Object.fromEntries(part.stimuli.flatMap(source => source.questions)
    .map(({ id, key }, i) => [id, String(picks[i] ? key : (key + 1) % 4)]));
  const updated = { ...progress, plays: { ...progress.plays, ...Object.fromEntries(part.stimuli.map(source => [source.id, ["play"]])) } };
  return submitObjective(form, updated, answers)!;
}

describe("objective pilot", () => {
  it("confirms an A1/A2 boundary from a different passage and reports a range when mixed", () => {
    const routed = attempt(readingForm, start(readingForm), [true]);
    expect(routed.modules.at(-1)).toBe("reading-low");
    const boundary = attempt(readingForm, routed, [true, true, true, true, true, false, true, false]);
    expect(boundary.modules.at(-1)).toBe("confirm-a2");
    expect(boundary.outcome).toBeUndefined();
    expect(attempt(readingForm, boundary, [true, false]).outcome).toEqual({ status: "ESTIMATE", reason: "boundary", low: "A1", high: "A2" });
    expect(attempt(readingForm, boundary, [true, true]).outcome?.low).toBe("A2");
    expect(attempt(readingForm, boundary, [false, false]).outcome?.low).toBe("A1");
  });

  it("tests the C1/C2 boundary beyond the routing module", () => {
    const routed = attempt(readingForm, start(readingForm), [true, true, true, true]);
    expect(routed.modules.at(-1)).toBe("reading-high");
    const boundary = attempt(readingForm, routed, [true, true, true, true, true, true, true, false]);
    expect(boundary.modules.at(-1)).toBe("confirm-c2");
    expect(attempt(readingForm, boundary, [true, true]).outcome?.low).toBe("C2");
    expect(attempt(readingForm, boundary, [true, false]).outcome).toMatchObject({ low: "C1", high: "C2" });
    expect(attempt(readingForm, boundary, [false, false]).outcome?.low).toBe("C1");
  });

  it("reports insufficient evidence below the floor instead of awarding A1", () => {
    const routed = attempt(readingForm, start(readingForm), []);
    expect(attempt(readingForm, routed, []).outcome).toEqual({ status: "INSUFFICIENT", reason: "below-floor" });
  });

  it("uses the balanced fallback and rejects an unavailable bank", () => {
    const reduced = { ...readingForm, routes: { HIGH: { id: "empty", stimuli: [] } } };
    expect(attempt(reduced, start(reduced), [true, true, true, true]).modules.at(-1)).toBe("reading-mid");
    const empty = { ...reduced, fallback: undefined };
    expect(attempt(empty, start(empty), [true, true, true, true]).outcome).toEqual({ status: "INSUFFICIENT", reason: "thin-bank" });
  });

  it("requires all current answers and audio grants before scoring", () => {
    expect(submitObjective(readingForm, start(readingForm), { "garden-1": "1" })).toBeNull();
    const answers = Object.fromEntries(listeningForm.stageOne.stimuli.flatMap(source => source.questions).map(q => [q.id, String(q.key)]));
    expect(submitObjective(listeningForm, start(listeningForm), answers)).toBeNull();
    expect(submitObjective(readingForm, start(readingForm), { "pool-1": "1" })).toBeNull();
  });

  it("keeps an uneven four-skill profile as independent evidence", () => {
    const routedListen = attempt(listeningForm, start(listeningForm), [true, true, true, true]);
    const listen = attempt(listeningForm, routedListen, Array(10).fill(true)).outcome;
    const routedRead = attempt(readingForm, start(readingForm), [true, true, false, false]);
    const read = attempt(readingForm, routedRead, Array(8).fill(true)).outcome;
    expect(listen).toEqual({ status: "ESTIMATE", reason: "thin-bank", low: "B1", high: "B2" });
    expect(read).toMatchObject({ low: "B2", reason: "objective" });
  });
});

describe("productive evidence", () => {
  const form = productiveForm("WRITING", "MID");
  function marks(first: Level, second: Level): TaskRatings {
    return Object.fromEntries(form.tasks.map((task, i) => [task.id, Object.fromEntries(form.rubric.criteria.map(criterion =>
      [criterion.id, i === 0 ? first : second]))]));
  }

  it("requires both tasks and each rubric dimension, then supports an adjacent estimate", () => {
    expect(validTaskRatings(form, {})).toBe(false);
    expect(validTaskRatings(form, marks("B1", "B2"))).toBe(true);
    expect(productiveOutcome(form, marks("B1", "B2"))).toEqual({ status: "ESTIMATE", reason: "human", low: "B1", high: "B2" });
  });
  it("does not extrapolate outside the sampled route and distinguishes retakes from weak evidence", () => {
    const insufficient = productiveOutcome(form, marks("A2", "B1"));
    expect(insufficient).toEqual({ status: "INSUFFICIENT", reason: "limited-task" });
    expect(decisionsAgree(insufficient, { status: "INSUFFICIENT", reason: "audio" })).toBe(false);
  });
});

describe("pilot configuration", () => {
  it("defaults off and refuses Production even when enabled", () => {
    expect(diagnosticV2Enabled({ NODE_ENV: "development" })).toBe(false);
    expect(diagnosticV2Enabled({ NODE_ENV: "production", VERCEL_ENV: "production", DIAGNOSTIC_V2_PILOT_ENABLED: "1" })).toBe(false);
    expect(diagnosticV2Enabled({ NODE_ENV: "production", VERCEL_ENV: "preview", DIAGNOSTIC_V2_PILOT_ENABLED: "1" })).toBe(true);
  });
  it("limits Preview learner entry to enrolled accounts", () => {
    const env = { NODE_ENV: "production" as const, VERCEL_ENV: "preview", DIAGNOSTIC_V2_PILOT_ENABLED: "1" };
    expect(pilotLearnerAllowed("first", env)).toBe(false);
    expect(pilotLearnerAllowed("first", { ...env, DIAGNOSTIC_V2_LEARNER_IDS: " first ,second" })).toBe(true);
    expect(pilotLearnerAllowed("other", { ...env, DIAGNOSTIC_V2_LEARNER_IDS: "first,second" })).toBe(false);
  });
  it("requires three distinct named reviewers", () => {
    expect(reviewerSlot("first", { DIAGNOSTIC_V2_FIRST_REVIEWER_ID: "first", DIAGNOSTIC_V2_SECOND_REVIEWER_ID: "first",
      DIAGNOSTIC_V2_ADJUDICATOR_ID: "third" })).toBeNull();
    expect(reviewerSlot("first", { DIAGNOSTIC_V2_FIRST_REVIEWER_ID: "first", DIAGNOSTIC_V2_SECOND_REVIEWER_ID: "second",
      DIAGNOSTIC_V2_ADJUDICATOR_ID: "third" })).toBe("FIRST");
  });
});
