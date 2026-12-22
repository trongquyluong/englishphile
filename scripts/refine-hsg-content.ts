import "dotenv/config";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import { bulkUpdateProblemStatus } from "@/lib/admin/problems";
import { importContentPackFiles, validateContentPackFiles } from "@/lib/content-packs/importer";
import { getContentQaReport } from "@/lib/content-packs/qa";
import { editorialWritingRetirements, practiceRetirementKind } from "@/lib/problems/practice-retirement";
import { prisma } from "@/lib/prisma";

const directory = "content-packs/hsg-reading-001";
const manifestName = "manifest.json";
type Manifest = {
  packName: string;
  version: string;
  totalQuestions: number;
  files: { file: string; sha256: string }[];
};
type Item = { slug: string; questions: unknown[] };

function fail(message: string): never {
  throw new Error(message);
}

async function main() {
  const command = process.argv[2] ?? "--dry-run";
  if (!["--dry-run", "--import", "--preview-publish", "--publish-safe", "--archive"].includes(command)) {
    fail("Chọn --dry-run, --import, --preview-publish, --publish-safe hoặc --archive.");
  }
  const write = command !== "--dry-run";
  const database = new URL(process.env.DIRECT_URL ?? "");
  const runtimeDatabase = new URL(process.env.DATABASE_URL ?? "");
  if (write && (!process.env.HSG_CONTENT_EXPECTED_HOST || database.hostname !== process.env.HSG_CONTENT_EXPECTED_HOST ||
      runtimeDatabase.hostname.replace("-pooler.", ".") !== database.hostname || runtimeDatabase.pathname !== database.pathname)) {
    fail("HSG_CONTENT_EXPECTED_HOST phải khớp máy chủ cơ sở dữ liệu đã sao lưu.");
  }
  if (command === "--preview-publish" && !database.pathname.endsWith("_preview")) {
    fail("Chỉ publish tự động trên cơ sở dữ liệu Preview đã sao lưu.");
  }

  const manifestContent = await readFile(path.join(directory, manifestName), "utf8");
  const manifest: Manifest = JSON.parse(manifestContent);
  const expected = new Map<string, number>();
  const files = await Promise.all(manifest.files.map(async ({ file, sha256 }) => {
    const content = (await readFile(path.join(directory, file), "utf8")).replace(/\r\n/g, "\n");
    if (createHash("sha256").update(content).digest("hex") !== sha256) fail("Checksum sai ở " + file);
    const payload: { problems: Item[] } = JSON.parse(content);
    return { fileName: file, content, items: payload.problems };
  }));
  for (const file of files) {
    for (const item of file.items) {
      if (expected.has(item.slug)) fail("Trùng slug trong manifest: " + item.slug);
      expected.set(item.slug, item.questions.length);
    }
  }
  const input = [...files.map(({ fileName, content }) => ({ fileName, content })), { fileName: manifestName, content: manifestContent }];
  const known = [...expected.keys()];
  const list = () => prisma.problem.findMany({
    where: { slug: { in: known } },
    select: { id: true, slug: true, contentStatus: true, contentPackId: true, _count: { select: { questions: true } } },
  });
  const replacementRows = await list();
  const priorPack = await prisma.contentPack.findFirst({
    where: { name: manifest.packName, version: manifest.version },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  const validation = await validateContentPackFiles(input);
  console.log(JSON.stringify({ validation: validation.summary, replacementsPresent: replacementRows.length }, null, 2));

  const published = await prisma.problem.findMany({
    where: { contentStatus: "PUBLISHED", OR: [
      { skillType: { in: ["READING", "WRITING"] } }, { questionType: "READING_MCQ" },
    ] },
    select: {
      id: true, slug: true, contentStatus: true, skillType: true, questionType: true, difficulty: true,
      sourceCollection: { select: { name: true } },
      questions: { where: { contentStatus: "PUBLISHED" }, select: { contentStatus: true } },
      contestProblems: { select: { contest: { select: { slug: true } } } },
      _count: { select: { submissions: true } },
    },
    orderBy: { slug: "asc" },
  });
  const legacy = published.flatMap(row => {
    const group = practiceRetirementKind(row);
    return group ? [{
      id: row.id, slug: row.slug, group, difficulty: row.difficulty,
      source: row.sourceCollection?.name ?? null, playable: row.questions.length,
      contests: row.contestProblems.map(link => link.contest.slug).sort(),
      submissions: row._count.submissions,
      ...(group === "WRITING_EDITORIAL" ? { reason: editorialWritingRetirements[row.slug as keyof typeof editorialWritingRetirements] } : {}),
    }] : [];
  });
  console.log(JSON.stringify({
    legacyCandidates: legacy.length, linkedContests: legacy.filter(row => row.contests.length),
    withSubmissions: legacy.filter(row => row.submissions > 0).length,
    remainingReading: published.filter(row => row.skillType === "READING" && !practiceRetirementKind(row)).length,
    retirementPlan: legacy.map(({ slug, group, difficulty, source, playable, contests, submissions, reason }) => ({ slug, group, difficulty, source, playable, contests, submissions, reason })),
  }));
  if (!write) return;
  const adminId = process.env.HSG_CONTENT_ADMIN_ID;
  if (!adminId) fail("Cần chỉ định HSG_CONTENT_ADMIN_ID của người điều hành.");
  await prisma.$transaction(tx => requireContentAdminInTransaction(tx, adminId));
  if (replacementRows.some(row => !priorPack || row.contentPackId !== priorPack.id || row._count.questions !== expected.get(row.slug))) {
    fail("Các slug đã tồn tại không khớp gói hoặc số câu. Cần đối soát trước khi chạy tiếp.");
  }

  if (command === "--import" && replacementRows.length < known.length) {
    const expectedQuestions = manifest.totalQuestions - replacementRows.reduce((sum, row) => sum + row._count.questions, 0);
    if (validation.summary.errors || validation.summary.problemsToCreate !== known.length - replacementRows.length ||
        validation.summary.questionsToCreate !== expectedQuestions || validation.summary.possibleDuplicateQuestionsFlagged) {
      fail("Dry run không khớp manifest hoặc phát hiện câu cần kiểm tra trùng.");
    }
    await importContentPackFiles(input, adminId, {
      publishImmediately: false,
      fileName: directory,
      ...(priorPack ? { resumeContentPackId: priorPack.id } : {}),
    });
  }

  const items = await list();
  if (items.length !== known.length || items.some(row => row._count.questions !== expected.get(row.slug))) {
    fail("Gói Reading chưa được nhập đủ.");
  }
  const packId = items[0].contentPackId;
  if (!packId || items.some(row => row.contentPackId !== packId)) fail("Các bài không thuộc cùng ContentPack.");
  const qa = await getContentQaReport({ contentPackId: packId });
  console.log(JSON.stringify({
    qaPassed: qa.problems.filter(row => row.canPublish).length,
    questions: items.reduce((sum, row) => sum + row._count.questions, 0),
    ...(qa.problems.some(row => !row.canPublish)
      ? { blocked: qa.problems.filter(row => !row.canPublish).map(row => row.slug) } : {}),
  }));
  if (qa.problems.length !== known.length || qa.problems.some(row => !row.canPublish)) fail("QA chặn gói Reading.");
  if (command === "--preview-publish" || command === "--publish-safe") {
    const unpublished = items.filter(row => row.contentStatus !== "PUBLISHED");
    if (unpublished.some(row => row.contentStatus !== "NEEDS_REVIEW")) fail("Bài phải ở trạng thái cần review.");
    if (unpublished.length) {
      const result = await bulkUpdateProblemStatus(unpublished.map(row => row.id), "PUBLISHED", adminId, { qaRequirement: "safe", contentPackId: packId });
      if (!result.ok) fail(result.message);
      console.log(result.message);
    }
  }
  if (command === "--archive") {
    if (items.some(row => row.contentStatus !== "PUBLISHED")) fail("Phải publish và QA xong kho thay thế trước khi lưu trữ.");
    const targets = legacy;
    for (let index = 0; index < targets.length; index += 25) {
      const result = await bulkUpdateProblemStatus(targets.slice(index, index + 25).map(row => row.id), "ARCHIVED", adminId, { practiceArchive: true });
      if (!result.ok) fail(result.message);
    }
    console.log(JSON.stringify({
      archived: targets.length,
      groups: Object.fromEntries(["READING_FOUR", "WRITING_XL001", "WRITING_EDITORIAL"].map(group => [group, targets.filter(row => row.group === group).length])),
      contestQuestionSetsPreserved: targets.filter(row => row.contests.length).map(row => row.slug),
    }));
  }
}

main().catch(error => {
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Thao tác dữ liệu thất bại.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
