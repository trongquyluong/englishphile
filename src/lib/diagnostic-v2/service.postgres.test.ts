import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { getActiveLearningRecommendations, getLearnerDiagnosticResult, selectDiagnosticQuestions } from "@/lib/diagnostic";
import { pilotLearnerAllowed } from "./feature";
import { getPublicNotificationFeed, markNotificationReadForUser, publishDiagnosticRolloutAnnouncement } from "@/lib/notifications/service";
import { pilotForm } from "./pilot";
import { pilotPractice } from "./recommendations";
import { getRecording, learnerView, playPilot, reviewDetail, saveRecording, startPilot, submitReview, updatePilot } from "./service";
import type { Answers, Module, ProductiveForm, Skill } from "./types";

vi.mock("server-only", () => ({}));

const schema = process.env.DIAGNOSTIC_V2_INTEGRATION;
const integration = describe.skipIf(schema !== "legacy" && schema !== "v2");

integration("Diagnostic on real isolated PostgreSQL", () => {
  const ids = Array.from({ length: 5 }, () => `v2-${randomUUID()}`);
  const [learner, first, second, adjudicator, stranger] = ids;
  const slug = `diagnostic-regression-${randomUUID()}`;
  const touched: string[] = [];

  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (db.hostname !== "127.0.0.1" || db.pathname !== `/englishphile_v2_release_${schema === "legacy" ? "legacy" : "pilot"}`) {
      throw new Error("Expected a named local disposable Diagnostic database.");
    }
    vi.stubEnv("SESSION_SECRET", "synthetic-diagnostic-v2-integration-secret");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await prisma.user.createMany({ data: ids.map(id => ({
      id, email: `${id}@example.invalid`, displayName: id, passwordHash: "synthetic-fixture", role: id === learner || id === stranger ? "STUDENT" : "ADMIN",
    })) });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (touched.length) await prisma.problem.deleteMany({ where: { id: { in: touched } } });
    if (touched.length || (process.env.DATABASE_URL ?? "").includes("127.0.0.1:55439/englishphile_v2_release_")) {
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.$disconnect();
  });

  async function problem(suffix: string, overrides: { skillType?: "LISTENING" | "READING"; contentStatus?: "PUBLISHED" | "DRAFT" } = {}) {
    const created = await prisma.problem.create({ data: {
      title: suffix, slug: `${slug}-${suffix}`, difficulty: "HSG", contentStatus: "PUBLISHED",
      skillType: "READING", questionType: "READING_MCQ", statement: "The school library closes at four.",
      ...overrides, questions: { create: { type: "READING_MCQ", skillType: "READING", difficulty: "B2",
        prompt: "When does the library close?", options: ["Three", "Four", "Five", "Six"], answer: { correctOption: "B" }, contentStatus: "PUBLISHED" } },
    } });
    touched.push(created.id);
    return created;
  }

  function answers(module: Module, misses: string[] = []): Answers {
    return Object.fromEntries(module.stimuli.flatMap(source => source.questions.map(q =>
      [q.id, String(misses.includes(q.id) ? (q.key + 1) % q.options.length : q.key)])));
  }

  if (schema === "legacy") it("keeps V1 selection, nested Problem returns and historical results on unmigrated schema", async () => {
    const [present] = await prisma.$queryRaw<Array<{ relation: string | null }>>`SELECT to_regclass('"DiagnosticV2Attempt"')::text AS relation`;
    expect(present.relation).toBeNull();
    const p = await problem("legacy");
    await prisma.learningRecommendation.create({ data: {
      userId: learner, problemId: p.id, recommendationType: "NEXT_PROBLEM", reason: "legacy",
    } });
    const attempt = await prisma.diagnosticAttempt.create({ data: {
      userId: learner, status: "COMPLETED", score: 5, total: 7, estimatedLevel: "HSG", completedAt: new Date(),
    } });
    expect(await selectDiagnosticQuestions()).toBeDefined();
    expect(await getActiveLearningRecommendations(learner)).toEqual(expect.arrayContaining([
      expect.objectContaining({ problem: expect.objectContaining({ id: p.id, difficulty: "HSG" }) }),
    ]));
    expect(await getLearnerDiagnosticResult(attempt.id, learner)).toMatchObject({ id: attempt.id, estimatedLevel: "HSG" });
    expect(await getLearnerDiagnosticResult(attempt.id, stranger)).toBeNull();
    expect(pilotLearnerAllowed(learner, { NODE_ENV: "production", VERCEL_ENV: "production", DIAGNOSTIC_V2_PILOT_ENABLED: "1" })).toBe(false);
  });

  if (schema === "v2") {
    it("publishes one announcement visible only to the rollout cohort and hides it during rollback", async () => {
      vi.stubEnv("VERCEL_ENV", "production");
      vi.stubEnv("DIAGNOSTIC_V2_PILOT_ENABLED", "1");
      vi.stubEnv("DIAGNOSTIC_V2_ROLLOUT", "cohort");
      vi.stubEnv("DIAGNOSTIC_V2_LEARNER_IDS", learner);
      const key = "announcement:diagnostic-v2-cohort-rollout";
      try {
        const posts = await Promise.all([
          publishDiagnosticRolloutAnnouncement(first), publishDiagnosticRolloutAnnouncement(second),
        ]);
        expect(posts[0]).toEqual(posts[1]);
        const invited = await getPublicNotificationFeed({ userId: learner });
        expect(invited.items.filter(item => item.key === key)).toEqual([
          expect.objectContaining({ href: "/diagnostic", title: "Bài đánh giá năng lực đã được cập nhật" }),
        ]);
        for (const userId of [undefined, stranger]) {
          const feed = await getPublicNotificationFeed({ userId });
          expect(feed.items.some(item => item.key === key)).toBe(false);
        }
        expect(await markNotificationReadForUser(stranger, key)).toMatchObject({ ok: false });
        vi.stubEnv("DIAGNOSTIC_V2_PILOT_ENABLED", "0");
        expect(await publishDiagnosticRolloutAnnouncement(first)).toBeNull();
        expect((await getPublicNotificationFeed({ userId: learner })).items.some(item => item.key === key)).toBe(false);
      } finally {
        await prisma.adminAnnouncement.deleteMany({ where: { id: "diagnostic-v2-cohort-rollout" } });
        vi.unstubAllEnvs();
        vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
      }
    });
    it("freezes routes through concurrent starts, draft replay and reloading, and keeps each skill independent", async () => {
      const attempts = await Promise.all([startPilot(learner, "READING"), startPilot(learner, "READING")]);
      const [{ id }] = attempts;
      expect(attempts.map(row => row.id)).toEqual([id, id]);
      const form = pilotForm("READING");
      if (form.kind !== "objective") throw new Error();
      const firstAnswers = answers(form.stageOne, [form.stageOne.stimuli[0].questions[0].id, form.stageOne.stimuli[1].questions[0].id]);
      const save = { operation: "save" as const, id, revision: 0, mutationId: randomUUID(), answers: firstAnswers };
      await updatePilot(learner, save);
      expect(await learnerView(learner, "READING")).toMatchObject({ answers: firstAnswers, revision: 1, stage: { number: 1 } });
      const submit = { ...save, operation: "submit" as const, revision: 1, mutationId: randomUUID() };
      await Promise.all([updatePilot(learner, submit), updatePilot(learner, submit)]);
      expect(await learnerView(learner, "READING")).toMatchObject({ revision: 2, stage: { number: 2 } });
      const routed = form.routes.MID!;
      await updatePilot(learner, { ...submit, revision: 2, mutationId: randomUUID(), answers: answers(routed) });
      expect(await learnerView(learner, "READING")).toMatchObject({ outcome: { low: "B2" } });

      const lf = pilotForm("LISTENING");
      if (lf.kind !== "objective") throw new Error();
      const { id: listeningId } = await startPilot(learner, "LISTENING");
      const play = async (module: Module) => {
        for (const source of module.stimuli) {
          const request = { id: listeningId, sourceId: source.id, playId: randomUUID() };
          expect((await playPilot(learner, request)).byteLength).toBeGreaterThan(1000);
          await playPilot(learner, request);
        }
      };
      expect(await learnerView(learner, "LISTENING")).not.toHaveProperty("review");
      await play(lf.stageOne);
      await updatePilot(learner, { operation: "submit", id: listeningId, revision: 0, mutationId: randomUUID(), answers: answers(lf.stageOne) });
      expect(await learnerView(learner, "LISTENING")).not.toHaveProperty("review");
      await play(lf.fallback!);
      await updatePilot(learner, { operation: "submit", id: listeningId, revision: 1, mutationId: randomUUID(), answers: answers(lf.fallback!) });
      expect(await learnerView(learner, "LISTENING")).toMatchObject({ outcome: { low: "B1", high: "B2" }, review: expect.any(Array) });

      for (const [name, skill, level] of [["reading", "READING", "B2"], ["listening", "LISTENING", "B1"]] as const) {
        const right = await problem(name, { skillType: skill });
        const draft = await problem(`${name}-draft`, { skillType: skill, contentStatus: "DRAFT" });
        await prisma.diagnosticV2ProblemLevel.createMany({ data: [{ problemId: right.id, level }, { problemId: draft.id, level }] });
        const view = await learnerView(learner, skill as Skill);
        expect(await pilotPractice(learner, skill, view?.outcome)).toMatchObject({ href: `/problems/${right.slug}` });
        await prisma.userProblemStatus.create({ data: { userId: learner, problemId: right.id, status: "SOLVED" } });
        expect((await pilotPractice(learner, skill, view?.outcome)).note).toContain(`Chưa có bài`);
      }

      vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
      expect(await learnerView(learner, "LISTENING")).toBeNull();
      await expect(playPilot(learner, { id: listeningId, sourceId: lf.stageOne.stimuli[0].id, playId: randomUUID() })).rejects.toMatchObject({ status: 404 });
      vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    }, 30_000);

    it("keeps independent votes blind and preserves audio ownership, deletion and expiry", async () => {
      const { id } = await startPilot(learner, "SPEAKING", "MID");
      const form = pilotForm("SPEAKING", "MID") as ProductiveForm;
      const [one, two] = form.tasks;
      const audio = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, ...Array(1024).fill(0)]);
      const upload = (taskId: string, revision: number) => saveRecording(learner, id, taskId, { revision, uploadId: randomUUID(), audio, mimeType: "audio/webm" });
      await upload(one.id, 0);
      await upload(two.id, 1);
      expect(await getRecording(first, "FIRST", id, one.id)).toBeNull();
      expect(await getRecording(learner, null, id, one.id)).not.toBeNull();
      expect(await getRecording(stranger, null, id, one.id)).toBeNull();
      await updatePilot(learner, { operation: "submit", id, revision: 2, mutationId: randomUUID(), answers: {} });
      expect(await learnerView(learner, "SPEAKING")).toMatchObject({ status: "PENDING" });
      const vote = (level: "B1" | "B2") => ({ id, round: 1, mutationId: randomUUID(), rationale: "synthetic rubric fixture",
        audioIssue: false, insufficientEvidence: false,
        ratings: Object.fromEntries(form.tasks.map(task => [task.id, Object.fromEntries(form.rubric.criteria.map(criterion => [criterion.id, level]))])),
      });
      await submitReview(first, "FIRST", vote("B1"));
      await expect(submitReview(first, "SECOND", vote("B2"))).rejects.toMatchObject({ status: 409 });
      expect(await reviewDetail(id, second, "SECOND")).toMatchObject({ otherReviews: [], canScore: true });
      expect(await reviewDetail(id, adjudicator, "ADJUDICATOR")).toBeNull();
      await submitReview(second, "SECOND", vote("B2"));
      expect((await reviewDetail(id, adjudicator, "ADJUDICATOR"))?.otherReviews).toHaveLength(2);
      await submitReview(adjudicator, "ADJUDICATOR", vote("B2"));
      const view = await learnerView(learner, "SPEAKING");
      expect(view).toMatchObject({ status: "ESTIMATE", outcome: { low: "B2" } });
      await prisma.diagnosticV2Recording.update({ where: { attemptId_taskId: { attemptId: id, taskId: one.id } }, data: { expiresAt: new Date(0) } });
      expect(await getRecording(learner, null, id, one.id)).toBeNull();
      expect(await getRecording(learner, null, id, two.id)).not.toBeNull();
      await updatePilot(learner, { operation: "delete-recordings", id, revision: view!.revision, mutationId: randomUUID() });
      expect(await getRecording(learner, null, id, two.id)).toBeNull();
    });
  }
});
