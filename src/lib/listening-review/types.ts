export const REVIEW_ROLES = ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"] as const;
export type ReviewRole = (typeof REVIEW_ROLES)[number];

export const REVIEW_RESULTS = ["PASS", "NEEDS_CHANGES", "BLOCKED"] as const;
export type ReviewResult = (typeof REVIEW_RESULTS)[number];

export const REVIEW_SESSION_STATES = ["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF", "FINALIZED", "VOID"] as const;
export type ReviewSessionState = (typeof REVIEW_SESSION_STATES)[number];

export const DELIVERY_ENVIRONMENTS = ["PHYSICAL", "CLOUD_DEVICE", "EMULATED"] as const;
export type DeliveryEnvironment = (typeof DELIVERY_ENVIRONMENTS)[number];

export const EVIDENCE_KINDS = ["SCREENSHOT", "TEXT_LOG", "STRUCTURED_LOG", "SCREEN_RECORDING"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export type EvidenceMimeType =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "text/plain"
  | "application/json"
  | "video/mp4"
  | "video/webm";

export type EvidenceExtension = "png" | "jpg" | "webp" | "txt" | "json" | "mp4" | "webm";

export type VerifiedEvidenceMetadata = {
  kind: EvidenceKind;
  mimeType: EvidenceMimeType;
  byteLength: number;
  sha256: string;
  extension: EvidenceExtension;
};

export const RETENTION_STATUSES = ["ACTIVE", "PURGED"] as const;
export type RetentionStatus = (typeof RETENTION_STATUSES)[number];

export type ContentChecklistKey =
  | "LINGUISTICALLY_CORRECT"
  | "ANSWER_UNIQUELY_DEFENSIBLE"
  | "DISTRACTORS_OR_VARIANTS_BOUNDED"
  | "EXPLANATION_SUPPORTED_BY_AUDIO"
  | "DIFFICULTY_AND_NATURALNESS_REVIEWED";

export type DeliveryChecklistKey =
  | "USER_INITIATED_NO_AUTOPLAY"
  | "PLAYER_LABEL_ANNOUNCED"
  | "KEYBOARD_OR_TOUCH_OPERABLE"
  | "ANSWER_CONTROLS_AVAILABLE_WHEN_READY"
  | "RUNTIME_FAILURE_FAILS_CLOSED"
  | "TRANSCRIPT_HIDDEN_DURING_ATTEMPT"
  | "POST_SUBMISSION_TRANSCRIPT_BOUNDED"
  | "NO_PRIVATE_DISCLOSURE";

export type ReviewChecklist<K extends string> = Readonly<Partial<Record<K, boolean>>>;

export type LearnerFlow = "PRACTICE" | "DIAGNOSTIC" | "CONTEST";
export type ReviewBrowser = "CHROME" | "EDGE" | "FIREFOX" | "SAFARI";
export type ReviewOperatingSystem = "WINDOWS" | "MACOS" | "ANDROID" | "IOS";
export type ReviewDeviceClass = "DESKTOP" | "PHONE" | "TABLET";
export type AssistiveTechnology = "NONE" | "NVDA" | "VOICEOVER" | "TALKBACK";
export type ListeningAssetId =
  | "phase2-listening-pilot-001:voa-asset-01"
  | "phase2-listening-pilot-001:voa-asset-02";

export type EffectiveDeliveryCheck = {
  cellKey: string;
  assetId: ListeningAssetId;
  questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  flow: LearnerFlow;
  browser: ReviewBrowser;
  operatingSystem: ReviewOperatingSystem;
  deviceClass: ReviewDeviceClass;
  environment: DeliveryEnvironment;
  assistiveTechnology: AssistiveTechnology;
  result: ReviewResult;
  stale: boolean;
};

export type DeliveryRequirementCode =
  | "ASSET_01"
  | "ASSET_02"
  | "LISTENING_MCQ"
  | "LISTENING_SHORT_ANSWER"
  | "FLOW_PRACTICE"
  | "FLOW_DIAGNOSTIC"
  | "FLOW_CONTEST"
  | "BROWSER_CHROME"
  | "BROWSER_EDGE"
  | "BROWSER_FIREFOX"
  | "BROWSER_SAFARI"
  | "OS_ANDROID"
  | "OS_IOS"
  | "PHYSICAL_ANDROID"
  | "PHYSICAL_IOS"
  | "CLOUD_DEVICE"
  | "AT_NVDA_WINDOWS"
  | "AT_VOICEOVER_MACOS_OR_IOS"
  | "AT_TALKBACK_ANDROID";

export type DeliveryCoverageResult = {
  complete: boolean;
  missing: readonly DeliveryRequirementCode[];
  satisfied: readonly DeliveryRequirementCode[];
};

export type CanonicalQuestionSnapshot = {
  questionId: string;
  problemSlug: string;
  orderIndex: number;
  type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  assetRef: string;
  questionHash: string;
};

export type CanonicalListeningSnapshot = {
  contractVersion: 1;
  packId: "phase2-listening-pilot-001";
  gitCommitSha: string;
  packHash: string;
  questions: readonly CanonicalQuestionSnapshot[];
};

export type ReviewEvidenceTarget =
  | { kind: "QUESTION"; questionId: string }
  | { kind: "DELIVERY"; cellKey: string };

export type QuestionReviewRevision = {
  questionId: string;
  questionHash: string;
  revision: number;
  role: "CONTENT_REVIEWER";
  reviewerUserId: string;
  reviewerCode: string;
  result: ReviewResult;
  checklist: ReviewChecklist<ContentChecklistKey>;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: string;
};

export type DeliveryCheckRevision = EffectiveDeliveryCheck & {
  revision: number;
  role: "DELIVERY_REVIEWER";
  reviewerUserId: string;
  reviewerCode: string;
  checklist: ReviewChecklist<DeliveryChecklistKey>;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: string;
};

export type ListeningReviewSession = {
  state: ReviewSessionState;
  version: number;
  snapshot: CanonicalListeningSnapshot;
  assignedContentReviewerUserId: string;
  assignedContentReviewerCode: string;
  assignedDeliveryReviewerUserId: string;
  assignedDeliveryReviewerCode: string;
  questionReviewRevisions: readonly QuestionReviewRevision[];
  deliveryCheckRevisions: readonly DeliveryCheckRevision[];
  finalizedAt: string | null;
};

export type ListeningReviewPolicyError =
  | "SNAPSHOT_STALE"
  | "REVIEWERS_NOT_DISTINCT"
  | "CONTENT_REVIEW_INCOMPLETE"
  | "DELIVERY_COVERAGE_INCOMPLETE"
  | "REQUIRED_EVIDENCE_MISSING"
  | "STATE_TRANSITION_DENIED"
  | "VERSION_CONFLICT";

export type PublicListeningReviewRegistry = {
  schemaVersion: 1;
  packId: "phase2-listening-pilot-001";
  gitCommitSha: string;
  packHash: string;
  finalizedAt: string;
  reviewers: readonly [
    { code: string; role: "CONTENT_REVIEWER" },
    { code: string; role: "DELIVERY_REVIEWER" },
  ];
  questionReviews: readonly {
    questionId: string;
    questionHash: string;
    result: "PASS";
    submittedAt: string;
  }[];
  deliveryCoverage: readonly {
    requirement: DeliveryRequirementCode;
    result: "PASS";
  }[];
};
