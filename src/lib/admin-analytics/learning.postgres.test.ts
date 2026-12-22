import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fixtureAsOf, fixtureOwnerEmail, fixtureQaIds, insertAnalyticsFixture } from "../../../scripts/admin-analytics-fixture";
import { learningQuery, pilotQuery, type LearningReport } from "./learning-query";
import { getAnalyticsPeriod } from "./period";

const db = process.env.ANALYTICS_FIXTURE_DATABASE_URL;
describe.skipIf(!db)("admin learning statistics on isolated PostgreSQL", () => {
  const prisma = new PrismaClient({ datasourceUrl: db });
  beforeAll(async () => {
    await insertAnalyticsFixture(prisma, "local-only-synthetic-fixture");
    await prisma.user.update({ where: { id: "fixture-owner" }, data: { email: fixtureOwnerEmail.toUpperCase() } });
  }, 30_000);
  afterAll(() => prisma.$disconnect());

  async function report(days: string, at = fixtureAsOf) {
    return prisma.$transaction(async tx => {
      // Deliberately use a non-UTC, non-Vietnam DB session timezone.
      await tx.$executeRaw`SET LOCAL TIME ZONE 'America/Los_Angeles'`;
      const [row] = await tx.$queryRaw<{ report: LearningReport }[]>(learningQuery(getAnalyticsPeriod(days, at), fixtureOwnerEmail, fixtureQaIds));
      return row.report;
    });
  }

  it("reconciles the current account breakdown, cohorts, distinct learners and each source", async () => {
    const result = await report("30");
    expect(result.accounts).toEqual({ total: 10, admins: 2, qa: 1, learners: 7, verified: 2, newLearners: 6, newVerified: 1 });
    expect(result.learning).toEqual({ learners: 6, submissions: 11, yesterday: 1, last7: 5, last30: 6 });
    expect(result.features).toEqual(expect.arrayContaining([
      { feature: "gym", learners: 4, submissions: 5 }, { feature: "contest", learners: 2, submissions: 2 },
      { feature: "mock", learners: 1, submissions: 1 }, { feature: "diagnostic", learners: 2, submissions: 2 },
      { feature: "writing", learners: 1, submissions: 1 },
    ]));
    expect(result.activation).toEqual({ eligible: 4, activated: 2, waiting: 2 });
    expect(result.retention).toEqual({ eligible: 2, returned: 1, waiting: 3 });
    expect(result.diagnosticUncertain).toBe(1);
    expect(result.daily.reduce((sum, day) => sum + day.learners, 0)).toBeGreaterThan(result.learning.learners);
    expect(result.daily.reduce((sum, day) => sum + day.submissions, 0)).toBe(result.learning.submissions);
    expect(result.daily.find(day => day.date === "2026-11-30")).toMatchObject({ learners: 1, submissions: 1 });
    expect(result.daily.find(day => day.date === "2026-12-01")).toMatchObject({ learners: 3, submissions: 5, signups: 2 });
    expect(result.daily.at(-1)).toMatchObject({ date: "2026-12-07", learners: 1 });
  });

  it("keeps yesterday, 7/30-day learner counts independent of the filter and excludes V2 review from learning", async () => {
    const [short, long, pilot] = await Promise.all([
      report("7"), report("90"), prisma.$queryRaw(pilotQuery(fixtureOwnerEmail, fixtureQaIds)),
    ]);
    expect(short.learning).toEqual({ learners: 5, submissions: 9, yesterday: 1, last7: 5, last30: 6 });
    expect(long.learning).toMatchObject({ learners: 6, submissions: 12, last30: 6 });
    expect(short.activation).toEqual({ eligible: 1, activated: 1, waiting: 2 });
    expect(short.retention).toEqual({ eligible: 0, returned: 0, waiting: 3 });
    expect(pilot).toEqual([{ status: "ESTIMATE", attempts: 1 }]);
  });

  it("returns an exact zero and complete stable day series when no activity was recorded", async () => {
    const result = await report("7", new Date("2026-08-01T08:00:00Z"));
    expect(result.learning).toEqual({ learners: 0, submissions: 0, yesterday: 0, last7: 0, last30: 0 });
    expect(result.daily).toHaveLength(7);
    expect(result.daily.every(day => day.learners === 0 && day.submissions === 0)).toBe(true);
    expect(result.features).toEqual([]);
  });
});
