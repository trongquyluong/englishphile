export type ListeningRightsEvidenceRecord = {
  id: string;
  sourcePageUrl: string;
  sourceAudioUrl: string;
  reusePolicyUrl: "https://learningenglish.voanews.com/p/6861.html";
  termsUrl: "https://learningenglish.voanews.com/p/6021.html";
  checkedAt: string;
  creditText: string;
  thirdPartyAssessment: { status: "CLEAR"; notes: string };
  media: {
    repositoryPath: string;
    mimeType: "audio/mpeg";
    byteLength: number;
    durationMs: number;
    sha256: string;
  };
  transcript: {
    source: "OFFICIAL_VOA";
    normalization: "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF";
    artifactPath: string;
    sha256: string;
    listenCheck: "VERIFIED_FULL_AUDIO";
    discrepancies: string[];
  };
};

const REUSE_POLICY_URL = "https://learningenglish.voanews.com/p/6861.html" as const;
const TERMS_URL = "https://learningenglish.voanews.com/p/6021.html" as const;
const NORMALIZATION = "CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF" as const;
const PILOT_MEDIA_ROOT = "public/media/listening/phase2-listening-pilot-001/";
const PILOT_TRANSCRIPT_ROOT = "content-packs/phase2-listening-pilot-001/evidence/transcripts/";
const SHA256 = /^[a-f0-9]{64}$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FORBIDDEN_CONTROLS = /[\x00-\x1F\x7F-\x9F]/;
const THIRD_PARTY_AMBIGUITY = /\b(?:AP|Reuters|AFP)\b/i;
const APPROVED_SOURCE_PAIRS: Readonly<Record<string, readonly [string, string]>> = {
  "phase2-listening-pilot-001:voa-asset-01": [
    "https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html",
    "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1",
  ],
  "phase2-listening-pilot-001:voa-asset-02": [
    "https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html",
    "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1",
  ],
};

function invalid(): never {
  throw new Error("Dữ liệu bằng chứng quyền Listening không hợp lệ.");
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactOwnFields(value: unknown, fields: readonly string[]): value is object {
  if (!isObject(value)) return false;
  const keys = Reflect.ownKeys(value);
  return keys.length === fields.length && keys.every((key) => typeof key === "string" && fields.includes(key));
}

function own(value: object, field: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, field);
  return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
}

function ownArrayValues(value: unknown): unknown[] | null {
  if (!Array.isArray(value)) return null;
  const values: unknown[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (!descriptor || !Object.hasOwn(descriptor, "value")) return null;
    values.push(descriptor.value);
  }
  return values;
}

function text(value: unknown, maxLength = 500): string | null {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength && !FORBIDDEN_CONTROLS.test(value)
    ? value
    : null;
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2_000 || FORBIDDEN_CONTROLS.test(value)) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.username === "" && parsed.password === "" ? value : null;
  } catch {
    return null;
  }
}

function hash(value: unknown): string | null {
  return typeof value === "string" && SHA256.test(value) ? value : null;
}

function safeInteger(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
}

function exactDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1] ? value : null;
}

