import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { projectListeningPresentation } from "@/lib/questions/listening-contract";
import type { CanonicalListeningSnapshot, CanonicalQuestionSnapshot } from "@/lib/listening-review/types";
import type {
  ListeningCreateDiagnostics,
  SnapshotShaCandidateDiagnostic,
} from "@/lib/listening-review/create-diagnostics";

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

export type CanonicalReviewAnswerDto =
  | { kind: "MCQ"; correctOptionId: string }
  | { kind: "SHORT_ANSWER"; acceptedAnswers: readonly string[] };

export type CanonicalReviewQuestionDto = {
  questionId: string;
  questionHash: string;
  type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  assetRef: string;
  prompt: string;
  transcript: string;
  explanation: string;
  options: readonly { id: string; text: string }[];
  answer: CanonicalReviewAnswerDto;
};

/**
 * Server-only canonical source for the admin review desk. It is intentionally
 * derived beside the snapshot so a page can never compare one parse and show
 * private review material from another.
 */
export type CanonicalReviewSourceDto = {
  snapshot: CanonicalListeningSnapshot;
  questions: readonly CanonicalReviewQuestionDto[];
};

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
  if (manifest.totalIndividualFiles !== 2 || manifest.totalProblems !== 2
    || typeof manifest.totalQuestions !== "number" || !Number.isInteger(manifest.totalQuestions) || manifest.totalQuestions < 1) unavailable();
  if (!Array.isArray(manifest.files) || manifest.files.length !== 2) unavailable();
  for (let index = 0; index < QUESTION_FILES.length; index += 1) {
    const entry = manifest.files[index];
    if (!isRecord(entry) || entry.file !== QUESTION_FILES[index] || entry.problems !== 1
      || typeof entry.questions !== "number" || !Number.isInteger(entry.questions) || entry.questions < 1) unavailable();
  }
  return manifest;
}

function assertManifestMatchesSource(manifest: Record<string, unknown>, fileQuestionCounts: readonly number[]): void {
  const files = manifest.files;
  if (!Array.isArray(files) || manifest.totalQuestions !== fileQuestionCounts.reduce((total, count) => total + count, 0)) unavailable();
  for (let index = 0; index < fileQuestionCounts.length; index += 1) {
    if (!isRecord(files[index]) || files[index].questions !== fileQuestionCounts[index]) unavailable();
  }
}

function assertExpectedPilotSnapshot(snapshot: CanonicalListeningSnapshot): void {
  if (snapshot.questions.length !== EXPECTED_QUESTION_IDS.length
    || snapshot.questions.some((question, index) => question.questionId !== EXPECTED_QUESTION_IDS[index])) unavailable();
}

function readOptions(
  question: Record<string, unknown>,
  type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER",
): readonly { id: string; text: string }[] {
  if (type === "LISTENING_SHORT_ANSWER" && (question.options === null || question.options === undefined)) return Object.freeze([]);
  if (!Array.isArray(question.options) || question.options.length < 3 || question.options.length > 8) unavailable();
  const seen = new Set<string>();
  return question.options.map((option) => {
    if (!isRecord(option)) unavailable();
    const id = readString(option.id);
    const text = readString(option.text);
    if (seen.has(id)) unavailable();
    seen.add(id);
    return Object.freeze({ id, text });
  });
}

function readReviewAnswer(question: Record<string, unknown>, type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER"): CanonicalReviewAnswerDto {
  const answer = isRecord(question.answer) ? question.answer : unavailable();
  if (type === "LISTENING_MCQ") {
    return Object.freeze({ kind: "MCQ" as const, correctOptionId: readString(answer.correctOptionId) });
  }
  if (!Array.isArray(answer.acceptedAnswers) || answer.acceptedAnswers.length < 1 || answer.acceptedAnswers.length > 16) unavailable();
  const acceptedAnswers = answer.acceptedAnswers.map(readString);
  if (new Set(acceptedAnswers).size !== acceptedAnswers.length) unavailable();
  return Object.freeze({ kind: "SHORT_ANSWER" as const, acceptedAnswers: Object.freeze(acceptedAnswers) });
}

function readTranscript(question: Record<string, unknown>): string {
  const metadata = isRecord(question.metadata) ? question.metadata : unavailable();
  const listening = isRecord(metadata.listening) ? metadata.listening : unavailable();
  const transcript = isRecord(listening.transcript) ? listening.transcript : unavailable();
  return readString(transcript.text);
}

