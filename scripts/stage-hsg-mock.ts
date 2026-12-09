import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { PrismaClient, type Prisma } from "@prisma/client";
import { mockPaperSchema, mockPaperSettings, mockPracticeCoverage } from "../src/lib/timed-mock/paper";
import { daNangMockSlug, haiPhongMockSlug, hsgMockSlug, hungYenMockSlug } from "../src/lib/timed-mock/feature";
import { scoreMock } from "../src/lib/timed-mock/scoring";

const contests = {
  "nghe-an": {
    slug: hsgMockSlug, level: "THCS",
    title: "Thi thử HSG Tiếng Anh 9 Nghệ An 2026–2027, Bảng A",
    sourceName: "Sở Giáo dục và Đào tạo Nghệ An",
  },
  "hai-phong": {
    slug: haiPhongMockSlug, level: "THPT",
    title: "Thi thử HSG Tiếng Anh THPT Hải Phòng 2026–2027, Bảng B",
    sourceName: "Sở Giáo dục và Đào tạo Hải Phòng",
  },
  "hung-yen": {
    slug: hungYenMockSlug, level: "THCS",
    title: "Thi thử HSG Tiếng Anh THCS Hưng Yên 2026–2027",
    sourceName: "Sở Giáo dục và Đào tạo Hưng Yên",
  },
  "da-nang": {
    slug: daNangMockSlug, level: "THCS",
    title: "Thi thử HSG Tiếng Anh 9 Đà Nẵng 2025–2026",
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
  const edition = paper.edition ?? "nghe-an";
  if (edition === "ha-noi") throw new StageError("Dùng release-hanoi-mock.ts để nạp phiên bản Hà Nội.");
  const { slug, title, sourceName, level } = contests[edition];
  const { durationMinutes, scoreScale } = mockPaperSettings(paper);
  const result = scoreMock(paper, {});
  const practice = mockPracticeCoverage(paper, true);
  console.log(JSON.stringify({
    slug, edition, level, version: paper.version, durationMinutes, max: result.max / scoreScale, practice,
    sections: paper.sections.map(section => ({
      id: section.id, category: section.category, count: section.questions.length, audio: Boolean(section.audio),
      firstNumber: section.questions[0].originalNumber, lastNumber: section.questions.at(-1)?.originalNumber,
    })),
    unscored: paper.sections.flatMap(section => section.questions
      .filter(question => question.type === "choice" && question.unscored).map(question => question.id)),
    mode: argument ?? "dry-run",
  }, null, 2));
  if (!argument) return;

  const omitted = paper.omittedListeningParts ?? [];
  const description = edition === "hung-yen"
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
            slug, title, description, sourceName, durationMinutes, contestType: "PAST_EXAM",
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
