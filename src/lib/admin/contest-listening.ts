type ContestListeningFormValues = {
  assetRef: string;
  availability: string;
  mimeType: string;
  byteLength: string;
  durationMs: string;
  transcriptText: string;
  transcriptLanguageTag: string;
  transcriptPolicy: string;
  attributionText: string;
  rightsClassification: string;
  evidenceRef: string;
  partLabel: string;
  unavailableBehavior: string;
};

const EMPTY_FORM_VALUES: ContestListeningFormValues = {
  assetRef: "",
  availability: "",
  mimeType: "",
  byteLength: "",
  durationMs: "",
  transcriptText: "",
  transcriptLanguageTag: "",
  transcriptPolicy: "",
  attributionText: "",
  rightsClassification: "",
  evidenceRef: "",
  partLabel: "",
  unavailableBehavior: "",
};

const INLINE_CONTROLS = /[\x00-\x1F\x7F-\x9F]/;
const TRANSCRIPT_CONTROLS = /[\x00-\x09\x0B-\x1F\x7F-\x9F]/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function ownDataValue(value: unknown, key: string): unknown {
  if (!isRecord(value) && !Array.isArray(value)) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, "value")
    ? descriptor.value
    : undefined;
}

function boundedString(value: unknown, maximum: number, allowNewlines = false): string {
  if (typeof value !== "string") return "";
  const normalized = allowNewlines
    ? value.replace(/\r\n?/g, "\n").trim()
    : value.trim();
  const forbidden = allowNewlines ? TRANSCRIPT_CONTROLS : INLINE_CONTROLS;
  return normalized.length > 0 && normalized.length <= maximum && !forbidden.test(normalized)
    ? normalized
    : "";
}

function formString(formData: FormData, key: string, maximum: number, allowNewlines = false) {
  return boundedString(formData.get(key), maximum, allowNewlines);
}

function boundedInteger(value: unknown, minimum: number, maximum: number): number | null {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)$/.test(value.trim())) return null;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : null;
}

function projectedInteger(value: unknown, minimum: number, maximum: number): string {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum && value <= maximum
    ? String(value)
    : "";
}

function assignString(target: Record<string, unknown>, key: string, value: string) {
  if (value) target[key] = value;
}

function assignRecord(target: Record<string, unknown>, key: string, value: Record<string, unknown>) {
  if (Object.keys(value).length > 0) target[key] = value;
}

export function parseContestListeningMetadataFormData(formData: FormData): unknown {
  const listening: Record<string, unknown> = { version: 1 };
  const audio: Record<string, unknown> = {};
  const transcript: Record<string, unknown> = {};
  const attribution: Record<string, unknown> = {};
  const rights: Record<string, unknown> = {};

  assignString(audio, "assetRef", formString(formData, "assetRef", 240));
  assignString(audio, "availability", formString(formData, "availability", 24));
  assignString(audio, "mimeType", formString(formData, "mimeType", 80));
  const byteLength = boundedInteger(formData.get("byteLength"), 1, 15_728_640);
  if (byteLength !== null) audio.byteLength = byteLength;
  const durationMs = boundedInteger(formData.get("durationMs"), 5_000, 900_000);
  if (durationMs !== null) audio.durationMs = durationMs;

  assignString(transcript, "text", formString(formData, "transcriptText", 20_000, true));
  assignString(transcript, "languageTag", formString(formData, "transcriptLanguageTag", 35));
  assignString(transcript, "availabilityPolicy", formString(formData, "transcriptPolicy", 40));
  assignString(attribution, "displayText", formString(formData, "attributionText", 240));
  assignString(rights, "classification", formString(formData, "rightsClassification", 40));
  assignString(rights, "evidenceRef", formString(formData, "evidenceRef", 200));
  assignString(listening, "partLabel", formString(formData, "partLabel", 80));
  assignString(listening, "unavailableBehavior", formString(formData, "unavailableBehavior", 40));

  assignRecord(listening, "audio", audio);
  assignRecord(listening, "transcript", transcript);
  assignRecord(listening, "attribution", attribution);
  assignRecord(listening, "rights", rights);
  return { listening };
}

export function getContestListeningFormValues(metadata: unknown): ContestListeningFormValues {
  const listening = ownDataValue(metadata, "listening");
  if (!isRecord(metadata) || !isRecord(listening)) return { ...EMPTY_FORM_VALUES };

  const audio = ownDataValue(listening, "audio");
  const transcript = ownDataValue(listening, "transcript");
  const attribution = ownDataValue(listening, "attribution");
  const rights = ownDataValue(listening, "rights");

  return {
    assetRef: boundedString(ownDataValue(audio, "assetRef"), 240),
    availability: boundedString(ownDataValue(audio, "availability"), 24),
    mimeType: boundedString(ownDataValue(audio, "mimeType"), 80),
    byteLength: projectedInteger(ownDataValue(audio, "byteLength"), 1, 15_728_640),
    durationMs: projectedInteger(ownDataValue(audio, "durationMs"), 5_000, 900_000),
    transcriptText: boundedString(ownDataValue(transcript, "text"), 20_000, true),
    transcriptLanguageTag: boundedString(ownDataValue(transcript, "languageTag"), 35),
    transcriptPolicy: boundedString(ownDataValue(transcript, "availabilityPolicy"), 40),
    attributionText: boundedString(ownDataValue(attribution, "displayText"), 240),
    rightsClassification: boundedString(ownDataValue(rights, "classification"), 40),
    evidenceRef: boundedString(ownDataValue(rights, "evidenceRef"), 200),
    partLabel: boundedString(ownDataValue(listening, "partLabel"), 80),
    unavailableBehavior: boundedString(ownDataValue(listening, "unavailableBehavior"), 40),
  };
}
