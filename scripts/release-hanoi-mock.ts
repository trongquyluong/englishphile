import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Prisma, PrismaClient } from "@prisma/client";
import { hanoiMockSlug, hsgMockSlug, mockEditions, openingContestSlug } from "../src/lib/timed-mock/feature";
import { mockPaperSchema, type MockAnswers, type MockPaper } from "../src/lib/timed-mock/paper";
import { scoreMock, writingTasks } from "../src/lib/timed-mock/scoring";
import { hsgContestTitles } from "../src/lib/timed-mock/contest-titles";
import { convertHanoiPaper, hanoiDescription, hanoiSourceName } from "./hanoi-mock-source";

function stats(paper: MockPaper) {
  const { max, sections } = scoreMock(paper, {});
  const questions = paper.sections.flatMap(section => section.questions);
  return {
    version: paper.version, max, sections: sections.map(({ category, max }) => ({ category, max })),
    parts: paper.sections.length, responses: questions.length, audio: paper.sections.filter(section => section.audio).length,
  };
}

function verifyKeys(paper: MockPaper) {
  const answers: MockAnswers = {};
  for (const question of paper.sections.flatMap(section => section.questions)) {
    if (question.type === "choice" && question.key) answers[question.id] = question.key;
    if (question.type === "text") answers[question.id] = question.variants[0];
    if (question.type === "writing") answers[question.id] = { choice: "", text: question.modelAnswer ?? "" };
  }
  const pending = scoreMock(paper, answers);
  const auto = pending.sections.reduce((sum, section) => sum + section.points, 0);
  const grades = writingTasks(paper, answers).tasks.map(({ id, rubric }) => ({
    id, criteria: rubric.map(({ id, label, max }) => ({ id, label, max, score: max })),
  }));
  const full = scoreMock(paper, answers, grades);
  if (auto !== 140 || pending.total !== null || full.total !== 170 || grades.length !== 1) {
    throw new Error("Điểm đối chiếu của đáp án hoặc rubric không khớp.");
  }
  return { auto, full: full.total };
}

function stableHash(value: unknown) {
  const json = JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
  return createHash("sha256").update(json).digest("hex");
}

async function inspect(db: Prisma.TransactionClient) {
  const rows = await db.contest.findMany({
    where: { slug: { in: [hanoiMockSlug, hsgMockSlug, openingContestSlug] } },
    select: {
      id: true, slug: true, status: true, visibility: true, startsAt: true, endsAt: true, durationMinutes: true,
      timedMockPaper: { select: { paper: true, _count: { select: { attempts: true } } } },
      _count: { select: { attempts: true } },
      problems: { select: { problem: { select: { slug: true } } } },
    },
  });
  return Promise.all(rows.map(async ({ timedMockPaper, problems, ...row }) => {
    const active = await db.contestAttempt.count({ where: { contestId: row.id, status: "IN_PROGRESS" } });
    const parsed = mockPaperSchema.safeParse(timedMockPaper?.paper);
    return {
      ...row, linkedProblems: problems.map(item => item.problem.slug),
      attemptCount: row._count.attempts, active, timedAttempts: timedMockPaper?._count.attempts,
      paperHash: timedMockPaper ? stableHash(timedMockPaper.paper) : undefined,
      paper: parsed.success ? stats(parsed.data) : undefined,
    };
  }));
}

