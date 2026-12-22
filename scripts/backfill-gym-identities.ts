import { readFile, writeFile } from "node:fs/promises";
import { Prisma, PrismaClient } from "@prisma/client";
import { classifyProblem, type SchoolLevel } from "@/lib/gym/catalog";

type ReviewedLevel = { slug: string; level: SchoolLevel; rationale: string };

async function reviewFile(file?: string): Promise<Map<string, ReviewedLevel>> {
  if (!file) return new Map();
  const entries: unknown = JSON.parse(await readFile(file, "utf8"));
  if (!Array.isArray(entries)) throw new Error("Tệp phân loại cần chứa danh sách theo slug.");
  const records = new Map<string, ReviewedLevel>();
  for (const entry of entries) {
    if (!entry || typeof entry.slug !== "string" || !entry.slug || records.has(entry.slug)
      || (entry.level !== "THCS" && entry.level !== "THPT")
      || typeof entry.rationale !== "string" || !entry.rationale.trim()) {
      throw new Error("Tệp phân loại có slug trùng, cấp học sai hoặc thiếu căn cứ.");
    }
    records.set(entry.slug, entry as ReviewedLevel);
  }
  return records;
}

async function buildPlan(db: Prisma.TransactionClient, decisions: Map<string, ReviewedLevel>) {
  const problems = await db.problem.findMany({
    orderBy: [{ orderIndex: "asc" }, { title: "asc" }, { id: "asc" }],
    select: {
      id: true, slug: true, title: true, sourceTitle: true, skillType: true, difficulty: true,
      contentStatus: true, gymLevel: true, gymNumber: true, gymBank: true,
      problemTopics: { select: { topic: { select: { name: true } } } },
      sourceCollection: { select: { name: true } },
      questions: { select: { type: true, metadata: true } },
    },
  });
  const known = new Set(problems.map(problem => problem.slug));
  if ([...decisions.keys()].some(slug => !known.has(slug))) throw new Error("Tệp phân loại chứa slug ngoài danh mục.");

  return problems.map(problem => {
    const topics = problem.problemTopics.map(row => row.topic.name);
    const { level: catalogLevel } = classifyProblem(problem.skillType, problem.questions, topics, problem.slug);
    const decision = decisions.get(problem.slug);
    const classifiedLevel = problem.gymLevel ?? catalogLevel ?? decision?.level;
    if (decision && classifiedLevel !== decision.level) throw new Error("Phân loại thủ công xung đột với cấp học đã xác nhận.");
    return {
      id: problem.id, slug: problem.slug, title: problem.sourceTitle ?? problem.title, skill: problem.skillType,
      difficulty: problem.difficulty, contentStatus: problem.contentStatus, source: problem.sourceCollection?.name,
      topics, level: classifiedLevel, bank: problem.gymBank, number: problem.gymNumber,
      rationale: decision?.rationale ?? (problem.gymLevel ? "Danh tính Gym đã cấp." : catalogLevel ? "Cấp học trong nhãn hoặc hồ sơ Nghe." : ""),
    };
  });
}

async function main() {
  const [mode, output, decisionsFile, ...rest] = process.argv.slice(2);
  if ((mode !== "--dry-run" && mode !== "--apply") || !output || rest.length) {
    throw new Error("Cách dùng: scripts/backfill-gym-identities.ts --dry-run|--apply <báo cáo.json> [phân-loại.json]");
  }
  if (!process.env.DIRECT_URL) throw new Error("Cần DIRECT_URL của cơ sở dữ liệu đã chọn.");
  const decisions = await reviewFile(decisionsFile);
  const prisma = new PrismaClient({ datasources: { db: { url: process.env.DIRECT_URL } } });
  try {
    const apply = mode === "--apply";
    const result = await prisma.$transaction(async tx => {
      if (apply) await tx.$executeRaw(Prisma.sql`LOCK TABLE "Problem" IN SHARE ROW EXCLUSIVE MODE`);
      const plan = await buildPlan(tx, decisions);
      const unresolved = plan.filter(problem => !problem.level).length;
      if (!apply || unresolved) return { applied: 0, unresolved, plan };
      let applied = 0;
      for (const row of plan) {
        if (row.number !== null || !row.level) continue;
        const identity = await tx.problem.update({
          where: { id: row.id },
          data: { gymLevel: row.level },
          select: { gymBank: true, gymNumber: true },
        });
        row.bank = identity.gymBank;
        row.number = identity.gymNumber;
        applied += 1;
      }
      return { applied, unresolved, plan };
    }, { timeout: 120_000 });
    await writeFile(output, JSON.stringify(result, null, 2) + "\n", "utf8");
    console.log(`Tổng: ${result.plan.length}. Đã cấp số: ${result.applied}. Thiếu cấp học: ${result.unresolved}.`);
    if (apply && result.unresolved) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Prisma.PrismaClientKnownRequestError ? error.code
    : error instanceof Prisma.PrismaClientInitializationError ? "Không thể kết nối đến dữ liệu đã cấu hình."
      : error instanceof Error ? error.message : "Không thể hoàn tất tác vụ.";
  console.error(message);
  process.exitCode = 1;
});
