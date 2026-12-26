import { expect, it } from "vitest";
import { bulkUpdateProblemStatus } from "@/lib/admin/problems";
import { importContentPackFiles, validateContentPackFiles } from "@/lib/content-packs/importer";
import { getContentQaReport } from "@/lib/content-packs/qa";
import { prisma } from "@/lib/prisma";
import { readListeningWave1 } from "./prepare-listening-wave1";

const pack = process.env.LISTENING_WAVE1_PACK;
const enabled = process.env.RUN_LISTENING_WAVE1_POSTGRES_INTEGRATION === "1";

it.skipIf(!enabled || !pack)("publishes all Wave 1 exercises through Content Pack QA on disposable PostgreSQL", async () => {
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/englishphile_hsg_mock_test") {
    throw new Error("Expected the disposable loopback PostgreSQL database.");
  }
  const { payload } = await readListeningWave1(pack!);
  const fileName = "listening-wave1-import.json";
  const files = [{ fileName, content: JSON.stringify(payload) }];
  const checked = await validateContentPackFiles(files);
  expect(checked.summary).toMatchObject({ problemsToCreate: 19, questionsToCreate: 140, errors: 0, duplicatesSkipped: 0, possibleDuplicateQuestionsFlagged: 0 });
  const user = await prisma.user.create({
    data: { email: "wave1-qa@example.invalid", displayName: "Wave 1 QA", passwordHash: "loopback-disabled", role: "ADMIN" },
    select: { id: true },
  });
  const imported = await importContentPackFiles(files, user.id, { fileName });
  const contentPackId = imported.contentPack.id;
  const report = await getContentQaReport({ contentPackId });
  expect(report.summary).toMatchObject({ problemsChecked: 19, publishableProblems: 19, errors: 0 });
  const published = await bulkUpdateProblemStatus(report.problems.map(problem => problem.problemId), "PUBLISHED", user.id, { qaRequirement: "safe", contentPackId });
  expect(published, published.message).toMatchObject({ ok: true });
  const rows = await prisma.problem.findMany({
    where: { contentPackId, skillType: "LISTENING", contentStatus: "PUBLISHED" },
    select: { gymLevel: true, questions: { where: { contentStatus: "PUBLISHED" }, select: { id: true } } },
  });
  expect(rows.filter(problem => problem.gymLevel === "THCS")).toHaveLength(11);
  expect(rows.filter(problem => problem.gymLevel === "THPT")).toHaveLength(8);
  expect(rows.flatMap(problem => problem.questions)).toHaveLength(140);
  const repeated = await validateContentPackFiles(files);
  expect(repeated.files[0].plan?.summary).toMatchObject({ duplicateProblemsSkipped: 19, problemsToCreate: 0 });
}, 25000);