function parseRecord(value: unknown): ListeningRightsEvidenceRecord {
  const fields = ["id", "sourcePageUrl", "sourceAudioUrl", "reusePolicyUrl", "termsUrl", "checkedAt", "creditText", "thirdPartyAssessment", "media", "transcript"] as const;
  if (!hasExactOwnFields(value, fields)) invalid();
  const id = text(own(value, "id"));
  const sourcePageUrl = httpsUrl(own(value, "sourcePageUrl"));
  const sourceAudioUrl = httpsUrl(own(value, "sourceAudioUrl"));
  const checkedAt = exactDate(own(value, "checkedAt"));
  const creditText = text(own(value, "creditText"), 240);
  if (!id || !ID.test(id) || !sourcePageUrl || !sourceAudioUrl || own(value, "reusePolicyUrl") !== REUSE_POLICY_URL || own(value, "termsUrl") !== TERMS_URL || !checkedAt || !creditText) invalid();
  const approvedPair = APPROVED_SOURCE_PAIRS[id];
  if (approvedPair && (sourcePageUrl !== approvedPair[0] || sourceAudioUrl !== approvedPair[1])) invalid();

  const assessment = own(value, "thirdPartyAssessment");
  if (!hasExactOwnFields(assessment, ["status", "notes"])) invalid();
  const assessmentNotes = text(own(assessment, "notes"), 2_000);
  if (own(assessment, "status") !== "CLEAR" || !assessmentNotes || THIRD_PARTY_AMBIGUITY.test(assessmentNotes)) invalid();

  const media = own(value, "media");
  if (!hasExactOwnFields(media, ["repositoryPath", "mimeType", "byteLength", "durationMs", "sha256"])) invalid();
  const repositoryPath = own(media, "repositoryPath");
  const byteLength = safeInteger(own(media, "byteLength"), 1, 15_728_640);
  const durationMs = safeInteger(own(media, "durationMs"), 5_000, 900_000);
  const mediaHash = hash(own(media, "sha256"));
  if (typeof repositoryPath !== "string" || !repositoryPath.startsWith(PILOT_MEDIA_ROOT) || !/^public\/media\/listening\/phase2-listening-pilot-001\/[a-z0-9][a-z0-9_-]*-v[1-9]\d*\.mp3$/.test(repositoryPath) || own(media, "mimeType") !== "audio/mpeg" || byteLength === null || durationMs === null || !mediaHash) invalid();

  const transcript = own(value, "transcript");
  if (!hasExactOwnFields(transcript, ["source", "normalization", "artifactPath", "sha256", "listenCheck", "discrepancies"])) invalid();
  const artifactPath = own(transcript, "artifactPath");
  const transcriptHash = hash(own(transcript, "sha256"));
  const discrepancies = own(transcript, "discrepancies");
  const discrepancyValues = ownArrayValues(discrepancies);
  if (typeof artifactPath !== "string" || !artifactPath.startsWith(PILOT_TRANSCRIPT_ROOT) || !/^content-packs\/phase2-listening-pilot-001\/evidence\/transcripts\/[a-z0-9][a-z0-9_-]*-v[1-9]\d*\.transcript\.txt$/.test(artifactPath) || own(transcript, "source") !== "OFFICIAL_VOA" || own(transcript, "normalization") !== NORMALIZATION || own(transcript, "listenCheck") !== "VERIFIED_FULL_AUDIO" || !transcriptHash || !discrepancyValues || !discrepancyValues.every((item) => text(item, 500) !== null)) invalid();
  const safeDiscrepancies = discrepancyValues as string[];

  return {
    id,
    sourcePageUrl,
    sourceAudioUrl,
    reusePolicyUrl: REUSE_POLICY_URL,
    termsUrl: TERMS_URL,
    checkedAt,
    creditText,
    thirdPartyAssessment: { status: "CLEAR", notes: assessmentNotes },
    media: { repositoryPath, mimeType: "audio/mpeg", byteLength, durationMs, sha256: mediaHash },
    transcript: { source: "OFFICIAL_VOA", normalization: NORMALIZATION, artifactPath, sha256: transcriptHash, listenCheck: "VERIFIED_FULL_AUDIO", discrepancies: [...safeDiscrepancies] },
  };
}

export function parseListeningRightsEvidence(value: unknown): { version: 1; records: ListeningRightsEvidenceRecord[] } {
  if (!hasExactOwnFields(value, ["version", "records"]) || own(value, "version") !== 1) invalid();
  const records = own(value, "records");
  const recordValues = ownArrayValues(records);
  if (!recordValues) invalid();
  const parsed = recordValues.map(parseRecord);
  const ids = new Set<string>();
  const paths = new Set<string>();
  const transcriptPaths = new Set<string>();
  for (const record of parsed) {
    if (ids.has(record.id) || paths.has(record.media.repositoryPath) || transcriptPaths.has(record.transcript.artifactPath)) invalid();
    ids.add(record.id);
    paths.add(record.media.repositoryPath);
    transcriptPaths.add(record.transcript.artifactPath);
  }
  return { version: 1, records: parsed };
}