function canonicalQuestions(packValues: readonly unknown[]): {
  snapshotQuestions: CanonicalQuestionSnapshot[];
  reviewQuestions: CanonicalReviewQuestionDto[];
  fileQuestionCounts: number[];
} {
  const questions: CanonicalQuestionSnapshot[] = [];
  const reviewQuestions: CanonicalReviewQuestionDto[] = [];
  const fileQuestionCounts: number[] = [];
  for (let fileIndex = 0; fileIndex < packValues.length; fileIndex += 1) {
    const pack = packValues[fileIndex];
    if (!isRecord(pack) || !Array.isArray(pack.problems) || pack.problems.length !== 1) unavailable();
    const problem = pack.problems[0];
    if (!isRecord(problem)) unavailable();
    validateSignOff(problem);
    if (problem.skillType !== "LISTENING" || !Array.isArray(problem.questions) || problem.questions.length < 1 || problem.questions.length > 8) unavailable();
    fileQuestionCounts.push(problem.questions.length);

    for (const question of problem.questions) {
      if (!isRecord(question)) unavailable();
      validateSignOff(question);
      const expectedType = fileIndex === 0 ? "LISTENING_MCQ" : "LISTENING_SHORT_ANSWER";
      if (question.type !== expectedType || question.skillType !== "LISTENING") unavailable();
      const metadata = isRecord(question.metadata) ? question.metadata : unavailable();
      const listening = isRecord(metadata.listening) ? metadata.listening : unavailable();
      const audio = isRecord(listening.audio) ? listening.audio : unavailable();
      const questionId = readQuestionId(problem, question);
      const questionHash = sha256(stableCanonicalJson(question));
      const assetRef = readString(audio.assetRef);
      const options = readOptions(question, expectedType);
      const answer = readReviewAnswer(question, expectedType);
      if (projectListeningPresentation(question.metadata, question.options, expectedType)?.state !== "READY") unavailable();
      questions.push({
        questionId,
        problemSlug: readString(problem.slug),
        orderIndex: questions.length,
        type: expectedType,
        assetRef,
        questionHash,
      });
      reviewQuestions.push(Object.freeze({
        questionId,
        questionHash,
        type: expectedType,
        assetRef,
        prompt: readString(question.prompt),
        transcript: readTranscript(question),
        explanation: readString(question.explanation),
        options: Object.freeze(options),
        answer,
      }));
    }
  }

  if (new Set(questions.map((question) => question.questionId)).size !== questions.length) unavailable();
  return { snapshotQuestions: questions, reviewQuestions, fileQuestionCounts };
}

async function readJson(rootDir: string, fileName: string, diagnostics?: ListeningCreateDiagnostics): Promise<unknown> {
  const filePath = path.join(rootDir, ...PACK_DIRECTORY, fileName);
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8")) as unknown;
  } catch (error) {
    diagnostics?.failure("CANONICAL_PACK_LOOKUP", error);
    return unavailable();
  }
}

function isGitCommitSha(value: unknown): value is string {
  return typeof value === "string" && value.length === 40 && SHA_1_PATTERN.test(value);
}

function normalizeGitCommitSha(value: unknown): string {
  return isGitCommitSha(value) ? value.toLowerCase() : unavailable();
}

type SnapshotShaDiagnostics = Pick<ListeningCreateDiagnostics, "emitSnapshotShaCandidate">;

function emitSnapshotShaCandidate(
  diagnostics: SnapshotShaDiagnostics | undefined,
  entry: SnapshotShaCandidateDiagnostic,
): void {
  diagnostics?.emitSnapshotShaCandidate(entry);
}

function observeStaticCandidate(
  diagnostics: SnapshotShaDiagnostics | undefined,
  source: SnapshotShaCandidateDiagnostic["source"],
  value: unknown,
  decision: "ACCEPTED" | "REJECTED",
  rejectedValidReason: "LOWER_PRECEDENCE" = "LOWER_PRECEDENCE",
): boolean {
  if (value === undefined) {
    emitSnapshotShaCandidate(diagnostics, { source, presence: "ABSENT", decision: "REJECTED", reason: "ABSENT" });
    return false;
  }
  if (!isGitCommitSha(value)) {
    emitSnapshotShaCandidate(diagnostics, {
      source, presence: "PRESENT", format: "INVALID_FORMAT", decision: "REJECTED", reason: "INVALID_FORMAT",
    });
    return false;
  }
  emitSnapshotShaCandidate(diagnostics, {
    source,
    presence: "PRESENT",
    format: "VALID_FORMAT",
    decision,
    ...(decision === "REJECTED" ? { reason: rejectedValidReason } : {}),
  });
  return true;
}

