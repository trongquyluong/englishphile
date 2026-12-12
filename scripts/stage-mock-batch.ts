import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { isContestProvinceCode, type ContestProvinceCode } from "../src/lib/contest-province";
import { archiveRegistrationSchema, archiveSlug } from "../src/lib/timed-mock/archive-registration";
import { isTimedMockSlug, openingContestSlug } from "../src/lib/timed-mock/feature";
import { learnerPaper, mockPaperSchema, mockScoredPoints, type MockAnswers, type MockPaper } from "../src/lib/timed-mock/paper";
import { scoreMock, type WritingGrade } from "../src/lib/timed-mock/scoring";

const checksum = z.string().regex(/^[a-f0-9]{64}$/);
const publicUrl = z.url({ protocol: /^https$/ });
const note = z.string().trim().min(1).max(500);
const batchSchema = z.object({
  schema: z.literal("englishphile-timed-mock-batch/v1"),
  entries: z.array(z.unknown()).min(1).max(250),
}).strict();

const entrySchema = z.object({
  registration: archiveRegistrationSchema,
  title: z.string().trim().min(1).max(180),
  organizer: z.string().trim().min(1).max(180),
  provinceCode: z.custom<ContestProvinceCode>(isContestProvinceCode, "Mã tỉnh/thành không hợp lệ.").nullish(),
  session: z.string().regex(/^\d{4}(?:-\d{4})?$/).refine(value =>
    value.length === 4 || Number(value.slice(5)) === Number(value.slice(0, 4)) + 1),
  grade: z.union([z.literal(9), z.literal(10), z.literal(11), z.literal(12)]).optional(),
  division: z.string().trim().min(1).max(20).optional(),
  examCode: z.string().trim().min(1).max(40).optional(),
  paperFile: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}\.json$/),
  paperSha256: checksum,
  sources: z.array(z.object({
    postId: z.number().int().positive().optional(), article: publicUrl, asset: publicUrl, sha256: checksum,
    paperPages: z.array(z.number().int().positive()).max(200).optional(),
    keyPages: z.array(z.number().int().positive()).max(100).optional(),
    keyOrigin: z.enum(["OFFICIAL", "SUGGESTED", "EDITORIAL", "MISSING"]),
  }).strict()).min(1).max(20),
  review: z.object({
    contentAndKey: note, sourceRights: note, preview: note, listening: note.optional(),
  }).strict().optional(),
}).strict().superRefine((entry, ctx) => {
  const { kind, level, slug } = entry.registration;
  const prefix = kind === "CHUYEN" ? "[CHUYÊN] " : "[HSG] ";
  if (kind === "HSGQG" && entry.provinceCode) {
    ctx.addIssue({ code: "custom", path: ["provinceCode"], message: "Đề HSG Quốc gia không có mã tỉnh/thành." });
  }
  if (!entry.title.startsWith(prefix) || entry.paperFile !== slug + ".json" ||
      (entry.grade !== undefined && (level === "THCS" ? entry.grade !== 9 : entry.grade === 9))) {
    ctx.addIssue({ code: "custom", message: "Tên, tệp theo slug hoặc lớp không khớp phân loại đề." });
  }
});

type Entry = z.infer<typeof entrySchema>;
type Mode = "dry-run" | "--check-existing" | "--apply-draft" | "--publish-draft";
type Db = PrismaClient | Prisma.TransactionClient;
class IntakeError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");

function normalized(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[‐‑‒–—−]/g, "-").replace(/\s+/g, " ").trim();
}

function fingerprint(paper: MockPaper) {
  // Compare learner-visible material independently of IDs, keys, and points.
  return sha256(JSON.stringify(learnerPaper(paper, true).map(section => [
    normalized(section.passage ?? ""), normalized(section.supplementalPassage ?? ""),
    section.numberedLines?.map(normalized) ?? [], section.wordBank?.map(group => group.words.map(normalized)) ?? [],
    section.subjectGroups?.map(group => normalized(group.passage ?? "")) ?? [],
    section.questions.map(item => [
      item.type, normalized(item.prompt),
      item.type === "choice" ? [normalized(item.material ?? ""), item.choices.map(choice => normalized(choice.text)).sort()] :
      item.type === "text" ? [normalized(item.gap?.prefix ?? ""), normalized(item.gap?.suffix ?? "")] :
      item.type === "writing" ? item.choices.map(choice => normalized(choice.prompt)) : [],
    ]),
  ])));
}

