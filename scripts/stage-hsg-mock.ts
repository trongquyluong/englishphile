import { readFile } from "node:fs/promises";
import { PrismaClient, type Prisma } from "@prisma/client";
import { mockPaperSchema } from "../src/lib/timed-mock/paper";
import { hsgMockSlug } from "../src/lib/timed-mock/feature";
import { scoreMock } from "../src/lib/timed-mock/scoring";

async function main() {
  const [file, argument] = process.argv.slice(2);
  if (!file || (argument && argument !== "--apply-draft")) {
    throw new Error("Cách dùng: npx tsx scripts/stage-hsg-mock.ts <tệp JSON> [--apply-draft]");
  }
  const parsed = mockPaperSchema.safeParse(JSON.parse(await readFile(file, "utf-8")));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) console.error(issue.path.join("."), issue.code);
    throw new Error("Đề chưa đủ dữ liệu để tạo bản nháp.");
  }
  const paper = parsed.data;
  const result = scoreMock(paper, {});
  console.log(JSON.stringify({ version: paper.version, max: result.max, parts: paper.sections.length,
    sections: result.sections.map(({ category, max }) => ({ category, max })), audio: paper.sections.filter(section => section.audio).length,
    applyDraft: argument === "--apply-draft" }));
  if (argument !== "--apply-draft") return;

  const prisma = new PrismaClient();
  try {
    await prisma.contest.create({
      data: {
        slug: hsgMockSlug,
        title: "Thi thử HSG Tiếng Anh 9 Nghệ An 2026–2027, Bảng A",
        description: paper.excludedListening ? "Lược phần Nghe. Tổng điểm thực 150." : "Thi thử tự do. Tổng điểm 200.",
        contestType: "PAST_EXAM", status: "DRAFT", visibility: "UNLISTED", durationMinutes: 150,
        sourceName: "Sở Giáo dục và Đào tạo Nghệ An",
        timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
      },
      select: { id: true },
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  if (error instanceof Error && (error.message.startsWith("Cách dùng") || error.message === "Đề chưa đủ dữ liệu để tạo bản nháp.")) {
    console.error(error.message);
  } else {
    console.error("Không thể tạo bản nháp. Kiểm tra tệp, cơ sở dữ liệu và slug hiện có.");
  }
  process.exitCode = 1;
});
