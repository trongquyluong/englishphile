import type {
  DeliveryCoverageResult,
  DeliveryEnvironment,
  DeliveryRequirementCode,
  EffectiveDeliveryCheck,
  ReviewResult,
} from "@/lib/listening-review/types";

export const DELIVERY_REQUIREMENTS = [
  "ASSET_01", "ASSET_02", "LISTENING_MCQ", "LISTENING_SHORT_ANSWER",
  "FLOW_PRACTICE", "FLOW_DIAGNOSTIC", "FLOW_CONTEST",
  "BROWSER_CHROME", "BROWSER_EDGE", "BROWSER_FIREFOX", "BROWSER_SAFARI",
  "OS_ANDROID", "OS_IOS", "PHYSICAL_ANDROID", "PHYSICAL_IOS",
  "CLOUD_DEVICE", "AT_NVDA_WINDOWS", "AT_VOICEOVER_MACOS_OR_IOS", "AT_TALKBACK_ANDROID",
] as const satisfies readonly DeliveryRequirementCode[];

export class DeliveryCoverageValidationError extends Error {
  constructor() {
    super("Invalid Listening delivery check.");
    this.name = "DeliveryCoverageValidationError";
  }
}

const ASSET_IDS = ["phase2-listening-pilot-001:voa-asset-01", "phase2-listening-pilot-001:voa-asset-02"] as const;
const QUESTION_TYPES = ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] as const;
const FLOWS = ["PRACTICE", "DIAGNOSTIC", "CONTEST"] as const;
const BROWSERS = ["CHROME", "EDGE", "FIREFOX", "SAFARI"] as const;
const OPERATING_SYSTEMS = ["WINDOWS", "MACOS", "ANDROID", "IOS"] as const;
const DEVICE_CLASSES = ["DESKTOP", "PHONE", "TABLET"] as const;
const ENVIRONMENTS = ["PHYSICAL", "CLOUD_DEVICE", "EMULATED"] as const satisfies readonly DeliveryEnvironment[];
const ASSISTIVE_TECHNOLOGIES = ["NONE", "NVDA", "VOICEOVER", "TALKBACK"] as const;
const RESULTS = ["PASS", "NEEDS_CHANGES", "BLOCKED"] as const satisfies readonly ReviewResult[];

function hasMember(values: readonly string[], value: unknown): boolean {
  return typeof value === "string" && values.includes(value);
}

function assertDeliveryCheck(value: unknown): asserts value is EffectiveDeliveryCheck {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new DeliveryCoverageValidationError();
  const record = value as Record<string, unknown>;
  const prototype = Object.getPrototypeOf(record);
  if (prototype !== Object.prototype && prototype !== null) throw new DeliveryCoverageValidationError();
  const fields = [
    ["cellKey", (candidate: unknown) => typeof candidate === "string" && candidate.length > 0],
    ["assetId", (candidate: unknown) => hasMember(ASSET_IDS, candidate)],
    ["questionType", (candidate: unknown) => hasMember(QUESTION_TYPES, candidate)],
    ["flow", (candidate: unknown) => hasMember(FLOWS, candidate)],
    ["browser", (candidate: unknown) => hasMember(BROWSERS, candidate)],
    ["operatingSystem", (candidate: unknown) => hasMember(OPERATING_SYSTEMS, candidate)],
    ["deviceClass", (candidate: unknown) => hasMember(DEVICE_CLASSES, candidate)],
    ["environment", (candidate: unknown) => hasMember(ENVIRONMENTS, candidate)],
    ["assistiveTechnology", (candidate: unknown) => hasMember(ASSISTIVE_TECHNOLOGIES, candidate)],
    ["result", (candidate: unknown) => hasMember(RESULTS, candidate)],
    ["stale", (candidate: unknown) => typeof candidate === "boolean"],
  ] as const;
  for (const [field, isValid] of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(record, field);
    if (!descriptor || !("value" in descriptor) || !isValid(descriptor.value)) throw new DeliveryCoverageValidationError();
  }
}

function isEffectivePass(check: EffectiveDeliveryCheck): boolean {
  return check.result === "PASS" && !check.stale;
}

const REQUIREMENT_PREDICATES: Readonly<Record<DeliveryRequirementCode, (check: EffectiveDeliveryCheck) => boolean>> = {
  ASSET_01: (check) => check.assetId === "phase2-listening-pilot-001:voa-asset-01",
  ASSET_02: (check) => check.assetId === "phase2-listening-pilot-001:voa-asset-02",
  LISTENING_MCQ: (check) => check.questionType === "LISTENING_MCQ",
  LISTENING_SHORT_ANSWER: (check) => check.questionType === "LISTENING_SHORT_ANSWER",
  FLOW_PRACTICE: (check) => check.flow === "PRACTICE",
  FLOW_DIAGNOSTIC: (check) => check.flow === "DIAGNOSTIC",
  FLOW_CONTEST: (check) => check.flow === "CONTEST",
  BROWSER_CHROME: (check) => check.browser === "CHROME",
  BROWSER_EDGE: (check) => check.browser === "EDGE",
  BROWSER_FIREFOX: (check) => check.browser === "FIREFOX",
  BROWSER_SAFARI: (check) => check.browser === "SAFARI",
  OS_ANDROID: (check) => check.operatingSystem === "ANDROID",
  OS_IOS: (check) => check.operatingSystem === "IOS",
  PHYSICAL_ANDROID: (check) => check.environment === "PHYSICAL" && check.operatingSystem === "ANDROID",
  PHYSICAL_IOS: (check) => check.environment === "PHYSICAL" && check.operatingSystem === "IOS",
  CLOUD_DEVICE: (check) => check.environment === "CLOUD_DEVICE",
  AT_NVDA_WINDOWS: (check) => check.assistiveTechnology === "NVDA" && check.operatingSystem === "WINDOWS",
  AT_VOICEOVER_MACOS_OR_IOS: (check) => check.assistiveTechnology === "VOICEOVER" && (check.operatingSystem === "MACOS" || check.operatingSystem === "IOS"),
  AT_TALKBACK_ANDROID: (check) => check.assistiveTechnology === "TALKBACK" && check.operatingSystem === "ANDROID",
};

export function evaluateDeliveryCoverage(checks: readonly EffectiveDeliveryCheck[]): DeliveryCoverageResult {
  for (const check of checks) assertDeliveryCheck(check);
  const effectiveChecks = checks.filter(isEffectivePass);
  const satisfied = DELIVERY_REQUIREMENTS.filter((requirement) => effectiveChecks.some(REQUIREMENT_PREDICATES[requirement]));
  const satisfiedSet = new Set<DeliveryRequirementCode>(satisfied);
  const missing = DELIVERY_REQUIREMENTS.filter((requirement) => !satisfiedSet.has(requirement));
  return { complete: missing.length === 0, missing, satisfied };
}
