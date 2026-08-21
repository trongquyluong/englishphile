import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import type { CanonicalListeningSnapshot, CanonicalQuestionSnapshot } from "@/lib/listening-review/types";

const execFileAsync = promisify(execFile);
const PACK_ID = "phase2-listening-pilot-001" as const;
const PACK_DIRECTORY = ["content-packs", PACK_ID] as const;
const MANIFEST_FILE = "manifest.json";
const QUESTION_FILES = ["01-listening-mcq.json", "02-listening-short-answer.json"] as const;
const EXPECTED_QUESTION_IDS = [
  "phase2-listening-pilot-001-conversation-strategies:q1",
  "phase2-listening-pilot-001-conversation-strategies:q2",
  "phase2-listening-pilot-001-conversation-strategies:q3",
  "phase2-listening-pilot-001-conversation-strategies:q4",
  "phase2-listening-pilot-001-living-science-exhibit:q1",
  "phase2-listening-pilot-001-living-science-exhibit:q2",
  "phase2-listening-pilot-001-living-science-exhibit:q3",
  "phase2-listening-pilot-001-living-science-exhibit:q4",
] as const;
const SHA_1_PATTERN = /^[a-f0-9]{40}$/i;

export class CanonicalListeningSnapshotError extends Error {
  constructor() {
    super("Canonical Listening snapshot is unavailable.");
    this.name = "CanonicalListeningSnapshotError";
  }
}

function unavailable(): never {
  throw new CanonicalListeningSnapshotError();
}

function isPlainRecord(value: object): value is Record<string, unknown> {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function canonicalize(value: unknown, ancestors: Set<object>): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : unavailable();
  if (typeof value !== "object") return unavailable();
  if (ancestors.has(value)) return unavailable();

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      for (const key in value) {
        if (!Object.hasOwn(value, key)) unavailable();
      }
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (!descriptor || !("value" in descriptor)) unavailable();
      }
      for (const key of Reflect.ownKeys(value)) {
        if (key === "length") continue;
        if (typeof key !== "string") unavailable();
        const index = Number(key);
        if (!Number.isInteger(index) || index < 0 || index >= value.length || String(index) !== key) unavailable();
      }
      const items: string[] = [];
      for (let index = 0; index < value.length; index += 1) {
        items.push(canonicalize(value[index], ancestors));
      }
      return `[${items.join(",")}]`;
    }

    if (!isPlainRecord(value)) unavailable();
    for (const key in value) {
      if (!Object.hasOwn(value, key)) unavailable();
    }
    const keys = Object.keys(value).sort((left, right) => left < right ? -1 : left > right ? 1 : 0);
    if (Reflect.ownKeys(value).length !== keys.length) unavailable();
    return `{${keys.map((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !("value" in descriptor)) unavailable();
      return `${JSON.stringify(key)}:${canonicalize(descriptor.value, ancestors)}`;
    }).join(",")}}`;
  } finally {
    ancestors.delete(value);
  }
}

