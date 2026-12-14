import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { Prisma, type Question } from "@prisma/client";
import { classifyProblem, isSentenceRewrite, practiceFormats } from "@/lib/gym/catalog";
import { gymLevelForPractice, gymSetIssue, isPracticeItem } from "@/lib/gym/publication";
import { validateErrorIdentificationContract } from "@/lib/questions/error-identification-contract";
import { getContentQaReport } from "@/lib/content-packs/qa";
import { lockProblemsForAdminMutation } from "@/lib/admin/mutation-locks";
import { requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import { prisma } from "@/lib/prisma";
import { questionPromptForGym } from "@/lib/problems/practice-copy";

const problemSelect = {
  id: true, slug: true, title: true, skillType: true, questionType: true, difficulty: true,
  sourceTitle: true, statement: true, instructions: true, gymLevel: true, gymNumber: true,
  estimatedMinutes: true, sourceCollectionId: true, contentPackId: true, importedBatchId: true,
  questions: { where: { contentStatus: "PUBLISHED" }, orderBy: [{ orderIndex: "asc" }, { id: "asc" }] },
  problemTopics: { select: { topicId: true, topic: { select: { name: true } } } },
  _count: { select: { submissions: true, timedPracticeAttempts: { where: { closedAt: null } } } },
} satisfies Prisma.ProblemSelect;
type Source = Prisma.ProblemGetPayload<{ select: typeof problemSelect }>;
type Candidate = { source: Source; question: Question };
type Repair = Pick<Question, "prompt" | "options" | "answer" | "explanation" | "metadata">;
type Pack = { problems: { slug: string; questions: Repair[] }[] };

const errorPackSourceSlug = "pack-002-error-identification-002-set-02";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const key = ({ type, prompt, passage }: Question) => JSON.stringify([type, normalize(passage ?? ""), normalize(prompt)]);
const json = (value: Prisma.JsonValue | null) => value === null ? Prisma.JsonNull : value as Prisma.InputJsonValue;

function takeSet(groups: Candidate[][]) {
  const possible = new Map<number, number[]>([[0, []]]);
  groups.forEach((group, index) => {
    for (const [count, indices] of [...possible].reverse()) {
      const total = group.length + count;
      if (total <= 10 && !possible.has(total)) possible.set(total, [...indices, index]);
    }
  });
  // Prefer ten unless that leaves an avoidable one-to-seven-question remainder.
  const counts = [10, 9, 8].filter(count => possible.has(count));
  const total = groups.reduce((sum, group) => sum + group.length, 0);
  const size = counts.find(count => total === count || total - count >= 8) ?? counts[0];
  return possible.get(size);
}

function errorRepair(source: Source, question: Question, pack: Pack) {
  if (question.type !== "ERROR_IDENTIFICATION") return question;
  const contract = validateErrorIdentificationContract(question.options, question.answer, question.prompt);
  const number = (question.metadata as { questionNumber?: number } | null)?.questionNumber;
  const ambiguous = source.slug === errorPackSourceSlug &&
    /^The data shows\b/i.test(question.prompt);
  if (contract.valid && !ambiguous) return question;
  const reference = pack.problems.find(problem => problem.slug === source.slug)?.questions.find(row => {
    const sourceNumber = (row.metadata as { questionNumber?: number } | null)?.questionNumber;
    return (ambiguous && sourceNumber === 7 && (number === undefined || number === 7)) ||
      (normalize(row.prompt) === normalize(question.prompt) && (number === undefined || number === sourceNumber));
  });
  const corrected = reference ? { ...question, ...reference } : question;
  return validateErrorIdentificationContract(corrected.options, corrected.answer, corrected.prompt).valid && (!ambiguous || reference)
    ? corrected : null;
}

async function inventory(tx: Prisma.TransactionClient, pack: Pack) {
  const existing = await tx.$queryRaw<{ id: string; reason: string }[]>`
    SELECT id, to_jsonb(p) ->> 'gymRetirementReason' AS reason
    FROM "Problem" p WHERE to_jsonb(p) ->> 'gymRetirementReason' IS NOT NULL
  `;
  const rows = await tx.problem.findMany({
    where: { contentStatus: "PUBLISHED", id: { notIn: existing.map(row => row.id) } },
    orderBy: { slug: "asc" },
    select: problemSelect,
  });
  const plans = rows.flatMap(source => {
    const level = gymLevelForPractice(source.gymLevel, source.problemTopics.map(row => row.topic.name),
      source.skillType === "LISTENING" ? source.questions : []);
    if (!level) return [];
    const before = source.questions.filter(isPracticeItem);
    const usable = before.flatMap(question => {
      if (question.type === "PRONUNCIATION_ODD_ONE_OUT" || (level === "THPT" && question.type === "TRIOS_GAPPED_SENTENCES")) return [];
      const repaired = errorRepair(source, question, pack);
      return repaired ? [repaired] : [];
    });
    const mixedRewrite = usable.some(question => isSentenceRewrite(question, source.skillType)) &&
      usable.some(question => !isSentenceRewrite(question, source.skillType));
    const writingPrompt = before.length === 1 && before[0].type === "WRITING_PROMPT";
    const reason = before.length === 0 ? "Bộ luyện chưa có câu trả lời được."
      : usable.length !== before.length ? "Bộ có câu bị loại theo phân loại Gym hoặc chưa đạt kiểm tra Error Identification."
      : usable.some((question, index) => question !== before[index]) ? "Đổi sang bản Error Identification đã đối chiếu nguồn."
      : mixedRewrite ? "Tách câu viết lại thành bộ Writing riêng."
      : gymSetIssue(level, before) ?? null;
    return [{ source, level, before, usable, reason, writingPrompt }];
  });

  const keptKeys = new Set(plans.filter(row => !row.reason).flatMap(row => row.before.map(key)));
  const groupsByFormat = new Map<string, Candidate[][]>();
  for (const row of plans) {
    if (!row.reason || row.usable.some(question => question.type === "WRITING_PROMPT")) continue;
    const { source } = row;
    const topics = source.problemTopics.map(({ topic }) => topic.name);
    const difficulty = classifyProblem(source.skillType, row.usable, topics, source.slug).difficulty ?? source.difficulty;
    const rewrite = row.usable.filter(question => isSentenceRewrite(question, source.skillType));
    const others = row.usable.filter(question => !isSentenceRewrite(question, source.skillType));
    for (const selected of [rewrite, others].filter(items => items.length > 0)) {
      const format = classifyProblem(source.skillType, selected, topics, source.slug).formats[0];
      if (!format) continue;
      const groupKey = JSON.stringify([row.level, source.skillType, source.difficulty, difficulty, format, source.contentPackId, source.sourceCollectionId]);
      const pools = groupsByFormat.get(groupKey) ?? [];
      // A passage, cloze group or audio track must travel with all its items.
      const shared = selected.some(question => question.passage || question.type.includes("CLOZE") && question.metadata ||
        question.type.startsWith("LISTENING_") || question.skillType === "READING");
      if (shared && selected.length !== row.before.length) continue;
      const preserveReviewedErrorSet = source.slug === errorPackSourceSlug && format === "errorId";
      const sets = shared || preserveReviewedErrorSet ? [selected] : selected.map(question => [question]);
      for (const set of sets) {
        const keys = set.map(key);
        if (keys.some(id => keptKeys.has(id)) || new Set(keys).size !== keys.length) continue;
        keys.forEach(id => keptKeys.add(id));
        pools.push(set.map(question => ({ source, question })));
      }
      groupsByFormat.set(groupKey, pools);
    }
  }

  const replacements = [...groupsByFormat].flatMap(([groupKey, groups]) => {
    const [level, , , , format] = JSON.parse(groupKey) as [NonNullable<Source["gymLevel"]>, string, string, string, keyof typeof practiceFormats];
    const result = [];
    for (;;) {
      const indices = takeSet(groups);
      if (!indices) return result;
      const items = indices.flatMap(index => groups[index]);
      for (const index of [...indices].reverse()) groups.splice(index, 1);
      const head = items[0].source;
      const signature = digest(items.map(({ source, question }) => [source.slug, question.id, question.prompt]));
      result.push({
        slug: "gym-v2-" + signature.slice(0, 16), items, level,
        title: practiceFormats[format] + " · " + level,
        minutes: Math.max(1, Math.round(items.reduce((sum, { source }) =>
          sum + (source.estimatedMinutes ?? source.questions.length) / source.questions.length, 0))),
        head,
      });
    }
  });
  const report = plans.map(row => {
    const successors = replacements.filter(item => item.items.some(entry => entry.source.id === row.source.id));
    return {
      slug: row.source.slug, level: row.level, gymNumber: row.source.gymNumber,
      before: row.before.length, writingPrompt: row.writingPrompt, after: row.reason ? 0 : row.before.length,
      replacements: successors.map(item => ({ slug: item.slug, count: item.items.length, minutes: item.minutes })),
      minutes: row.source.estimatedMinutes, savedSubmissions: row.source._count.submissions,
      openAttempts: row.source._count.timedPracticeAttempts, reason: row.reason,
    };
  });
  const repairedSource = plans.find(row => row.source.slug === errorPackSourceSlug && row.reason);
  const missingErrorReplacement = Boolean(repairedSource && !replacements.some(replacement =>
    [6, 7].every(number => replacement.items.some(({ source, question }) => source.id === repairedSource.source.id &&
      (question.metadata as { questionNumber?: number } | null)?.questionNumber === number)),
  ));
  return { plans, replacements, report, outsideGym: rows.length - plans.length, missingErrorReplacement, revision: digest({
    report: report.map(row => ({ ...row, savedSubmissions: undefined, openAttempts: undefined })),
    replacements: replacements.map(item => ({ slug: item.slug, questions: item.items.map(entry => entry.question) })),
  }) };
}

async function main() {
  const [, , command = "--dry-run", reportFile, reviewerId, backupMarker] = process.argv;
  if (!reportFile || !["--dry-run", "--apply", "--undo"].includes(command)) {
    throw new Error("Dùng --dry-run <report.json>, --apply <report.json> <admin-id> <backup-marker>, hoặc --undo với cùng tham số.");
  }
  const pack = JSON.parse(await readFile("content-packs/content-pack-002/07-error-identification-pack-002.json", "utf8")) as Pack;
  if (command === "--dry-run") {
    const { report, revision, replacements, outsideGym, missingErrorReplacement } = await prisma.$transaction(tx => inventory(tx, pack), { isolationLevel: "RepeatableRead", timeout: 90_000 });
    await writeFile(reportFile, JSON.stringify({
      revision, missingErrorReplacement, summary: {
        outsideGym,
        publishedBefore: report.length, kept: report.filter(row => !row.reason).length,
        retired: report.filter(row => row.reason).length, replacements: replacements.length,
        writingPrompts: report.filter(row => !row.reason && row.writingPrompt).length,
        keptSetSize8to10: report.filter(row => !row.reason && row.before >= 8 && row.before <= 10).length,
        publishedAfter: report.filter(row => !row.reason).length + replacements.length,
      }, report,
    }, null, 2) + "\n");
    return;
  }
  const expected = JSON.parse(await readFile(reportFile, "utf8")) as {
    revision: string; report: Awaited<ReturnType<typeof inventory>>["report"];
  };
  const direct = new URL(process.env.DIRECT_URL ?? "");
  const pooled = new URL(process.env.DATABASE_URL ?? "");
  if (!reviewerId || !backupMarker || !process.env.GYM_EXPECTED_DATABASE_HOST ||
      direct.hostname !== process.env.GYM_EXPECTED_DATABASE_HOST ||
      pooled.hostname.replace("-pooler.", ".") !== direct.hostname || pooled.pathname !== direct.pathname) {
    throw new Error("Cần ID quản trị, mã bản sao lưu và máy chủ cơ sở dữ liệu đã đối chiếu.");
  }
  await prisma.$transaction(async tx => {
    await requireContentAdminInTransaction(tx, reviewerId);
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('gym-exam-mode-v2', 0))::text`;
    const reason = "Gym v2 " + expected.revision;
    const retired = expected.report.filter(row => row.reason);
    if (command === "--undo") {
      await tx.problem.updateMany({
        where: { OR: retired.map(row => ({ slug: row.slug, gymRetirementReason: reason + ": " + row.reason })) },
        data: { gymRetirementReason: null, gymReplacementSlug: null },
      });
      await tx.problem.updateMany({
        where: { slug: { in: retired.flatMap(row => row.replacements.map(item => item.slug)) }, gymRetirementReason: null },
        data: { gymRetirementReason: reason + ": Đã hoàn tác bản Gym mới." },
      });
      return;
    }
    const alreadyApplied = retired.length && await tx.problem.count({
      where: { OR: retired.map(row => ({ slug: row.slug, gymRetirementReason: reason + ": " + row.reason })) },
    }) === retired.length;
    if (alreadyApplied) return;
    const { plans, replacements, report, revision, missingErrorReplacement } = await inventory(tx, pack);
    if (revision !== expected.revision) throw new Error("Dữ liệu đã thay đổi. Hãy chạy dry run mới và duyệt lại trước khi áp dụng.");
    if (missingErrorReplacement) throw new Error("Bộ Error Identification kế nhiệm cần có đủ câu 6 và 7 đã đối chiếu nguồn.");
    const sourceIds = plans.filter(row => row.reason).map(row => row.source.id).sort();
    await lockProblemsForAdminMutation(tx, sourceIds);
    const existingBySlug = new Map((await tx.problem.findMany({
      where: { slug: { in: replacements.map(item => item.slug) } },
      select: { id: true, slug: true, gymRetirementReason: true,
        questions: { orderBy: { orderIndex: "asc" }, select: { metadata: true } },
      },
    })).map(problem => [problem.slug, problem]));
    const newProblems: (Prisma.ProblemCreateManyInput & { id: string })[] = [];
    const newTopics: Prisma.ProblemTopicCreateManyInput[] = [];
    const newQuestions: Prisma.QuestionCreateManyInput[] = [];
    const reusedIds: string[] = [];
    for (const item of replacements) {
      const head = item.head;
      const previous = existingBySlug.get(item.slug);
      if (previous) {
        const sourceIds = previous.questions.map(question =>
          (question.metadata as { gymRevisionSource?: { questionId?: string } } | null)?.gymRevisionSource?.questionId,
        );
        if (previous.gymRetirementReason !== reason + ": Đã hoàn tác bản Gym mới." ||
          sourceIds.length !== item.items.length ||
          item.items.some((entry, index) => sourceIds[index] !== entry.question.id)) {
          throw new Error("Slug phiên bản mới đã được dùng trong kế hoạch khác: " + item.slug);
        }
        reusedIds.push(previous.id);
        continue;
      }
      const title = head.skillType === "READING" || head.skillType === "LISTENING" ? head.title : item.title;
      const problemId = randomUUID();
      newProblems.push({
        id: problemId, slug: item.slug, title, sourceTitle: head.sourceTitle ?? head.title, gymLevel: item.level,
        skillType: head.skillType, questionType: item.items[0].question.type, difficulty: head.difficulty,
        statement: head.statement, instructions: head.instructions, estimatedMinutes: item.minutes,
        sourceCollectionId: head.sourceCollectionId, importedBatchId: head.importedBatchId, contentPackId: head.contentPackId,
        contentStatus: "NEEDS_REVIEW",
      });
      newTopics.push(...head.problemTopics.map(({ topicId }) => ({ problemId, topicId })));
      newQuestions.push(...item.items.map(({ source, question }, index): Prisma.QuestionCreateManyInput => ({
        problemId, type: question.type, skillType: question.skillType, difficulty: question.difficulty,
        prompt: question.type === "MCQ" ? questionPromptForGym(source.slug, question.prompt) : question.prompt,
        passage: question.passage, options: json(question.options), answer: json(question.answer),
        explanation: question.explanation, rootWord: question.rootWord, keyword: question.keyword,
        targetSentence: question.targetSentence, lineNumber: question.lineNumber, orderIndex: index + 1,
        metadata: json({ ...((question.metadata && !Array.isArray(question.metadata) && typeof question.metadata === "object") ? question.metadata : {}),
          gymRevisionSource: { problemId: source.id, slug: source.slug, questionId: question.id } }),
        contentStatus: "NEEDS_REVIEW",
      })));
    }
    if (newProblems.length) await tx.problem.createMany({ data: newProblems });
    if (newTopics.length) await tx.problemTopic.createMany({ data: newTopics });
    for (let start = 0; start < newQuestions.length; start += 200) {
      await tx.question.createMany({ data: newQuestions.slice(start, start + 200) });
    }
    const newIds = newProblems.map(problem => problem.id);
    if (newIds.length || reusedIds.length) {
      const qa = await getContentQaReport({ problemIds: [...newIds, ...reusedIds] }, tx);
      if (qa.problems.some(result => !result.canPublish)) throw new Error("Content QA chặn bản Gym mới. " +
        qa.problems.flatMap(result => result.issues.filter(issue => issue.severity === "ERROR")
          .map(issue => `${result.slug} ${issue.path}: ${issue.message}`)).join(" "));
      if (reusedIds.length) await tx.problem.updateMany({ where: { id: { in: reusedIds } }, data: { gymRetirementReason: null } });
      const now = new Date();
      await tx.problem.updateMany({ where: { id: { in: newIds } }, data: {
        contentStatus: "PUBLISHED", publishedAt: now, reviewedAt: now, reviewedById: reviewerId,
      } });
      await tx.question.updateMany({ where: { problemId: { in: newIds } }, data: {
        contentStatus: "PUBLISHED", reviewedAt: now, reviewedById: reviewerId,
      } });
    }
    const retirements = report.filter(row => row.reason);
    if (retirements.length) {
      const records = Prisma.join(retirements.map(row => Prisma.sql`(${row.slug}::text, ${reason + ": " + row.reason}::text, ${row.replacements[0]?.slug ?? null}::text)`));
      const closed = await tx.$executeRaw`
        UPDATE "Problem" p
        SET "gymRetirementReason" = plan.reason, "gymReplacementSlug" = plan.replacement, "updatedAt" = ${new Date()}
        FROM (VALUES ${records}) AS plan(slug, reason, replacement)
        WHERE p.slug = plan.slug AND p."gymRetirementReason" IS NULL
      `;
      if (closed !== retirements.length) throw new Error("Phạm vi bài cần đóng lượt mới đã thay đổi.");
    }
  }, { isolationLevel: "Serializable", timeout: 120_000 });
}

main().catch(error => {
  console.error(error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error instanceof Error ? error.message : "GYM_PLAN_FAILED");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
