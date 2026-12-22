import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ setSession: vi.fn(), source: "source-one", grantId: null as string | null, userId: "" }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(path); } }));
vi.mock("@/lib/auth/session", () => ({
  setSession: mocks.setSession, clearSession: vi.fn(),
  getCurrentUser: async () => ({ id: mocks.userId, role: "STUDENT", email: "learner@example.invalid" }),
}));
vi.mock("@/lib/auth/request-context", () => ({ getAuthRequestSourceKey: async () => mocks.source }));
vi.mock("@/lib/auth/post-response", () => ({
  schedulePostResponseTask: (_event: string, run: () => Promise<void>) => run(),
}));

vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: async () => ({ valid: true }) }));
vi.mock("@/lib/security/access-grant", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/security/access-grant")>(),
  getContestAttemptAccess: async () => ({ grantId: mocks.grantId }),
}));

import { POST as timedContestRequest } from "@/app/api/contests/timed/[slug]/route";
import { importJsonPayload, validateJsonImport } from "@/lib/import/json-importer";
import { signInAction } from "@/app/auth/actions";
import { hashPasswordAsync, verifyLoginPasswordAsync } from "@/lib/auth/password";
import {
  ContestAttemptUnavailable, ContestSubmissionConflict, createContestAttempt, findContestByIdOrSlug, loadContestAttempt, submitContestAttempt,
} from "@/lib/contests";
import { markNotificationReadForUser } from "@/lib/notifications/service";
import { prisma } from "@/lib/prisma";
import { revokeContestAccessGrants } from "@/lib/security/access-grant";
import { cleanupExpiredRateLimits, RATE_LIMITS } from "@/lib/security/rate-limit";

const databaseName = "englishphile_daybreak_test";
const run = process.env.RUN_DAYBREAK_POSTGRES_INTEGRATION === "1";
const ownerId = "learner-" + randomUUID();
const peerId = "peer-" + randomUUID();
const adminId = "admin-" + randomUUID();
const email = "learner@example.invalid";
const password = "SyntheticPassword123!";
const contestIds: string[] = [];
const problemIds: string[] = [];
const announcementIds: string[] = [];
type Publication = "PUBLISHED" | "DRAFT" | "NEEDS_REVIEW" | "ARCHIVED";

async function contestFixture(visibility: "PUBLIC" | "PRIVATE" = "PRIVATE") {
  const problem = await prisma.problem.create({ data: {
    slug: "daybreak-" + randomUUID(), title: "Synthetic problem", statement: "Choose one answer.",
    skillType: "MULTIPLE_CHOICE", questionType: "MCQ", difficulty: "B2", contentStatus: "PUBLISHED",
    questions: { create: {
      contentStatus: "PUBLISHED", skillType: "MULTIPLE_CHOICE", type: "MCQ", difficulty: "B2",
      prompt: "Choose the correct word.", options: [{ id: "A", text: "A" }, { id: "B", text: "B" }],
      answer: { correctOptionId: "A" },
    } },
  }, include: { questions: true } });
  problemIds.push(problem.id);
  const contest = await prisma.contest.create({ data: {
    slug: "daybreak-" + randomUUID(), title: "Synthetic contest", status: "LIVE", visibility,
    durationMinutes: 30, accessCode: visibility === "PRIVATE" ? "synthetic-only" : null,
    problems: { create: { problemId: problem.id, section: "Use of English" } },
  } });
  contestIds.push(contest.id);
  const grant = await prisma.contestAccessGrant.create({ data: {
    contestId: contest.id, userId: ownerId, expiresAt: new Date(Date.now() + 3600_000),
  } });
  return { contest, problem, grant, access: { grantId: grant.id } };
}

function form(address: string, submittedPassword: string) {
  const data = new FormData();
  data.set("email", address);
  data.set("password", submittedPassword);
  return data;
}

function timedRequest(slug: string, attemptId: string, command: object) {
  return timedContestRequest(new Request("http://test.invalid", {
    method: "POST", body: JSON.stringify({ attempt: attemptId, command }),
  }), { params: Promise.resolve({ slug }) });
}