export function stableCanonicalJson(value: unknown): string {
  return canonicalize(value, new Set<object>());
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readString(value: unknown): string {
  return typeof value === "string" && value.length > 0 ? value : unavailable();
}

function readQuestionId(problem: Record<string, unknown>, question: Record<string, unknown>): string {
  const metadata = isRecord(question.metadata) ? question.metadata : unavailable();
  const questionNumber = metadata.questionNumber;
  return typeof questionNumber === "number" && Number.isInteger(questionNumber) && questionNumber > 0
    ? `${readString(problem.slug)}:q${questionNumber}`
    : unavailable();
}

function validateSignOff(value: Record<string, unknown>): void {
  if (!isRecord(value.metadata) || value.metadata.reviewStatus !== "PENDING_HUMAN_SIGN_OFF") unavailable();
}

function validateManifest(manifest: unknown): Record<string, unknown> {
  if (!isRecord(manifest)) unavailable();
  if (manifest.totalIndividualFiles !== 2 || manifest.totalProblems !== 2 || manifest.totalQuestions !== 8) unavailable();
  if (!Array.isArray(manifest.files) || manifest.files.length !== 2) unavailable();
  for (let index = 0; index < QUESTION_FILES.length; index += 1) {
    const entry = manifest.files[index];
    if (!isRecord(entry) || entry.file !== QUESTION_FILES[index] || entry.problems !== 1 || entry.questions !== 4) unavailable();
  }
  return manifest;
}

function canonicalQuestions(packValues: readonly unknown[]): CanonicalQuestionSnapshot[] {
  const questions: CanonicalQuestionSnapshot[] = [];
  for (let fileIndex = 0; fileIndex < packValues.length; fileIndex += 1) {
    const pack = packValues[fileIndex];
    if (!isRecord(pack) || !Array.isArray(pack.problems) || pack.problems.length !== 1) unavailable();
    const problem = pack.problems[0];
    if (!isRecord(problem)) unavailable();
    validateSignOff(problem);
    if (problem.skillType !== "LISTENING" || !Array.isArray(problem.questions) || problem.questions.length !== 4) unavailable();

    for (const question of problem.questions) {
      if (!isRecord(question)) unavailable();
      validateSignOff(question);
      const expectedType = fileIndex === 0 ? "LISTENING_MCQ" : "LISTENING_SHORT_ANSWER";
      if (question.type !== expectedType || question.skillType !== "LISTENING") unavailable();
      const metadata = isRecord(question.metadata) ? question.metadata : unavailable();
      const listening = isRecord(metadata.listening) ? metadata.listening : unavailable();
      const audio = isRecord(listening.audio) ? listening.audio : unavailable();
      questions.push({
        questionId: readQuestionId(problem, question),
        problemSlug: readString(problem.slug),
        orderIndex: questions.length,
        type: expectedType,
        assetRef: readString(audio.assetRef),
        questionHash: sha256(stableCanonicalJson(question)),
      });
    }
  }

  if (questions.length !== EXPECTED_QUESTION_IDS.length || questions.some((question, index) => question.questionId !== EXPECTED_QUESTION_IDS[index])) unavailable();
  return questions;
}

async function readJson(rootDir: string, fileName: string): Promise<unknown> {
  const filePath = path.join(rootDir, ...PACK_DIRECTORY, fileName);
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as unknown;
  } catch {
    return unavailable();
  }
}

function normalizeGitCommitSha(value: unknown): string {
  return typeof value === "string" && SHA_1_PATTERN.test(value) ? value.toLowerCase() : unavailable();
}

async function resolveGitCommitSha(rootDir: string, option: string | undefined): Promise<string> {
  if (option !== undefined) return normalizeGitCommitSha(option);
  if (process.env.VERCEL_GIT_COMMIT_SHA !== undefined) return normalizeGitCommitSha(process.env.VERCEL_GIT_COMMIT_SHA);
  try {
    const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], { cwd: rootDir });
    return normalizeGitCommitSha(stdout.trim());
  } catch {
    return unavailable();
  }
}

export async function readCanonicalListeningSnapshot(options: { rootDir?: string; gitCommitSha?: string } = {}): Promise<CanonicalListeningSnapshot> {
  const rootDir = options.rootDir ?? process.cwd();
  const gitCommitSha = await resolveGitCommitSha(rootDir, options.gitCommitSha);
  const manifest = validateManifest(await readJson(rootDir, MANIFEST_FILE));
  const packValues = await Promise.all(QUESTION_FILES.map((fileName) => readJson(rootDir, fileName)));
  const questions = canonicalQuestions(packValues);
  const packHash = sha256(stableCanonicalJson({
    contractVersion: 1,
    packId: PACK_ID,
    manifest,
    files: {
      [QUESTION_FILES[0]]: packValues[0],
      [QUESTION_FILES[1]]: packValues[1],
    },
  }));

  return { contractVersion: 1, packId: PACK_ID, gitCommitSha, packHash, questions };
}
