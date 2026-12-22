import { PrismaClient } from "@prisma/client";
import { diagnosticV2Enabled } from "../src/lib/diagnostic-v2/feature";

async function main() {
  if (!diagnosticV2Enabled() || !process.env.DATABASE_URL) {
    throw new Error("Chỉ chạy dọn bản ghi với cấu hình pilot và cơ sở dữ liệu cô lập.");
  }
  const apply = process.argv.includes("--apply");
  const prisma = new PrismaClient();
  const where = { expiresAt: { lte: new Date() } };
  try {
    const count = apply ? (await prisma.diagnosticV2Recording.deleteMany({ where })).count
      : await prisma.diagnosticV2Recording.count({ where });
    console.log(JSON.stringify({ apply, expired: count }));
  } finally {
    await prisma.$disconnect();
  }
}
main().catch(() => { console.error("Chưa thể xử lý bản ghi quá hạn. Kiểm tra cấu hình pilot."); process.exitCode = 1; });
