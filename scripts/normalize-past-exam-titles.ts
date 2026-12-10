import { PrismaClient } from "@prisma/client";
import { admissionExams } from "../src/lib/timed-mock/admission-editions";
import { hsgContestTitles } from "../src/lib/timed-mock/contest-titles";
import {
  daNangMockSlug,
  haiPhongMockSlug,
  hanoiMockSlug,
  hsgMockSlug,
  hungYenMockSlug,
} from "../src/lib/timed-mock/feature";

const titles = new Map([
  ...Object.values(admissionExams).map(({ slug, title }) => [slug, title] as const),
  [hsgMockSlug, hsgContestTitles["nghe-an"]],
  [hanoiMockSlug, hsgContestTitles["ha-noi"]],
  [haiPhongMockSlug, hsgContestTitles["hai-phong"]],
  [hungYenMockSlug, hsgContestTitles["hung-yen"]],
  [daNangMockSlug, hsgContestTitles["da-nang"]],
]);

async function main() {
  const args = process.argv.slice(2);
  const plan = args.length === 1 && args[0] === "--plan";
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !plan && !apply) {
    throw new Error("Cách dùng: normalize-past-exam-titles.ts [--plan | --apply]");
  }
  if (plan) {
    console.table([...titles].map(([slug, title]) => ({ slug, title })));
    return;
  }

  const prisma = new PrismaClient();
  try {
    const contests = await prisma.contest.findMany({
      where: { slug: { in: [...titles.keys()] }, contestType: "PAST_EXAM", status: { not: "ARCHIVED" } },
      select: { id: true, slug: true, title: true, updatedAt: true },
      orderBy: { slug: "asc" },
    });
    const changes = contests.flatMap(contest => {
      const title = titles.get(contest.slug);
      return title && title !== contest.title ? [{ contest, title }] : [];
    });
    console.table(changes.map(({ contest, title }) => ({ slug: contest.slug, before: contest.title, after: title })));
    if (!apply) {
      console.log(`Dry run: ${changes.length} đề sẽ đổi tên.`);
      return;
    }
    await prisma.$transaction(async tx => {
      for (const { contest, title } of changes) {
        const { count } = await tx.contest.updateMany({
          where: { ...contest, contestType: "PAST_EXAM", status: { not: "ARCHIVED" } },
          // Prevent Prisma's @updatedAt from changing metadata during the title-only update.
          data: { title, updatedAt: contest.updatedAt },
        });
        if (count !== 1) throw new Error(`Đề ${contest.slug} đã thay đổi. Hãy chạy lại dry run.`);
      }
    }, { timeout: 15_000 });
    console.log(`Đã đổi tên ${changes.length} đề.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  if (error instanceof Error && (error.message.startsWith("Cách dùng") || error.message.startsWith("Đề "))) {
    console.error(error.message);
  } else {
    console.error("Không thể cập nhật tên đề. Kiểm tra cấu hình cơ sở dữ liệu và quyền kết nối.");
  }
  process.exitCode = 1;
});
