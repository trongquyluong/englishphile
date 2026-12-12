import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runBatch } from "./stage-mock-batch";
import { mockListeningCoverageLabel, mockOriginalPoints, mockPaperSchema, mockPracticeCoverage, mockQuestionCoverageLabel } from "../src/lib/timed-mock/paper";

const url = "https://example.invalid/paper";
const paper = {
  version: "mock-test-1",
  source: { url, rightsBasis: "Dữ liệu thử nghiệm tự soạn." },
  excludedListening: true,
  sections: [{ id: "reading", title: "Đọc", category: "READING", instructions: "Read the notice.",
    passage: "The last bus leaves at six.",
    questions: [{ id: "r-4", originalNumber: 4, type: "text", prompt: "When does the last bus leave?",
      points: 25, variants: ["six", "at six"], wordLimit: 2 }] }],
};

function entry(slug: string, bytes: string, level = "THCS") {
  return {
    registration: { version: 1, slug, level, kind: "HSG", durationMinutes: 45, scoreScale: 10,
      originalPoints: 30, originalQuestions: 2,
      omitted: [{ category: "LISTENING", title: "Phần Nghe", reason: "Chưa xác minh audio.", points: 5, questions: 1 }] },
    title: "[HSG] Đề mô phỏng", organizer: "Đơn vị thử nghiệm", session: "2025-2026",
    paperFile: slug + ".json", paperSha256: createHash("sha256").update(bytes).digest("hex"),
    sources: [{ article: url, asset: url, sha256: "1".repeat(64), keyOrigin: "EDITORIAL" }],
  };
}

describe("archived contest batch", () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "englishphile-mock-batch-")); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  async function run(entries: unknown[]) {
    const manifest = join(directory, "manifest.json");
    await writeFile(manifest, JSON.stringify({ schema: "englishphile-timed-mock-batch/v1", entries }));
    return runBatch(manifest, "dry-run");
  }

  it("validates the key and source denominator without DB access or answer output", async () => {
    const bytes = JSON.stringify(paper);
    await writeFile(join(directory, "synthetic-archive.json"), bytes);
    const report = await run([entry("synthetic-archive", bytes)]);
    expect(report).toMatchObject({
      failed: 0, entries: [{ status: "VALID", level: "THCS", originalPoints: 3, scoredPoints: 2.5,
        durationMinutes: 45, sections: [{ id: "reading", questions: 1, points: 2.5 }],
        omitted: [{ points: 0.5, questions: 1 }],
      }],
    });
    expect(JSON.stringify(report)).not.toMatch(/at six|When does/);
  });

  it("takes a canonical province from the source manifest and keeps national papers unassigned", async () => {
    const slug = "province-archive";
    const bytes = JSON.stringify(paper);
    const fixture = entry(slug, bytes);
    await writeFile(join(directory, slug + ".json"), bytes);
    expect(await run([{ ...fixture, provinceCode: "ha-noi" }])).toMatchObject({
      failed: 0, entries: [{ status: "VALID", provinceCode: "ha-noi" }],
    });
    const national = { ...fixture, registration: { ...fixture.registration, level: "THPT", kind: "HSGQG" } };
    expect(await run([{ ...national, provinceCode: null }])).toMatchObject({
      failed: 0, entries: [{ status: "VALID", provinceCode: null }],
    });
    for (const input of [{ ...fixture, provinceCode: "Hà Nội" }, { ...national, provinceCode: "ha-noi" }]) {
      expect(await run([input])).toMatchObject({ failed: 1, entries: [{ status: "INVALID_ENTRY", reason: expect.stringContaining("provinceCode") }] });
    }
  });

  it("flags bad checksum and duplicate learner material while continuing with independent entries", async () => {
    const bytes = JSON.stringify(paper);
    const duplicate = JSON.stringify({ ...paper, version: "changed-version" });
    await writeFile(join(directory, "senior-a.json"), bytes);
    await writeFile(join(directory, "senior-b.json"), duplicate);
    await writeFile(join(directory, "junior-bad.json"), bytes);
    const report = await run([
      entry("junior-bad", "different bytes"), entry("senior-a", bytes, "THPT"), entry("senior-b", duplicate, "THPT"),
    ]);
    expect(report.failed).toBe(2);
    expect(report.entries.map(row => row.status)).toEqual(["CHECKSUM", "VALID", "DUPLICATE_PAPER"]);
  });

  it("validates a practice denominator without claiming original points or coverage", async () => {
    const slug = "practice-archive";
    const bytes = JSON.stringify(paper);
    await writeFile(join(directory, slug + ".json"), bytes);
    const fixture = entry(slug, bytes);
    const registration = {
      ...fixture.registration, originalPoints: undefined, originalQuestions: undefined, omitted: [],
      practiceScoring: {
        questions: 1, points: 25, basis: "Một câu đúng được 2,5 điểm luyện.",
        scopeNote: "Tài liệu chỉ có phần Đọc.",
      },
    };
    const checked = mockPaperSchema.parse({ ...paper, registration });
    expect(mockOriginalPoints(checked)).toBeUndefined();
    const coverage = mockPracticeCoverage(checked, true)!;
    expect(mockQuestionCoverageLabel(coverage)).toBe("Bản luyện 1 câu · Chấm 1 câu");
    expect(mockListeningCoverageLabel(coverage)).toBe("Bản luyện không có phần Nghe");
    expect(await run([{ ...fixture, registration }])).toMatchObject({
      failed: 0, entries: [{ status: "VALID", practiceScoring: { points: 2.5 }, scoredPoints: 2.5 }],
    });
    expect(mockPaperSchema.safeParse({ ...paper, registration: { ...registration, originalPoints: 25 } }).success).toBe(false);
    expect(mockPaperSchema.safeParse({ ...paper, registration: { ...registration,
      practiceScoring: { ...registration.practiceScoring, points: 24 },
    } }).success).toBe(false);
  });

  it("rejects the whole duplicate slug and reports an accepted variant that cannot score", async () => {
    const invalid = structuredClone(paper);
    invalid.sections[0].questions[0].variants.push("at six o'clock");
    const bytes = JSON.stringify(invalid);
    await writeFile(join(directory, "variant.json"), bytes);
    const report = await run([entry("repeat", bytes), entry("variant", bytes), entry("repeat", bytes)]);
    expect(report.entries.map(row => row.status)).toEqual(["DUPLICATE_SLUG", "VARIANT_SCORE", "DUPLICATE_SLUG"]);
  });
});
