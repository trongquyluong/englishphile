import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { PrismaClient, type Prisma } from "@prisma/client";
import { mockPaperSchema, mockPaperSettings, mockPracticeCoverage, mockScoredPoints } from "../src/lib/timed-mock/paper";
import { daNangMockSlug, haiPhongMockSlug, hsgMockSlug, hungYenMockSlug } from "../src/lib/timed-mock/feature";
import { scoreMock } from "../src/lib/timed-mock/scoring";
import { admissionExam } from "../src/lib/timed-mock/admission-editions";
import { hsgContestTitles } from "../src/lib/timed-mock/contest-titles";
import type { MockAnswers } from "../src/lib/timed-mock/paper";

const contests = {
  "nghe-an": {
    slug: hsgMockSlug, provinceCode: "nghe-an", level: "THCS",
    title: hsgContestTitles["nghe-an"],
    sourceName: "Sở Giáo dục và Đào tạo Nghệ An",
  },
  "hai-phong": {
    slug: haiPhongMockSlug, provinceCode: "hai-phong", level: "THPT",
    title: hsgContestTitles["hai-phong"],
    sourceName: "Sở Giáo dục và Đào tạo Hải Phòng",
  },
  "hung-yen": {
    slug: hungYenMockSlug, provinceCode: "hung-yen", level: "THCS",
    title: hsgContestTitles["hung-yen"],
    sourceName: "Sở Giáo dục và Đào tạo Hưng Yên",
  },
  "da-nang": {
    slug: daNangMockSlug, provinceCode: "da-nang", level: "THCS",
    title: hsgContestTitles["da-nang"],
    sourceName: "Sở Giáo dục và Đào tạo thành phố Đà Nẵng",
  },
};

class StageError extends Error {}

