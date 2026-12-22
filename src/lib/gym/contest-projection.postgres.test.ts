import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { getContestProjection, getContestPractice } from "./contest-projection.server";
import { projectionFixture } from "./contest-projection.fixture";
import { gradeContestPractice } from "./contest-practice-grading.server";
import { toLearnerContestPractice } from "./contest-projection";

vi.mock("server-only", () => ({}));

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("Contest Gym projection on disposable PostgreSQL", () => {
  it("filters publication and reads/grading from a single paper without creating Problem or Question rows", async () => {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (db.hostname !== "127.0.0.1" || db.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    const slug = `projection-${randomUUID()}`;
    const fixtures: Prisma.ContestCreateInput[] = [
      { status: "ENDED", visibility: "PUBLIC" }, { status: "DRAFT", visibility: "PUBLIC" },
      { status: "ENDED", visibility: "UNLISTED" }, { status: "ENDED", visibility: "PRIVATE" },
    ].map(({ status, visibility }, index) => {
      const fixture = projectionFixture("THPT", `${slug}-${index}`);
      return {
        slug: fixture.slug, title: `Đề thử nghiệm ${slug} ${index}`, sourceName: fixture.sourceName,
        durationMinutes: 90, contestType: "PAST_EXAM",
        status: status as "ENDED" | "DRAFT", visibility: visibility as "PUBLIC" | "UNLISTED" | "PRIVATE",
        timedMockPaper: { create: { paper: fixture.timedMockPaper!.paper as Prisma.InputJsonValue } },
      };
    });
    try {
      for (const data of fixtures) await prisma.contest.create({ data, select: { id: true } });
      const before = [await prisma.problem.count(), await prisma.question.count(), await prisma.timedMockPaper.count()];
      const projection = await getContestProjection();
      const writing = projection.writing.filter(prompt => prompt.slug.startsWith("contest-writing:" + slug));
      expect(writing.map(prompt => prompt.slug)).toEqual([
        `contest-writing:${slug}-0:summary`, `contest-writing:${slug}-0:report`,
      ]);
      const [ownPractice] = projection.practice.filter(entry => entry.paper.registration?.slug === `${slug}-0`);
      expect(projection.practice.filter(entry => entry.paper.registration?.slug.startsWith(slug))).toHaveLength(3);
      const entry = (await getContestPractice(ownPractice.id))!;
      const learner = toLearnerContestPractice(entry);
      expect(JSON.stringify(learner)).not.toContain(slug);
      expect(gradeContestPractice(entry, learner.revision, { mcq: "a" })).toMatchObject({ grade: { score: 1, max: 1 } });
      expect([await prisma.problem.count(), await prisma.question.count(), await prisma.timedMockPaper.count()]).toEqual(before);
    } finally {
      await prisma.contest.deleteMany({ where: { slug: { in: fixtures.map(fixture => fixture.slug) } } });
    }
  });
});
