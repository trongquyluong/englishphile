import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TextDecoder } from "node:util";
import { parseFile } from "music-metadata";

import { parseListeningRightsEvidence, type ListeningRightsEvidenceRecord } from "../src/lib/content-packs/listening-rights-evidence";
import { validateListeningMetadata } from "../src/lib/questions/listening-contract";

export type VerifiedListeningAsset = {
  repositoryPath: string;
  byteLength: number;
  durationMs: number;
  sha256: string;
};

const PACK_DIRECTORY = "content-packs/phase2-listening-pilot-001";
const EVIDENCE_FILE = `${PACK_DIRECTORY}/rights-evidence.json`;
const QUESTION_FILES = [
  `${PACK_DIRECTORY}/01-listening-mcq.json`,
  `${PACK_DIRECTORY}/02-listening-short-answer.json`,
] as const;
const APPROVED_EVIDENCE_IDS = new Set([
  "phase2-listening-pilot-001:voa-asset-01",
  "phase2-listening-pilot-001:voa-asset-02",
]);

function invalid(): never {
  throw new Error("Dữ liệu xác minh Listening không hợp lệ.");
}

function own(value: unknown, key: string): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
}

function sha256(value: Buffer | string) {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizeOfficialTranscript(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, "\n\n")
    .replace(/\n+$/, "") + "\n";
}

function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    return invalid();
  }
}

type QuestionListeningReference = {
  evidenceRef: string;
  assetRef: string;
  transcript: string;
  mimeType: string;
  byteLength: number;
  durationMs: number;
  attributionText: string;
  descriptorFingerprint: string;
};

function questionReferences(value: unknown): QuestionListeningReference[] {
  const problems = own(value, "problems");
  if (!Array.isArray(problems)) invalid();
  const references: QuestionListeningReference[] = [];
  for (const problem of problems) {
    const questions = own(problem, "questions");
    if (!Array.isArray(questions)) invalid();
    for (const question of questions) {
      const type = own(question, "type");
      if (type !== "LISTENING_MCQ" && type !== "LISTENING_SHORT_ANSWER") invalid();
      const metadata = own(question, "metadata");
      if (validateListeningMetadata(metadata).length > 0) invalid();
      const listening = own(metadata, "listening");
      const audio = own(listening, "audio");
      const transcript = own(listening, "transcript");
      const attribution = own(listening, "attribution");
      const rights = own(listening, "rights");
      const version = own(listening, "version");
      const rawPartLabel = own(listening, "partLabel");
      const evidenceRef = own(rights, "evidenceRef");
      const classification = own(rights, "classification");
      const assetRef = own(audio, "assetRef");
      const availability = own(audio, "availability");
      const mimeType = own(audio, "mimeType");
      const byteLength = own(audio, "byteLength");
      const durationMs = own(audio, "durationMs");
      const text = own(transcript, "text");
      const languageTag = own(transcript, "languageTag");
      const availabilityPolicy = own(transcript, "availabilityPolicy");
      const rawAttributionText = own(attribution, "displayText");
      const unavailableBehavior = own(listening, "unavailableBehavior");
      if (
        version !== 1 ||
        (rawPartLabel !== undefined && typeof rawPartLabel !== "string") ||
        typeof evidenceRef !== "string" ||
        !APPROVED_EVIDENCE_IDS.has(evidenceRef) ||
        classification !== "PUBLIC_DOMAIN" ||
        typeof assetRef !== "string" ||
        availability !== "AVAILABLE" ||
        typeof mimeType !== "string" ||
        typeof byteLength !== "number" ||
        typeof durationMs !== "number" ||
        typeof text !== "string" ||
        typeof languageTag !== "string" ||
        availabilityPolicy !== "AFTER_SUBMISSION" ||
        typeof rawAttributionText !== "string" ||
        unavailableBehavior !== "BLOCK_PROBLEM"
      ) invalid();
      const partLabel = rawPartLabel === undefined ? null : rawPartLabel.trim();
      const attributionText = rawAttributionText.trim();
      references.push({
        evidenceRef,
        assetRef,
        transcript: text,
        mimeType,
        byteLength,
        durationMs,
        attributionText,
        descriptorFingerprint: JSON.stringify([
          version,
          partLabel,
          assetRef,
          availability,
          mimeType,
          byteLength,
          durationMs,
          text,
          languageTag,
          availabilityPolicy,
          attributionText,
          classification,
          evidenceRef,
          unavailableBehavior,
        ]),
      });
    }
  }
  return references;
}

function containedPath(rootDir: string, repositoryPath: string) {
  const root = path.resolve(rootDir);
  const asset = path.resolve(root, repositoryPath);
  if (!asset.startsWith(`${root}${path.sep}`)) invalid();
  return asset;
}

async function assertPhysicalContainment(rootDir: string, file: string) {
  try {
    const root = await realpath(path.resolve(rootDir));
    const target = await realpath(file);
    if (!target.startsWith(`${root}${path.sep}`)) invalid();
  } catch {
    return invalid();
  }
}