function editorialIdentity(entry: Entry) {
  return sha256(JSON.stringify([entry.registration.kind, entry.registration.level, normalized(entry.organizer), entry.session,
    entry.grade ?? null, normalized(entry.division ?? ""), normalized(entry.examCode ?? "")]));
}

async function readJsonFile(file: string, maxBytes: number) {
  const info = await stat(file);
  if (!info.isFile() || info.size > maxBytes) throw new IntakeError("INVALID_FILE", "Tệp thiếu hoặc vượt giới hạn kích thước.");
  return readFile(file);
}

function readJson(bytes: Buffer) {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

function assertScore(paper: MockPaper) {
  const answers: MockAnswers = {};
  const writing: WritingGrade[] = [];
  const scored = paper.sections.flatMap(section => section.questions).filter(item => mockScoredPoints(item));
  for (const item of scored) {
    switch (item.type) {
      case "choice": answers[item.id] = item.key!; break;
      case "text": answers[item.id] = item.variants[0]; break;
      case "correction": {
        const { line, mistake, correction } = item.pairs[0];
        answers[item.id] = { line: line ? String(line) : "", mistake, correction };
        break;
      }
      case "writing": {
        writing.push({ id: item.id, criteria: item.rubric.map(criterion => ({ ...criterion, score: criterion.max })) });
        break;
      }
    }
  }
  const max = scoreMock(paper, {}).max;
  if (scoreMock(paper, answers, writing).total !== max) {
    throw new IntakeError("KEY_SCORE", "Điểm từ khóa chuẩn không đạt tối đa.");
  }
  for (const item of scored) {
    const alternatives = item.type === "text" ? item.variants
      : item.type === "choice" ? item.acceptedKeys ?? []
      : item.type === "correction" ? item.pairs.map(({ line, mistake, correction }) => ({
        line: line ? String(line) : "", mistake, correction,
      })) : [];
    if (alternatives.some(value => scoreMock(paper, { ...answers, [item.id]: value }, writing).total !== max)) {
      throw new IntakeError("VARIANT_SCORE", "Biến thể không đạt đủ điểm ở câu " + item.id + ".");
    }
  }
}

async function loadEntry(entry: Entry, root: string, identity: string) {
  const slug = entry.registration.slug;
  if (isTimedMockSlug(slug) || slug === openingContestSlug) {
    throw new IntakeError("RESERVED_SLUG", "Slug thuộc phòng thi đã đăng ký.");
  }
  const path = await realpath(resolve(root, entry.paperFile)).catch(() => null);
  if (!path || dirname(path) !== root) {
    throw new IntakeError("PAPER_FILE", "Không tìm thấy tệp đề hợp lệ trong thư mục manifest.");
  }
  const bytes = await readJsonFile(path, 2_000_000);
  if (sha256(bytes) !== entry.paperSha256) throw new IntakeError("CHECKSUM", "SHA-256 tệp đề không khớp.");
  let value: unknown;
  try {
    value = readJson(bytes);
  } catch {
    throw new IntakeError("PAPER_JSON", "Tệp đề không phải JSON UTF-8 hợp lệ.");
  }
  if (!value || typeof value !== "object" || Array.isArray(value) || "registration" in value || "edition" in value) {
    throw new IntakeError("PAPER_SHAPE", "Khai báo phân loại đề trong manifest.");
  }
  const parsed = mockPaperSchema.safeParse({ ...value, registration: entry.registration, archiveIdentity: identity });
  if (!parsed.success) throw new IntakeError("PAPER_SCHEMA", "Đề không hợp lệ tại " + parsed.error.issues.slice(0, 12)
    .map(issue => issue.path.length ? issue.path.join(".") : issue.message).join(", ") + ".");
  assertScore(parsed.data);
  return parsed.data;
}

async function checkExisting(db: Db, entry: Entry, paper: MockPaper, hash: string, mode: Mode) {
  const { slug, durationMinutes, scoreScale } = entry.registration;
  const existing = await db.contest.findUnique({
    where: { slug },
    include: { timedMockPaper: true, _count: { select: { problems: true, sections: true } } },
  });
  if (existing) {
    const parsed = mockPaperSchema.safeParse(existing.timedMockPaper?.paper);
    const draft = existing.status === "DRAFT" && existing.visibility === "UNLISTED";
    const published = existing.status === "ENDED" && existing.visibility === "PUBLIC";
    if (!parsed.success || !parsed.data.registration || existing.contestType !== "PAST_EXAM" ||
        existing.durationMinutes !== durationMinutes || existing.startsAt || existing.endsAt ||
        existing._count.problems || existing._count.sections || (!draft && !published)) {
      throw new IntakeError("SLUG_CONFLICT", "Slug đã được dùng cho hồ sơ khác.");
    }
    if (existing.title !== entry.title || existing.sourceName !== entry.organizer || !isDeepStrictEqual(parsed.data, paper)) {
      throw new IntakeError("VERSION_OR_CONTENT_CONFLICT", "Slug đã có phiên bản, nội dung hoặc thông tin khác.");
    }
    if (entry.provinceCode !== undefined && existing.provinceCode !== entry.provinceCode) {
      throw new IntakeError("PROVINCE_CONFLICT", "Mã tỉnh/thành khác hồ sơ đã lưu. Cần đối soát lại nguồn.");
    }
    if (published || mode !== "--publish-draft") return published ? "ALREADY_PUBLISHED" : "ALREADY_DRAFT";
  }

  const otherPapers = await db.timedMockPaper.findMany({
    where: { contest: { slug: { not: slug } } },
    select: { paper: true, contest: { select: { slug: true } } },
  });
  for (const row of otherPapers) {
    const checked = mockPaperSchema.safeParse(row.paper);
    if (!checked.success) continue;
    const other = archiveSlug.test(row.contest.slug) ? row.contest.slug : "khác";
    if (fingerprint(checked.data) === hash) {
      throw new IntakeError("DUPLICATE_STORED_PAPER", "Nội dung trùng với đề " + other + ".");
    }
    if (checked.data.archiveIdentity === paper.archiveIdentity) {
      throw new IntakeError("DUPLICATE_STORED_EDITION", "Thông tin kỳ thi trùng với đề " + other + ".");
    }
  }
  if (mode === "--check-existing") return "AVAILABLE";
  if (mode === "--publish-draft") {
    if (!existing) throw new IntakeError("DRAFT_REQUIRED", "Cần tạo và kiểm tra bản nháp trước.");
    await db.contest.update({
      where: { id: existing.id, status: "DRAFT", visibility: "UNLISTED" }, data: { status: "ENDED", visibility: "PUBLIC" },
    });
    return "PUBLISHED";
  }
  const fmt = (points: number) => (points / scoreScale).toLocaleString("vi-VN");
  const originalPoints = entry.registration.originalPoints;
  const description = (originalPoints === undefined ? "" : "Đề gốc /" + fmt(originalPoints) + ". ") +
    "Bản luyện tối đa " + fmt(scoreMock(paper, {}).max) + " điểm.";
  await db.contest.create({
    data: {
      slug, title: entry.title, sourceName: entry.organizer, provinceCode: entry.provinceCode, description, durationMinutes,
      contestType: "PAST_EXAM", status: "DRAFT", visibility: "UNLISTED",
      timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
    },
    select: { id: true },
  });
  return "DRAFT_CREATED";
}

function requirePublishEvidence(entry: Entry, paper: MockPaper) {
  if (!entry.review || entry.sources.every(source => source.keyOrigin === "MISSING") ||
      (!paper.excludedListening && !entry.review.listening)) {
    throw new IntakeError("REVIEW_REQUIRED", "Thiếu bằng chứng đối soát đề, khóa, quyền, Preview hoặc audio.");
  }
}

export async function runBatch(file: string, mode: Mode, prisma?: PrismaClient) {
  if ((mode === "dry-run") === Boolean(prisma)) throw new IntakeError("TARGET", "Chế độ và kết nối DB không tương ứng.");
  const loaded = await realpath(file);
  const manifest = batchSchema.safeParse(readJson(await readJsonFile(loaded, 1_000_000)));
  if (!manifest.success) throw new IntakeError("MANIFEST", "Manifest hoặc phiên bản không hợp lệ.");
  const slugs = manifest.data.entries.map(entry => z.object({
    registration: z.object({ slug: z.string() }),
  }).safeParse(entry)).map(result => result.data?.registration.slug);
  const duplicates = new Set(slugs.filter((slug, index) => slug && slugs.indexOf(slug) !== index));
  const entriesByFingerprint = new Map<string, string>();
  const entriesByIdentity = new Map<string, string>();
  const reports = [];
  for (const [position, raw] of manifest.data.entries.entries()) {
    const parsed = entrySchema.safeParse(raw);
    if (!parsed.success) {
      const paths = parsed.error.issues.slice(0, 12).map(issue => issue.path.join(".") || "(gốc)").join(", ");
      reports.push({ entry: position + 1, status: "INVALID_ENTRY", reason: "Kiểm tra trường " + paths + "." });
      continue;
    }
    const entry = parsed.data;
    const { slug, level, kind, scoreScale, originalPoints, durationMinutes } = entry.registration;
    let summary = { entry: position + 1, slug, level, kind, provinceCode: entry.provinceCode };
    try {
      if (duplicates.has(slug)) throw new IntakeError("DUPLICATE_SLUG", "Slug xuất hiện nhiều lần trong manifest.");
      const identity = editorialIdentity(entry);
      const paper = await loadEntry(entry, dirname(loaded), identity);
      const hash = fingerprint(paper);
      const coverage = {
        version: paper.version, durationMinutes, scoreScale,
        originalPoints: originalPoints === undefined ? undefined : originalPoints / scoreScale,
        practiceScoring: entry.registration.practiceScoring && { ...entry.registration.practiceScoring,
          points: entry.registration.practiceScoring.points / scoreScale },
        scoredPoints: scoreMock(paper, {}).max / scoreScale, fingerprint: hash,
        sections: paper.sections.map(section => ({
          id: section.id, category: section.category, questions: section.questions.length,
          points: section.questions.reduce((sum, item) => sum + mockScoredPoints(item), 0) / scoreScale,
          unscored: section.questions.filter(item => !mockScoredPoints(item)).map(item => item.originalNumber),
        })),
        omitted: entry.registration.omitted.map(part => ({ ...part, points: part.points / scoreScale })),
      };
      summary = { ...summary, ...coverage };
      if (mode === "--publish-draft") requirePublishEvidence(entry, paper);
      const duplicate = entriesByFingerprint.get(hash);
      const related = entriesByIdentity.get(identity);
      if (duplicate) throw new IntakeError("DUPLICATE_PAPER", "Nội dung trùng mục " + duplicate + ".");
      if (related) throw new IntakeError("DUPLICATE_EDITION", "Thông tin kỳ thi trùng mục " + related + ".");
      entriesByFingerprint.set(hash, slug);
      entriesByIdentity.set(identity, slug);

      let status = "VALID";
      if (prisma) {
        if (mode === "--check-existing") status = await checkExisting(prisma, entry, paper, hash, mode);
        else status = await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('archive-timed-mock-intake', 0))::text`;
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${slug}, 0))::text`;
          await tx.$queryRaw`SELECT "id" FROM "Contest" WHERE "slug" = ${slug} FOR UPDATE`;
          return checkExisting(tx, entry, paper, hash, mode);
        }, { timeout: 20_000 });
      }
      reports.push({ ...summary, status });
    } catch (error) {
      reports.push({ ...summary, status: error instanceof IntakeError ? error.code : "INTAKE_FAILED",
        reason: error instanceof IntakeError ? error.message : "Kiểm tra tệp hoặc kết nối cơ sở dữ liệu." });
    }
  }
  const successes = new Set(["VALID", "AVAILABLE", "DRAFT_CREATED", "ALREADY_DRAFT", "PUBLISHED", "ALREADY_PUBLISHED"]);
  return { mode, failed: reports.filter(row => !successes.has(row.status)).length, entries: reports };
}

