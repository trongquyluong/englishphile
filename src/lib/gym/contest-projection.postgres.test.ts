import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { contestPracticeSupplement, getContestProjection, getContestPractice, getContestPracticeIndex } from "./contest-projection.server";
import { objectiveProjectionFixture } from "./contest-projection.fixture";
import { gradeContestPractice } from "./contest-practice-grading.server";
import { toLearnerContestPractice } from "./contest-projection";
import { getContestPracticeHistory, saveContestPractice } from "./contest-practice-history.server";
import { getProblemCatalog } from "./catalog.server";
import { catalogSelection } from "./catalog";
import { getMockCardAttempts } from "@/lib/contest-card-attempts";
import { getMockReview, latestMock } from "@/lib/timed-mock/service";

vi.mock("server-only", () => ({}));

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("Contest Gym projection on disposable PostgreSQL", () => {
  it("filters publication and reads/grading from a single paper without creating Problem or Question rows", async () => {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (db.hostname !== "127.0.0.1" || db.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    const slug = `projection-${randomUUID()}`;
    const fixtures: Prisma.ContestCreateInput[] = [
      { status: "ENDED", visibility: "PUBLIC" }, { status: "DRAFT", visibility: "PUBLIC" },
      { status: "ENDED", visibility: "UNLISTED" }, { status: "ENDED", visibility: "PRIVATE" },
      { status: "ENDED", visibility: "PUBLIC" },
    ].map(({ status, visibility }, index) => {
      const fixture = objectiveProjectionFixture(index === 4 ? "THCS" : "THPT", `${slug}-${index}`);
      return {
        slug: fixture.slug, title: `Đề thử nghiệm ${slug} ${index}`, sourceName: fixture.sourceName,
        durationMinutes: 90, contestType: "PAST_EXAM",
        status: status as "ENDED" | "DRAFT", visibility: visibility as "PUBLIC" | "UNLISTED" | "PRIVATE",
        timedMockPaper: { create: { paper: fixture.timedMockPaper!.paper as Prisma.InputJsonValue } },
      };
    });
    const users = [slug + "-learner", slug + "-other"];
    try {
      await prisma.user.createMany({ data: users.map(id => ({ id, email: id + "@example.invalid", displayName: id, passwordHash: "fixture" })) });
      const contests: { id: string; slug: string }[] = [];
      for (const data of fixtures) contests.push(await prisma.contest.create({ data, select: { id: true, slug: true } }));
      const before = [await prisma.problem.count(), await prisma.question.count(), await prisma.timedMockPaper.count()];
      const projection = await getContestProjection();
      const writing = projection.writing.filter(prompt => prompt.slug.startsWith(`contest-writing:${slug}-0:`));
      expect(writing.map(prompt => prompt.slug)).toEqual([
        `contest-writing:${slug}-0:summary`, `contest-writing:${slug}-0:report`,
      ]);
      const index = await getContestPracticeIndex();
      const relevant = index.filter(card => contests.some(contest => contest.id === card.contestId));
      expect(relevant).toHaveLength(12);
      expect(relevant.map(card => card.id)).toEqual(projection.practice
        .filter(entry => contests.some(contest => contest.id === entry.contestId)).map(entry => entry.id));
      expect(new Set(relevant.map(card => card.contestId))).toEqual(new Set([contests[0].id, contests[4].id]));
      const reading = relevant.find(card => card.contestId === contests[0].id && card.bank === "reading")!;
      const entry = (await getContestPractice(reading.id))!;
      const learner = toLearnerContestPractice(entry);
      expect(JSON.stringify(learner)).not.toMatch(new RegExp(slug + "|examOrigin|Kỳ thi thử nghiệm|Sở GD&ĐT"));
      expect(gradeContestPractice(entry, learner.revision, { "q-1": "a", "q-2": "grass" })).toMatchObject({ grade: { score: 5, max: 5 } });
      const token = randomUUID();
      const apply = () => saveContestPractice(users[0], entry, learner.revision, token, { "q-1": "a", "q-2": "grass" });
      expect(await Promise.all([apply(), apply()])).toEqual([expect.objectContaining({ saved: true }), expect.objectContaining({ saved: true })]);
      const own = await getContestPracticeHistory(users[0], entry, token);
      expect(own.attempts).toHaveLength(1);
      expect(own.review?.grade).toMatchObject({ score: 5, max: 5 });
      expect(await getContestPracticeHistory(users[1], entry, token)).toMatchObject({ attempts: [], review: undefined });
      const stored = await prisma.timedMockAttempt.findFirstOrThrow({ where: { userId: users[0] } });
      expect(stored.paper).toEqual({ practiceId: entry.id, revision: learner.revision });
      expect(stored.result).toEqual({ score: 5, max: 5 });
      const cards = await getMockCardAttempts([entry.contestId], users[0], true);
      expect(cards.get(entry.contestId)).toMatchObject({ score: null, submittedId: null });
      expect(await latestMock(contests[0].slug, users[0])).toBeNull();
      expect(await getMockReview(contests[0].slug, stored.id, users[0])).toBeNull();
      const done = await getProblemCatalog(["READING"], false,
        catalogSelection({ level: "THPT", status: "done", q: "réading" }, false, true), users[0], [contestPracticeSupplement(reading)]);
      expect(done.selected?.rows).toEqual([expect.objectContaining({ title: reading.title, score: "5/5", reviewHref: expect.stringContaining(token) })]);
      const newForOther = await getProblemCatalog(["READING"], false,
        catalogSelection({ level: "THPT", status: "new", q: "reading" }, false, true), users[1], [contestPracticeSupplement(reading)], false, true);
      expect(newForOther.selected?.randomHref).toEqual("/gym/practice/contest/" + reading.id);
      expect([await prisma.problem.count(), await prisma.question.count(), await prisma.timedMockPaper.count()]).toEqual(before);
      await prisma.contest.update({ where: { id: entry.contestId }, data: { status: "ARCHIVED" } });
      expect((await getContestPracticeIndex()).some(card => card.id === reading.id)).toBe(false);
      expect(await getContestPractice(reading.id)).toBeUndefined();
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.contest.deleteMany({ where: { slug: { in: fixtures.map(fixture => fixture.slug) } } });
    }
  });
});