async function main() {
  const [mode, file, expectedTarget, openingId, openingStatus] = process.argv.slice(2);
  if (!["--dry-run", "--inspect", "--stage", "--publish"].includes(mode) ||
      (mode !== "--inspect" && !file) ||
      (mode === "--publish" && (!openingId || !openingStatus))) {
    throw new Error("Cách dùng: release-hanoi-mock.ts --dry-run <tệp> | --inspect | --stage <tệp> <đích> | --publish <tệp> <đích> <ID Contest Chuyên> <trạng thái trước đổi>");
  }
  const paper = mode === "--inspect" ? null : convertHanoiPaper(JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")));
  if (paper) console.log(JSON.stringify({ ...stats(paper), scoring: verifyKeys(paper) }));
  if (mode === "--dry-run") return;
  const url = new URL(process.env.DIRECT_URL ?? "");
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Cần DIRECT_URL PostgreSQL.");
  const target = stableHash([url.hostname.replace(/-pooler\./, "."), url.port || "5432", url.pathname]);
  console.log(JSON.stringify({ target }));
  if ((mode === "--stage" || mode === "--publish") && target !== expectedTarget) throw new Error("Đích PostgreSQL không khớp.");

  const prisma = new PrismaClient({ datasourceUrl: url.href });
  try {
    if (mode === "--inspect") {
      console.log(JSON.stringify(await inspect(prisma)));
      return;
    }
    if (!paper) throw new Error("Thiếu đề Hà Nội.");
    await prisma.$transaction(async db => {
      const rows = await inspect(db);
      const ngheAn = rows.find(row => row.slug === hsgMockSlug);
      const opening = rows.find(row => row.slug === openingContestSlug);
      const hanoi = rows.find(row => row.slug === hanoiMockSlug);
      if (ngheAn?.paper?.max !== 200 || ngheAn.paper.parts !== 13 || ngheAn.paper.responses !== 107 ||
          ngheAn.durationMinutes !== 150 || ngheAn.paper.audio !== 3 ||
          !opening?.linkedProblems.some(slug => slug.startsWith("xl001-"))) throw new Error("Dữ liệu đối chiếu của Nghệ An hoặc Contest Chuyên không khớp.");
      const identical = hanoi?.paperHash === stableHash(paper);
      if (hanoi && !identical) throw new Error("Đã có đề cùng slug với nội dung khác.");
      if (mode === "--stage") {
        if (hanoi) return;
        await db.contest.create({
          data: {
            slug: hanoiMockSlug, title: hsgContestTitles["ha-noi"], sourceName: hanoiSourceName, description: hanoiDescription,
            provinceCode: "ha-noi", contestType: "PAST_EXAM", status: "DRAFT", visibility: "UNLISTED",
            durationMinutes: mockEditions["ha-noi"].durationMinutes,
            timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
          },
          select: { id: true },
        });
        return;
      }
      if (!hanoi || hanoi.startsAt || hanoi.endsAt || hanoi.durationMinutes !== mockEditions["ha-noi"].durationMinutes ||
          opening.id !== openingId) throw new Error("Bản nháp hoặc ID Contest Chuyên không khớp.");
      const alreadyPublished = hanoi.status === "ENDED" && hanoi.visibility === "PUBLIC" && opening.status === "ARCHIVED";
      if (alreadyPublished) return;
      if (hanoi.status !== "DRAFT" || hanoi.visibility !== "UNLISTED" || opening.status !== openingStatus ||
          opening.status === "DRAFT" || opening.status === "ARCHIVED") throw new Error("Trạng thái xuất bản đã thay đổi.");
      const published = await db.contest.updateMany({
        where: { id: hanoi.id, status: "DRAFT", visibility: "UNLISTED" },
        data: { status: "ENDED", visibility: "PUBLIC" },
      });
      const archived = await db.contest.updateMany({
        where: { id: opening.id, status: opening.status }, data: { status: "ARCHIVED" },
      });
      if (published.count !== 1 || archived.count !== 1) throw new Error("Có thay đổi đồng thời. Hãy kiểm tra lại trạng thái.");
    }, { isolationLevel: "Serializable" });
    console.log(JSON.stringify(await inspect(prisma)));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  if (error instanceof Error && error.name.startsWith("PrismaClient")) {
    const code = "code" in error ? error.code : "errorCode" in error ? error.errorCode : null;
    console.error("Không thể xử lý giao dịch PostgreSQL.", typeof code === "string" && /^P\d{4}$/.test(code) ? code : error.name);
  } else if (error instanceof Error && "issues" in error && Array.isArray(error.issues)) {
    for (const issue of error.issues) console.error(issue.path.join("."), issue.code, issue.code === "custom" ? issue.message : "");
  } else if (error instanceof Error && /^(Cách|Thứ tự|Thiếu|Số dòng|Điểm|Cần|Đích|Dữ liệu|Đã có|Bản nháp|Trạng thái|Có thay đổi)/.test(error.message)) {
    console.error(error.message);
  } else {
    console.error("Không thể đọc dữ liệu hoặc cấu hình phát hành.");
  }
  process.exitCode = 1;
});