async function main() {
  const [file, mode = "dry-run", targetOption, target, ...extra] = process.argv.slice(2);
  if (!file || !["dry-run", "--check-existing", "--apply-draft", "--publish-draft"].includes(mode) ||
      (mode === "dry-run" ? Boolean(targetOption) : targetOption !== "--target-host" || !target) || extra.length) {
    throw new IntakeError("USAGE", "Cách dùng: npx tsx scripts/stage-mock-batch.ts <manifest.json> [--check-existing | --apply-draft | --publish-draft] --target-host <máy chủ DB>.");
  }
  let prisma: PrismaClient | undefined;
  if (mode !== "dry-run") {
    const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
    if (!url || new URL(url).hostname !== target) throw new IntakeError("TARGET", "Máy chủ DB không khớp với đích đã chỉ định.");
    prisma = new PrismaClient({ datasourceUrl: url });
  }
  try {
    const report = await runBatch(file, mode as Mode, prisma);
    console.log(JSON.stringify(report, null, 2));
    if (report.failed) process.exitCode = 1;
  } finally {
    await prisma?.$disconnect();
  }
}

if (process.argv[1] && /(?:^|[\\/])stage-mock-batch\.ts$/.test(process.argv[1])) {
  main().catch(error => {
    console.error(error instanceof IntakeError ? error.message : "Không thể đọc manifest hoặc kết nối DB.");
    process.exitCode = 1;
  });
}
