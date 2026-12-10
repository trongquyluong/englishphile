import { PrismaClient, type Prisma, type SubmissionMode } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { getAnalyticsPeriod } from "../src/lib/admin-analytics/period";

const d = (value: string) => new Date(value + "Z");
export const fixtureAsOf = d("2026-12-08T08:00:00");
export const fixtureOwnerEmail = "owner@analytics-fixture.invalid";
export const fixtureQaIds = ["fixture-admin", "fixture-owner", "fixture-qa"];

export async function insertAnalyticsFixture(prisma: PrismaClient, password: string, asOf = fixtureAsOf) {
  // Shift all times by whole UTC days for a live Preview. The +07 boundaries
  // and expected 7/30/90-day results remain the same during the fixture day.
  const shift = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()) -
    Date.UTC(2026, 11, 8);
  const at = (value: string) => new Date(d(value).getTime() + shift);

  await prisma.$transaction(async tx => {
    const [identity] = await tx.$queryRaw<{ database: string }[]>`SELECT current_database() AS database`;
    if (identity.database !== "englishphile_analytics_fixture" || await tx.user.count() !== 0) {
      throw new Error("Use a newly migrated, empty englishphile_analytics_fixture database.");
    }
    const users = [
      { id: "fixture-admin", role: "ADMIN" as const, day: "2026-12-01T08:00:00" },
      { id: "fixture-owner", email: fixtureOwnerEmail, day: "2026-12-01T08:00:00" },
      { id: "fixture-qa", day: "2026-12-01T08:00:00" },
      { id: "fixture-a", day: "2026-11-27T00:00:00", verified: "2026-12-08T07:00:00" },
      { id: "fixture-b", day: "2026-11-30T17:00:00" },
      { id: "fixture-c", day: "2026-11-30T17:00:00.001" },
      { id: "fixture-d", day: "2026-11-07T00:00:00", verified: "2026-11-09T00:00:00" },
      { id: "fixture-e", day: "2026-11-25T03:00:00" },
      { id: "fixture-f", day: "2026-12-02T00:00:00" },
      { id: "fixture-g", day: "2026-11-10T00:00:00" },
    ];
    await tx.user.createMany({ data: users.map(({ id, role, email, day, verified }) => ({
      id, role, email: email ?? `${id}@analytics-fixture.invalid`, username: id,
      displayName: "Tài khoản thử nghiệm", passwordHash: hashPassword(password), createdAt: at(day),
      emailVerifiedAt: verified ? at(verified) : null,
    })) });

    const problem = await tx.problem.create({ data: {
      slug: "analytics-fixture", title: "Bài luyện tổng hợp", statement: "Câu hỏi mẫu.", skillType: "READING",
      difficulty: "B2", questionType: "READING_MCQ", contentStatus: "PUBLISHED",
      questions: { create: [1, 2].map(orderIndex => ({
        type: "READING_MCQ", skillType: "READING", difficulty: "B2", prompt: "Câu hỏi mẫu.",
        answer: { correctOptionId: "A" }, options: [{ id: "A", text: "Một" }, { id: "B", text: "Hai" }],
        contentStatus: "PUBLISHED", orderIndex,
      })) },
    }, include: { questions: { select: { id: true } } } });

    const gym = (id: string, user: string, day: string, answer: Prisma.InputJsonValue, mode: SubmissionMode = "SINGLE_PROBLEM") =>
      tx.submission.upsert({ where: { id }, update: {}, create: {
        id, userId: `fixture-${user}`, problemId: problem.id, mode, status: "WRONG_ANSWER", answers: { version: 1 },
        score: 0, total: 2, createdAt: at(day),
        submissionAnswers: { create: problem.questions.map(question => ({ questionId: question.id, studentAnswer: answer, isCorrect: false })) },
      } });
    await gym("retry-key", "a", "2026-11-30T16:59:59", "B");
    await gym("retry-key", "a", "2026-11-30T16:59:59", "B");
    await gym("same-day", "a", "2026-12-01T09:00:00", "B");
    await gym("different-learner", "b", "2026-11-30T17:00:00", "B", "RANDOM_PRACTICE");
    await gym("history", "d", "2026-11-07T16:59:59", "B");
    await gym("history-return", "d", "2026-12-06T16:00:00", "B");
    await gym("exactly-seven-days", "e", "2026-12-02T03:00:00", "B");
    await gym("today-excluded", "f", "2026-12-07T17:00:00", "B");
    await gym("blank-gym", "f", "2026-12-04T09:00:00", "\u00a0\t\n");
    await gym("retired-mode", "f", "2026-12-05T12:00:00", "B", "MOCK_TEST");
    for (const user of ["admin", "owner", "qa"]) await gym(`excluded-${user}`, user, "2026-12-04T09:00:00", "B");

    const retained = await gym("linked-history", "f", "2026-12-05T12:00:00", "B");
    await tx.assignment.create({ data: { title: "Fixture", createdById: "fixture-admin", submissions: {
      create: { userId: "fixture-f", problemSubmissions: { create: { problemId: problem.id, submissionId: retained.id } } },
    } } });

    await tx.diagnosticAttempt.createMany({ data: [
      { userId: "fixture-a", status: "NEEDS_REVIEW", completedAt: at("2026-12-01T08:00:00"), score: 0, recommendationJson: { hasNonBlankAnswer: true } },
      { userId: "fixture-b", status: "COMPLETED", completedAt: at("2026-12-02T09:00:00"), score: 1 },
      { userId: "fixture-f", status: "COMPLETED", completedAt: at("2026-12-03T09:00:00"), score: 0 },
      { userId: "fixture-f", status: "NEEDS_REVIEW", completedAt: at("2026-12-04T09:00:00"), score: 0, recommendationJson: { hasNonBlankAnswer: false } },
      { userId: "fixture-f", status: "ABANDONED", completedAt: at("2026-12-03T09:00:00"), score: 1 },
    ] });

    const contest = await tx.contest.create({ data: { title: "Đề giả lập", slug: "analytics-contest" } });
    const mock = await tx.contest.create({ data: { title: "Thi thử giả lập", slug: "analytics-mock", timedMockPaper: { create: { paper: {} } } } });
    await tx.contestAttempt.createMany({ data: [
      { contestId: contest.id, userId: "fixture-a", status: "NEEDS_REVIEW", submittedAt: at("2026-12-07T02:00:00"),
        answersJson: { version: 1, problems: [], sectionResults: [{ results: [{}, { studentAnswer: "Synthetic draft." }, { studentAnswer: "B" }] }] } },
      { contestId: contest.id, userId: "fixture-g", status: "LATE", submittedAt: at("2026-11-29T06:00:00"),
        answersJson: { problems: [{ results: [{ studentAnswer: { part: "D", correction: " " } }] }] } },
      { contestId: contest.id, userId: "fixture-f", status: "SUBMITTED", submittedAt: at("2026-12-05T02:00:00"),
        answersJson: { problems: [], sectionResults: [{ results: [{ studentAnswer: "　 \t" }] }] } },
    ] });

    const mockBase = { contestId: mock.id, startedAt: at("2026-12-01T10:00:00"), deadline: at("2026-12-01T13:00:00"), paper: {} };
    await tx.timedMockAttempt.createMany({ data: [
      { ...mockBase, userId: "fixture-c", id: "mock-completed", submittedAt: mockBase.deadline,
        answers: { first: { text: "Synthetic first essay", choice: "" }, second: { text: "Synthetic second essay", choice: "A" } },
        result: { writing: [{ id: "first", criteria: [1, 2, 3] }, { id: "second", criteria: [1, 2, 3] }] } },
      { ...mockBase, userId: "fixture-f", answers: { draft: "B" } },
      { ...mockBase, userId: "fixture-f", submittedAt: mockBase.deadline, answers: { item: "", writing: { text: "\u00a0", choice: "A" } } },
    ] });

    const writing = { promptSlug: "fixture", promptText: "Đề mẫu", essayType: "essay", targetWordCount: "100",
      essayText: "Synthetic essay.", createdAt: at("2026-12-01T09:00:00") };
    await tx.writingSubmission.createMany({ data: [
      { ...writing, userId: "fixture-a", resultJson: { feedback: ["one", "two", "three"] } },
      { ...writing, userId: "fixture-f" },
    ] });
    await tx.diagnosticV2Attempt.create({ data: {
      userId: "fixture-f", skill: "WRITING", status: "PENDING", formVersion: "fixture", form: {}, progress: {},
    } });
    await tx.diagnosticV2Attempt.update({ where: { userId_skill: { userId: "fixture-f", skill: "WRITING" } },
      data: { status: "ESTIMATE", updatedAt: at("2026-12-06T08:00:00") } });
  }, { timeout: 20_000 });
}

if (process.argv.includes("--apply-fixture")) {
  const url = process.env.ANALYTICS_FIXTURE_DATABASE_URL;
  const password = process.env.ANALYTICS_FIXTURE_PASSWORD;
  if (!url || !password || new URL(url).pathname !== "/englishphile_analytics_fixture") {
    throw new Error("Set the isolated fixture database URL and fixture password.");
  }
  const prisma = new PrismaClient({ datasourceUrl: url });
  const previewDate = getAnalyticsPeriod("30").endDate + "T08:00:00";
  insertAnalyticsFixture(prisma, password, process.argv.includes("--current-date") ? d(previewDate) : fixtureAsOf)
    .then(() => console.log("Synthetic analytics fixture created."))
    .catch(() => { console.error("Analytics fixture could not be created."); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