function expectedAssetRef(record: ListeningRightsEvidenceRecord) {
  if (!record.media.repositoryPath.startsWith("public/")) invalid();
  return `/${record.media.repositoryPath.slice("public/".length)}`;
}

async function readRequired(rootDir: string, relativePath: string) {
  const file = containedPath(rootDir, relativePath);
  if (!existsSync(file)) invalid();
  try {
    return await readFile(file, "utf8");
  } catch {
    return invalid();
  }
}

async function readTranscriptArtifact(rootDir: string, record: ListeningRightsEvidenceRecord) {
  const file = containedPath(rootDir, record.transcript.artifactPath);
  await assertPhysicalContainment(rootDir, file);
  let bytes: Buffer;
  try {
    bytes = await readFile(file);
  } catch {
    return invalid();
  }
  if (bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) || bytes.includes(0)) invalid();
  let transcript: string;
  try {
    transcript = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return invalid();
  }
  if (normalizeOfficialTranscript(transcript) !== transcript || sha256(bytes) !== record.transcript.sha256) invalid();
  return transcript;
}

export async function verifyListeningMedia(rootDir: string): Promise<VerifiedListeningAsset[]> {
  const evidence = parseListeningRightsEvidence(parseJson(await readRequired(rootDir, EVIDENCE_FILE)));
  if (evidence.records.some((record) => !APPROVED_EVIDENCE_IDS.has(record.id))) invalid();
  const references = (await Promise.all(QUESTION_FILES.map(async (file) => questionReferences(parseJson(await readRequired(rootDir, file)))))).flat();
  const recordsById = new Map(evidence.records.map((record) => [record.id, record]));
  const transcriptsById = new Map<string, string>();
  for (const record of evidence.records) {
    transcriptsById.set(record.id, await readTranscriptArtifact(rootDir, record));
  }
  const referencedIds = new Set<string>();
  const descriptorFingerprintsById = new Map<string, string>();

  for (const reference of references) {
    const record = recordsById.get(reference.evidenceRef);
    const artifact = transcriptsById.get(reference.evidenceRef);
    const priorFingerprint = descriptorFingerprintsById.get(reference.evidenceRef);
    if (
      !record ||
      artifact === undefined ||
      reference.assetRef !== expectedAssetRef(record) ||
      reference.mimeType !== record.media.mimeType ||
      reference.byteLength !== record.media.byteLength ||
      reference.durationMs !== record.media.durationMs ||
      reference.attributionText !== record.creditText ||
      normalizeOfficialTranscript(reference.transcript) !== artifact ||
      (priorFingerprint !== undefined && priorFingerprint !== reference.descriptorFingerprint)
    ) invalid();
    descriptorFingerprintsById.set(reference.evidenceRef, reference.descriptorFingerprint);
    referencedIds.add(record.id);
  }
  if (referencedIds.size !== evidence.records.length) invalid();

  const verified: VerifiedListeningAsset[] = [];
  for (const record of evidence.records) {
    const file = containedPath(rootDir, record.media.repositoryPath);
    await assertPhysicalContainment(rootDir, file);
    let bytes: Buffer;
    try {
      bytes = await readFile(file);
    } catch {
      return invalid();
    }
    if (bytes.byteLength !== record.media.byteLength || sha256(bytes) !== record.media.sha256 || path.extname(file).toLowerCase() !== ".mp3") invalid();
    let metadata: Awaited<ReturnType<typeof parseFile>>;
    try {
      metadata = await parseFile(file, { duration: true });
    } catch {
      return invalid();
    }
    const durationMs = Math.round((metadata.format.duration ?? Number.NaN) * 1_000);
    if (
      !metadata.format.container?.includes("MPEG") ||
      !metadata.format.codec?.endsWith("Layer 3") ||
      !Number.isSafeInteger(durationMs) ||
      Math.abs(durationMs - record.media.durationMs) > 250
    ) invalid();
    verified.push({ repositoryPath: record.media.repositoryPath, byteLength: bytes.byteLength, durationMs: record.media.durationMs, sha256: record.media.sha256 });
  }
  const mediaDirectory = containedPath(rootDir, "public/media/listening/phase2-listening-pilot-001");
  let mediaFiles: string[];
  try {
    mediaFiles = (await readdir(mediaDirectory, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ".mp3")
      .map((entry) => `public/media/listening/phase2-listening-pilot-001/${entry.name}`);
  } catch {
    return invalid();
  }
  const evidencePaths = new Set(evidence.records.map((record) => record.media.repositoryPath));
  if (mediaFiles.length !== evidencePaths.size || mediaFiles.some((file) => !evidencePaths.has(file))) invalid();
  return verified;
}

async function main() {
  try {
    const assets = await verifyListeningMedia(process.cwd());
    process.stdout.write(`Listening media verification: verified=${assets.length}; status=PASS\n`);
  } catch {
    process.stderr.write("Listening media verification: verified=0; status=FAIL\n");
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