async function main() {
  const [file, argument, expectedVersion, ...extra] = process.argv.slice(2);
  const publish = argument === "--publish-draft";
  const replace = argument === "--replace-version";
  if (!file || (argument && !["--apply-draft", "--publish-draft", "--replace-version"].includes(argument)) ||
      replace !== Boolean(expectedVersion) || extra.length) {
    throw new StageError("Cách dùng: npx tsx scripts/stage-hsg-mock.ts <tệp JSON> [--apply-draft | --publish-draft | --replace-version <phiên bản hiện tại>]");
  }

  const parsed = mockPaperSchema.safeParse(JSON.parse(await readFile(file, "utf-8")));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) console.error(issue.path.join("."), issue.message);
    throw new StageError("Đề chưa đủ dữ liệu để tạo bản nháp.");
  }
  const paper = parsed.data;
  if (paper.registration) throw new StageError("Dùng stage-mock-batch.ts để nạp đề theo manifest.");
  const edition = paper.edition ?? "nghe-an";
  if (edition === "ha-noi") throw new StageError("Dùng release-hanoi-mock.ts để nạp phiên bản Hà Nội.");
  const admission = admissionExam(edition);
  const contest = admission ? { ...admission, level: "THCS" } : contests[edition as keyof typeof contests];
  if (!contest) throw new StageError("Chưa đăng ký đề thi này.");
  const { slug, title, sourceName, provinceCode, level } = contest;
  const { durationMinutes, scoreScale } = mockPaperSettings(paper);
  const result = scoreMock(paper, {});
  const practice = mockPracticeCoverage(paper, true);
  const unscored = paper.sections.flatMap(section => section.questions
    .filter(question => mockScoredPoints(question) === 0).map(question => question.id));
  if (publish && admission?.excludedQuestions?.some(id => !unscored.includes(id))) {
    throw new StageError("Đề chưa loại hết các câu đã được duyệt bỏ điểm.");
  }
  if (admission) {
    const answers: MockAnswers = {};
    for (const { questions } of paper.sections) {
      for (const question of questions) {
        if (question.type === "choice" && question.key) answers[question.id] = question.key;
        if (question.type === "text" && question.variants?.length) answers[question.id] = question.variants[0];
        if (question.type === "correction" && !question.unscored) {
          const { line, mistake, correction } = question.pairs[0];
          answers[question.id] = { line: line ? String(line) : "", mistake, correction };
        }
      }
    }
    if (scoreMock(paper, answers).total !== result.max) throw new StageError("Bộ đáp án chuẩn không đạt điểm tối đa.");
    for (const { questions } of paper.sections) {
      for (const question of questions) {
        if (question.type === "text" && question.variants?.some(variant =>
          scoreMock(paper, { ...answers, [question.id]: variant }).total !== result.max)) {
          throw new StageError("Biến thể chưa chấm được đủ điểm ở câu " + question.id + ".");
        }
      }
    }
  }
  console.log(JSON.stringify({
    slug, edition, level, version: paper.version, durationMinutes, max: result.max / scoreScale, practice,
    sections: paper.sections.map(section => ({
      id: section.id, category: section.category, count: section.questions.length, audio: Boolean(section.audio),
      firstNumber: section.questions[0].originalNumber, lastNumber: section.questions.at(-1)?.originalNumber,
    })),
    unscored,
    mode: argument ?? "dry-run",
  }, null, 2));
  if (!argument) return;

  const omitted = paper.omittedListeningParts ?? [];
  const description = admission
    ? "Luyện đề tuyển sinh vào lớp 10 chuyên Anh. Đề gốc /" + admission.originalMax +
      ", bản luyện tối đa " + (result.max / scoreScale).toLocaleString("vi-VN") + " điểm."
    : edition === "hung-yen"
    ? [
        "Đề gốc /20. Bản luyện tối đa " + (result.max / scoreScale).toLocaleString("vi-VN") + " điểm.",
        omitted.length ? "Lược phần Nghe " + omitted.join(", ") + " vì bản ghi đang chờ xác minh." : "",
        "Câu D.I.2 không tính điểm." + (omitted.includes(2) ? "" : " Câu A.II.2 không tính điểm."),
      ].filter(Boolean).join(" ")
    : edition === "da-nang"
    ? "Đề chính thức ngày 24/03/2026, thang điểm 100. Bản ghi gốc dùng chung cho ba phần Nghe."
    : edition === "hai-phong"
    ? "Đề thi ngày 30/10/2026, mã 906. Điểm luyện tính theo số câu đúng trên số câu được chấm."
    : paper.excludedListening ? "Lược phần Nghe. Tổng điểm thực 150." : "Thi thử tự do. Tổng điểm 200.";
  const storedPaper = paper as Prisma.InputJsonValue;
  const prisma = new PrismaClient();
  try {
    const status = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${slug}, 0))::text`;
      const row = await tx.contest.findUnique({
        where: { slug },
        include: { timedMockPaper: true, _count: { select: { problems: true, sections: true } } },
      });
      if (!row) {
        if (publish || replace) throw new StageError("Cần nạp và kiểm tra bản nháp trước.");
        await tx.contest.create({
          data: {
            slug, title, description, sourceName, provinceCode, durationMinutes, contestType: "PAST_EXAM",
            status: "DRAFT", visibility: "UNLISTED", timedMockPaper: { create: { paper: storedPaper } },
          },
          select: { id: true },
        });
        return "Đã tạo bản nháp.";
      }

      const existing = mockPaperSchema.safeParse(row.timedMockPaper?.paper);
      const draft = row.status === "DRAFT" && row.visibility === "UNLISTED";
      const published = row.status === "ENDED" && row.visibility === "PUBLIC";
      if (!existing.success || (existing.data.edition ?? "nghe-an") !== edition ||
          row.contestType !== "PAST_EXAM" || row.durationMinutes !== durationMinutes ||
          row.startsAt || row.endsAt || row._count.problems || row._count.sections || (!draft && !published)) {
        throw new StageError("Slug hiện có không khớp với phòng thi dự kiến.");
      }

      if (existing.data.version === paper.version) {
        if (!isDeepStrictEqual(existing.data, paper)) throw new StageError("Nội dung đã đổi. Hãy dùng mã phiên bản mới.");
        if (!publish || published) return "Phiên bản đã tồn tại.";
        await tx.contest.update({ where: { id: row.id }, data: { status: "ENDED", visibility: "PUBLIC" } });
        return "Đã mở đề thi thử.";
      }
      if (!replace || existing.data.version !== expectedVersion) {
        throw new StageError("Phiên bản hiện có khác tệp. Dùng --replace-version với mã phiên bản hiện tại.");
      }
      await tx.contest.update({
        where: { id: row.id },
        data: { description, timedMockPaper: { update: { paper: storedPaper } } },
      });
      return "Đã cập nhật đề cho lượt mới.";
    });
    console.log(status);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error(error instanceof StageError ? error.message : "Không thể nạp đề. Kiểm tra tệp và kết nối cơ sở dữ liệu.");
  process.exitCode = 1;
});