describe.skipIf(!run)("Daybreak production boundaries on disposable PostgreSQL", () => {
  let safe = false;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (process.env.CONFIRM_DISPOSABLE_DAYBREAK_DATABASE !== "1" ||
        url.hostname !== "127.0.0.1" || url.pathname !== "/" + databaseName) throw new Error("Expected disposable Daybreak database");
    const [row] = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (row.name !== databaseName) throw new Error("Wrong Daybreak database");
    safe = true;
    vi.stubEnv("SESSION_SECRET", "synthetic-daybreak-postgres-secret");
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.userId = ownerId;
    const passwordHash = await hashPasswordAsync(password);
    await prisma.user.createMany({ data: [ownerId, peerId, adminId].map((id) => ({
      id, email: id === ownerId ? email : id + "@example.invalid", displayName: "Synthetic learner", passwordHash,
      role: id === adminId ? "ADMIN" : "STUDENT",
    })) });
  });

  afterAll(async () => {
    if (!safe) return;
    await prisma.adminAnnouncement.deleteMany({ where: { id: { in: announcementIds } } });
    await prisma.contest.deleteMany({ where: { id: { in: contestIds } } });
    await prisma.problem.deleteMany({ where: { id: { in: problemIds } } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, peerId, adminId] } } });
    await prisma.rateLimitBucket.deleteMany({ where: { action: { startsWith: "sign-in-" } } });
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it("limits source churn before hashing or allocating another source/account bucket and keeps unrelated sources usable", async () => {
    const wrong = encodeURIComponent("Email hoặc mật khẩu không đúng.");
    const denied = encodeURIComponent("Không thể xử lý yêu cầu. Vui lòng thử lại sau.");
    const source = "first-" + randomUUID();
    mocks.source = source;
    for (let i = 0; i < 8; i++) {
      await expect(signInAction(form(email, "incorrect"))).rejects.toThrow(wrong);
    }
    await expect(signInAction(form(email, password))).rejects.toThrow(denied);
    for (let i = 9; i < 24; i++) {
      await expect(signInAction(form("unregistered-" + i + "@example.invalid", "incorrect"))).rejects.toThrow(wrong);
    }
    const pair = RATE_LIMITS.SIGN_IN_SOURCE_ACCOUNT(source, "new@example.invalid");
    await expect(signInAction(form("new@example.invalid", password))).rejects.toThrow(denied);
    expect(await prisma.rateLimitBucket.findUnique({ where: { action_subject: {
      action: pair.action, subject: pair.subject,
    } } })).toBeNull();
    mocks.source = "second-" + randomUUID();
    await expect(signInAction(form(email, password))).rejects.toThrow("/dashboard");
    expect(mocks.setSession).toHaveBeenCalledWith(ownerId, 1);
    expect(await verifyLoginPasswordAsync(password, null)).toBe(false);
  }, 20_000);

  it("removes expired limiter rows and retains active rows", async () => {
    const now = new Date();
    await prisma.rateLimitBucket.createMany({ data: [
      { action: "sign-in-cleanup-test", subject: "expired", expiresAt: new Date(now.getTime() - 1000) },
      { action: "sign-in-cleanup-test", subject: "active", expiresAt: new Date(now.getTime() + 60_000) },
    ] });
    expect((await cleanupExpiredRateLimits()).status).toBe("success");
    expect(await prisma.rateLimitBucket.findMany({ where: { action: "sign-in-cleanup-test" }, select: { subject: true } }))
      .toEqual([{ subject: "active" }]);
  });

  it("starts, saves and submits with a current private grant and rejects a foreign attempt ID", async () => {
    const { contest, problem, access } = await contestFixture();
    const started = await createContestAttempt(contest, ownerId, access);
    if (!started.ok) throw new Error(started.message);
    const attempt = started.attempt;
    expect(await loadContestAttempt(contest.id, attempt.id, peerId, access, "resume")).toBeNull();
    const command = { version: attempt.questionVersion!, revision: 0, fields: {
      ["answer:" + problem.id + ":" + problem.questions[0].id]: "A",
    } };
    mocks.grantId = access.grantId;
    const saved = await timedRequest(contest.slug, attempt.id, { operation: "save", ...command });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ revision: 1, fields: command.fields });
    const submitted = await submitContestAttempt(contest, attempt.id, ownerId, {}, {}, {
      operation: "submit", ...command, revision: 1,
    }, access);
    expect(submitted).toMatchObject({ status: "SUBMITTED", score: 1, total: 1 });
  });

  it("keeps a legacy untimed attempt and grades only after the learner reopens the current form", async () => {
    const { contest, problem, access } = await contestFixture();
    const untimed = await prisma.contest.update({ where: { id: contest.id }, data: { durationMinutes: null } });
    const legacy = await prisma.contestAttempt.create({ data: { contestId: contest.id, userId: ownerId } });
    const entries = new FormData();
    entries.set("answer:" + problem.id + ":" + problem.questions[0].id, "A");
    const submit = (version: string | null) => submitContestAttempt(
      untimed, legacy.id, ownerId, {}, {}, undefined, access, entries, false, version,
    );

    const started = await createContestAttempt(untimed, ownerId, access);
    expect(started).toMatchObject({ ok: true, attempt: { id: legacy.id, questionVersion: null } });
    await expect(submit(null)).rejects.toBeInstanceOf(ContestSubmissionConflict);
    const resumed = await loadContestAttempt(untimed.id, legacy.id, ownerId, access, "resume");
    expect(resumed?.attempt).toMatchObject({ id: legacy.id, questionVersion: expect.any(String) });
    await expect(submit(null)).rejects.toBeInstanceOf(ContestSubmissionConflict);
    await expect(submit(resumed?.attempt.questionVersion ?? null)).resolves.toMatchObject({
      id: legacy.id, score: 1, total: 1, status: "SUBMITTED",
    });
    expect(await prisma.contestAttempt.count({ where: { contestId: contest.id } })).toBe(1);
  });

  it("denies outdated grants after rotation even if a stale grant row remains", async () => {
    const { contest, access } = await contestFixture();
    const started = await createContestAttempt(contest, ownerId, access);
    if (!started.ok) throw new Error(started.message);
    await prisma.contest.update({ where: { id: contest.id }, data: {
      accessCodeUpdatedAt: new Date(Date.now() + 1000),
    } });
    expect(await loadContestAttempt(contest.id, started.attempt.id, ownerId, access, "resume")).toBeNull();
    expect((await createContestAttempt(contest, ownerId, access)).ok).toBe(false);
  });

  it("serializes revocation ahead of an overlapping submission and preserves the saved row", async () => {
    const { contest, access } = await contestFixture();
    const started = await createContestAttempt(contest, ownerId, access);
    if (!started.ok) throw new Error(started.message);
    const attempt = started.attempt;
    let reportLock!: () => void;
    let releaseLock!: () => void;
    const locked = new Promise<void>((resolve) => { reportLock = resolve; });
    const release = new Promise<void>((resolve) => { releaseLock = resolve; });
    const revoking = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Contest" WHERE "id" = ${contest.id} FOR UPDATE`;
      reportLock();
      await release;
      await tx.contestAccessGrant.deleteMany({ where: { contestId: contest.id } });
    });
    await locked;
    const submission = expect(submitContestAttempt(contest, attempt.id, ownerId, {}, {}, undefined, access))
      .rejects.toBeInstanceOf(ContestAttemptUnavailable);
    let waiting = false;
    try {
      for (let i = 0; i < 40 && !waiting; i++) {
        const [row] = await prisma.$queryRaw<{ waiting: boolean }[]>`
          SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock'
            AND datname = current_database() AND query LIKE '%"TimedMockPaper"%') AS waiting
        `;
        waiting = row.waiting;
        if (!waiting) await delay(25);
      }
    } finally {
      releaseLock();
    }
    await Promise.all([submission, revoking]);
    expect(waiting).toBe(true);

    expect(await loadContestAttempt(contest.id, attempt.id, ownerId, access, "resume")).toBeNull();
    mocks.grantId = access.grantId;
    const api = await timedRequest(contest.slug, attempt.id, { operation: "read" });
    expect(api.status).toBe(404);
    expect(await api.json()).not.toHaveProperty("fields");
    await expect(submitContestAttempt(contest, attempt.id, ownerId, {}, {}, {
      operation: "save", version: attempt.questionVersion!, revision: 0, fields: {},
    }, access)).rejects.toBeInstanceOf(ContestAttemptUnavailable);
    expect(await prisma.contestAttempt.findUnique({ where: { id: attempt.id } }))
      .toMatchObject({ status: "IN_PROGRESS", draftRevision: 0, submittedAt: null });
    expect(await revokeContestAccessGrants(contest.id)).toBe(0);
  });

  it.each<Publication>(["DRAFT", "NEEDS_REVIEW", "ARCHIVED"])("blocks all learner paths when a problem moves to %s", async (status) => {
    const { contest, problem } = await contestFixture("PUBLIC");
    const started = await createContestAttempt(contest, ownerId);
    if (!started.ok) throw new Error(started.message);
    await prisma.problem.update({ where: { id: problem.id }, data: { contentStatus: status } });
    expect(await findContestByIdOrSlug(contest.slug)).toBeNull();
    expect(await findContestByIdOrSlug(contest.slug, { adminPreview: true })).toBeTruthy();
    expect((await createContestAttempt(contest, peerId)).ok).toBe(false);
    expect(await loadContestAttempt(contest.id, started.attempt.id, ownerId, {}, "resume")).toBeNull();
    await expect(submitContestAttempt(contest, started.attempt.id, ownerId, {}, {})).rejects.toBeInstanceOf(ContestAttemptUnavailable);
    expect(await prisma.contestAttempt.count({ where: { contestId: contest.id } })).toBe(1);
  });

  it("fails closed on an unpublished child of a still-published problem", async () => {
    const { contest, problem } = await contestFixture("PUBLIC");
    await prisma.question.update({ where: { id: problem.questions[0].id }, data: { contentStatus: "NEEDS_REVIEW" } });
    expect(await findContestByIdOrSlug(contest.slug)).toBeNull();
    expect((await createContestAttempt(contest, ownerId)).ok).toBe(false);
  });

  it("resolves visible notification keys and only creates one receipt across duplicates", async () => {
    const now = new Date();
    const published = "daybreak-" + randomUUID();
    const draft = "daybreak-" + randomUUID();
    announcementIds.push(published, draft);
    await prisma.adminAnnouncement.createMany({ data: [
      { id: published, title: "Published", body: "Synthetic release", status: "PUBLISHED", publishedAt: now },
      { id: draft, title: "Draft", body: "Synthetic draft", status: "DRAFT" },
    ] });
    const privateContest = await prisma.contest.create({ data: {
      slug: "daybreak-" + randomUUID(), title: "Private fixture", visibility: "PRIVATE",
      status: "SCHEDULED", startsAt: new Date(now.getTime() + 60_000),
    } });
    contestIds.push(privateContest.id);
    for (const key of ["invalid", "announcement:missing", "announcement:" + draft, "contest:" + privateContest.id]) {
      expect(await markNotificationReadForUser(ownerId, key)).toMatchObject({ ok: false });
    }
    const key = "announcement:" + published;
    const results = await Promise.all(Array.from({ length: 5 }, () => markNotificationReadForUser(ownerId, key)));
    expect(results.every(({ ok }) => ok)).toBe(true);
    expect(await prisma.userNotificationRead.findMany({ where: { userId: ownerId }, select: { notificationKey: true } }))
      .toEqual([{ notificationKey: key }]);
  });
  it("validates and commits a legitimate JSON import through PostgreSQL without publishing it", async () => {
    const name = "Synthetic Daybreak Import " + randomUUID();
    const slug = "daybreak-import-" + randomUUID();
    const content = JSON.stringify({
      sourceCollection: { name },
      problems: [{
        title: "Synthetic import", slug, skillType: "MULTIPLE_CHOICE", questionType: "MCQ",
        difficulty: "B2", statement: "Choose the word that fits.",
        questions: [{ type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2",
          prompt: "Pick the synonym of tranquil.", options: [{ id: "A", text: "calm" }, { id: "B", text: "noisy" }],
          answer: { correctOptionId: "A" },
        }],
      }],
    });
    try {
      expect(await validateJsonImport(content)).toMatchObject({ ok: true });
      expect(await importJsonPayload(content, adminId)).toMatchObject({ status: "IMPORTED" });
      const problem = await prisma.problem.findUniqueOrThrow({ where: { slug }, include: { questions: true } });
      expect(problem.contentStatus).toBe("NEEDS_REVIEW");
      expect(problem.questions).toHaveLength(1);
    } finally {
      await prisma.problem.deleteMany({ where: { slug } });
      await prisma.sourceCollection.deleteMany({ where: { name } });
      await prisma.importBatch.deleteMany({ where: { userId: adminId } });
    }
  });

});