async function resolveGitCommitSha(
  rootDir: string,
  option: string | undefined,
  diagnostics?: SnapshotShaDiagnostics,
): Promise<string> {
  if (option !== undefined) {
    const valid = observeStaticCandidate(diagnostics, "EXPLICIT_OPTION", option, isGitCommitSha(option) ? "ACCEPTED" : "REJECTED");
    return valid ? normalizeGitCommitSha(option) : unavailable();
  }
  const platformSha = process.env.VERCEL_GIT_COMMIT_SHA;
  const deploymentSha = process.env.LISTENING_REVIEW_DEPLOYMENT_GIT_SHA;
  const platformValid = isGitCommitSha(platformSha);
  observeStaticCandidate(diagnostics, "PLATFORM_GIT_SHA", platformSha, platformValid ? "ACCEPTED" : "REJECTED");
  if (platformValid) {
    // Read the lower-precedence deployment value only for its fixed-enum
    // receipt; it cannot affect selection or cause a Git fallback.
    observeStaticCandidate(diagnostics, "DEPLOYMENT_FALLBACK", deploymentSha, "REJECTED");
    return normalizeGitCommitSha(platformSha);
  }
  const deploymentValid = isGitCommitSha(deploymentSha);
  observeStaticCandidate(diagnostics, "DEPLOYMENT_FALLBACK", deploymentSha, deploymentValid ? "ACCEPTED" : "REJECTED");
  if (deploymentValid) {
    return normalizeGitCommitSha(deploymentSha);
  }
  if (platformSha !== undefined) return normalizeGitCommitSha(platformSha);
  if (deploymentSha !== undefined) return normalizeGitCommitSha(deploymentSha);
  try {
    const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], { cwd: rootDir });
    const localSha = stdout.trim();
    const localValid = isGitCommitSha(localSha);
    emitSnapshotShaCandidate(diagnostics, localValid
      ? { source: "LOCAL_GIT", presence: "PRESENT", format: "VALID_FORMAT", decision: "ACCEPTED" }
      : { source: "LOCAL_GIT", presence: "PRESENT", format: "INVALID_FORMAT", decision: "REJECTED", reason: "INVALID_FORMAT" });
    return localValid ? normalizeGitCommitSha(localSha) : unavailable();
  } catch {
    emitSnapshotShaCandidate(diagnostics, { source: "LOCAL_GIT", presence: "ABSENT", decision: "REJECTED", reason: "GIT_UNAVAILABLE" });
    return unavailable();
  }
}

/** Temporary read-only provenance probe for the authenticated admin diagnostic. */
export async function diagnoseCanonicalListeningSnapshotProvenance(
  options: { rootDir?: string; gitCommitSha?: string; diagnostics: SnapshotShaDiagnostics },
): Promise<void> {
  await resolveGitCommitSha(options.rootDir ?? process.cwd(), options.gitCommitSha, options.diagnostics);
}

export async function readCanonicalListeningReviewSource(
  options: { rootDir?: string; gitCommitSha?: string; diagnostics?: ListeningCreateDiagnostics } = {},
): Promise<{ snapshot: CanonicalListeningSnapshot; reviewDto: CanonicalReviewSourceDto }> {
  const rootDir = options.rootDir ?? process.cwd();
  const diagnostics = options.diagnostics;
  const resolveSha = () => resolveGitCommitSha(rootDir, options.gitCommitSha, diagnostics);
  const gitCommitSha = await (diagnostics ? diagnostics.run("SNAPSHOT_SHA", resolveSha) : resolveSha());
  const lookup = async () => ({
    manifest: validateManifest(await readJson(rootDir, MANIFEST_FILE, diagnostics)),
    packValues: await Promise.all(QUESTION_FILES.map((fileName) => readJson(rootDir, fileName, diagnostics))),
  });
  const { manifest, packValues } = await (diagnostics ? diagnostics.run("CANONICAL_PACK_LOOKUP", lookup) : lookup());
  const validateQuestions = async () => {
    const parsed = canonicalQuestions(packValues);
    assertManifestMatchesSource(manifest, parsed.fileQuestionCounts);
    return parsed;
  };
  const { snapshotQuestions, reviewQuestions } = await (diagnostics ? diagnostics.run("EIGHT_QUESTION_VALIDATION", validateQuestions) : validateQuestions());
  const packHash = sha256(stableCanonicalJson({
    contractVersion: 1,
    packId: PACK_ID,
    manifest,
    files: {
      [QUESTION_FILES[0]]: packValues[0],
      [QUESTION_FILES[1]]: packValues[1],
    },
  }));

  const snapshot = Object.freeze({
    contractVersion: 1 as const,
    packId: PACK_ID,
    gitCommitSha,
    packHash,
    questions: Object.freeze(snapshotQuestions),
  });
  return {
    snapshot,
    reviewDto: Object.freeze({ snapshot, questions: Object.freeze(reviewQuestions) }),
  };
}

export async function readCanonicalListeningSnapshot(options: { rootDir?: string; gitCommitSha?: string; diagnostics?: ListeningCreateDiagnostics } = {}): Promise<CanonicalListeningSnapshot> {
  const snapshot = (await readCanonicalListeningReviewSource(options)).snapshot;
  const validate = async () => assertExpectedPilotSnapshot(snapshot);
  if (options.diagnostics) await options.diagnostics.run("EIGHT_QUESTION_VALIDATION", validate);
  else await validate();
  return snapshot;
}
