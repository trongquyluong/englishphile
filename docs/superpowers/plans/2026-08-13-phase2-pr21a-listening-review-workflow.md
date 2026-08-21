# Phase 2 PR21A Listening Review Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a feature-flagged, admin-only, append-only human-review workflow for the PR20 Listening pilot, using canonical repository hashes, distinct reviewer roles, verified private evidence, representative delivery coverage, and a deterministic non-disclosing registry export.

**Architecture:** Read the one allowlisted repository pack into a deterministic immutable snapshot, then pass all mutations through small pure-policy modules and one PostgreSQL-backed workflow service. Store submitted review revisions and evidence metadata in normalized Prisma models, put binary evidence behind a provider-neutral adapter with Vercel Private Blob as the Preview implementation, and expose only bounded server-derived view models to a three-pane admin desk.

**Tech Stack:** Next.js 16.2 App Router, React 19.2, TypeScript 5, Prisma 6.19/PostgreSQL, Vitest 4.1, Zod 4.4, `@vercel/blob` 2.8.0, Tailwind CSS 4.

## Global Constraints

- Canonical base is `edd163a1bfb141bf743785ceaa21760bcd295ff1`; execute in an isolated worktree created with `superpowers:using-git-worktrees`.
- UI copy is Vietnamese; code, types, database identifiers, environment variables, and filenames are English.
- The only real source pack is `phase2-listening-pilot-001`; no arbitrary pack upload or database-backed canonical content is allowed.
- A canonical snapshot is exactly eight ordered Listening questions. Snapshot equivalence is the exact tuple of pack ID, pack hash, Git SHA, ordered question IDs, and ordered question hashes; seven, nine, duplicate, missing, or reordered questions fail closed.
- PR21A uses synthetic sessions and fake evidence for completion evidence; it performs no real human review and makes no release-ready claim.
- PR21A does not import, publish, seed, deploy, provision Vercel Blob, apply a migration to a real database, or change learner-facing routes/DTOs/playback/scoring/transcripts.
- Every browser-initiated page, API route, server action, upload intent, evidence read, and registry export must call existing content-admin authorization before reading workflow data. The sole provider webhook exception must pass Vercel's callback signature and match a prior authorized opaque upload intent; it cannot submit a review, bind evidence, transition state, or read unrelated workflow data.
- `LISTENING_REVIEW_WORKFLOW_ENABLED` defaults false. Production returns 404 even if the variable is accidentally true; only development and explicitly configured Vercel Preview may enable the feature.
- Content and delivery reviewers must be different current admin users; submitted decisions and attached evidence are append-only.
- Every `PASS` review/check requires at least one verified upload ID and a complete checklist. `NEEDS_CHANGES`/`BLOCKED` require a non-empty bounded note; evidence is optional for those results.
- Public reviewer codes match `^[A-Z][A-Z0-9_-]{2,31}$`; database user IDs and real names never enter public output.
- The only accepted evidence MIME values are `image/png`, `image/jpeg`, `image/webp`, `text/plain`, `application/json`, `video/mp4`, and `video/webm`.
- Private evidence bytes never transit a Next.js Function. Browser uploads use short-lived Vercel Blob client tokens with multipart enabled; the server re-reads and verifies the resulting private object before persistence.
- Evidence limits are exact: PNG/JPEG/WebP 10 MiB, TXT/JSON 5 MiB, MP4/WebM 100 MiB.
- Public registry output excludes database user IDs, names, notes, checklist free text, transcripts, answers, explanations, raw question metadata, private Blob pathnames/URLs, credentials, and retention internals.
- `walkthrough.md` is protected and must not be read, edited, deleted, staged, committed, or enumerated beyond an already visible status entry.
- Do not run `prisma migrate dev`, `prisma migrate deploy`, seed, backup, import, publication, or provider-provisioning commands during implementation.
- Use `apply_patch` for edits. Use `npm.cmd` rather than `npm` when executing on Windows PowerShell.

---

## File Structure

### Database and configuration

- `prisma/schema.prisma` — review enums, normalized models, relations, uniqueness, and indexes.
- `prisma/migrations/20260813010000_add_listening_review_workflow/migration.sql` — additive PostgreSQL DDL and database constraints.
- `.env.example` — disabled-by-default feature flag and server-only Blob configuration notes.
- `package.json` / `package-lock.json` — pin `@vercel/blob` to `2.8.0`.
- `src/lib/listening-review/feature.ts` — pure deployment/flag decision and server guard.

### Canonical source and pure policy

- `src/lib/listening-review/types.ts` — bounded domain types and public interfaces used by every later task.
- `src/lib/listening-review/snapshot.ts` — repository-only pack reader, stable canonicalization, Git build SHA resolution, and hashes.
- `src/lib/listening-review/checklists.ts` — exact content and delivery checklist keys and validators.
- `src/lib/listening-review/coverage.ts` — representative delivery-matrix evaluator and missing-requirement codes.
- `src/lib/listening-review/state.ts` — transition, effective-revision, stale, readiness, and public projection policy.
- `src/lib/listening-review/input.ts` — own-data-property Zod boundary for unknown mutation payloads.

### Persistence and evidence

- `src/lib/listening-review/repository.ts` — narrow repository interface plus Prisma implementation.
- `src/lib/listening-review/service.ts` — transactional orchestration, authorization-in-transaction, idempotency, revision creation, transitions, and export.
- `src/lib/listening-review/evidence-policy.ts` — MIME/signature/size/hash/pathname/retention rules.
- `src/lib/listening-review/evidence-store.ts` — provider-neutral private evidence interface and fake adapter.
- `src/lib/listening-review/evidence-store.vercel.ts` — `@vercel/blob` 2.8 private adapter.
- `src/lib/listening-review/evidence-service.ts` — upload-intent authorization, completion verification, binding, streaming, and cleanup selection.

### Admin transport and UI

- `src/app/api/admin/listening-review/evidence/upload/route.ts` — Vercel Blob client-token/callback endpoint.
- `src/app/api/admin/listening-review/evidence/[evidenceId]/route.ts` — authenticated private evidence stream.
- `src/app/api/admin/listening-review/registry/[sessionId]/route.ts` — authenticated deterministic registry download.
- `src/app/admin/listening-review/actions.ts` — small Server Action adapters for session, assignment, decisions, and transitions.
- `src/app/admin/listening-review/page.tsx` — feature-gated session list/start page.
- `src/app/admin/listening-review/[sessionId]/page.tsx` — feature-gated server data loader.
- `src/components/admin/listening-review/ListeningReviewDesk.tsx` — three-pane responsive shell.
- `src/components/admin/listening-review/ReviewNavigator.tsx` — eight-question and delivery navigation.
- `src/components/admin/listening-review/ContentReviewPanel.tsx` — authorized canonical content review form.
- `src/components/admin/listening-review/DeliveryReviewPanel.tsx` — matrix cell form and coverage summary.
- `src/components/admin/listening-review/EvidencePanel.tsx` — multipart upload, verified metadata, and immutable attachments.
- `src/lib/listening-review/view.ts` — server-only admin DTO and exact allowlists.
- `src/app/admin/page.tsx` — conditionally show the new review-desk card without querying workflow data when disabled.

### Documentation and verification

- `scripts/export-listening-review-registry.ts` — local admin-only deterministic exporter using the same service projection.
- `scripts/cleanup-listening-review-orphans.ts` — dry-run-by-default orphan/purge candidate reporter; destructive execution requires a separate future authorization.
- `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md` — operation, security, retention, evidence, and PR21B/PR22 boundaries.
- `docs/PHASE_2_CONTENT_QA_WORKFLOW.md`, `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md`, `handoff.md` — PR21A checkpoint only; no real approval claim.

Tests live beside their modules/routes/components using existing `*.test.ts` and `*.test.tsx` conventions. PostgreSQL constraint tests use an explicitly disposable database and skip unless `RUN_LISTENING_REVIEW_POSTGRES_INTEGRATION=1`.

---

## Pre-Task-1 plan-quality gate

Before any implementation, independently re-read this plan and its linked
spec. Record a checklist for spec coverage, placeholder scan, task
decomposition, type/signature consistency across Tasks 1–16, exact file scope,
executable RED/GREEN commands, no unresolved product decision, no
history-rewrite instruction, and no instruction that can accidentally touch a
real database or provider. Confirm exactly one `Public Registry Export` heading,
one Task 13 heading, and one rollout paragraph per distinct policy; delete
duplicated headings or paragraphs rather than retaining parallel wording.

Run only these two-document checks:

```powershell
rg -n -i "\b(TBD|TODO|FIXME|implement later|fill in details)\b" docs/superpowers/specs/2026-08-13-phase2-pr21a-listening-review-workflow-design.md docs/superpowers/plans/2026-08-13-phase2-pr21a-listening-review-workflow.md
rg -n "^## 12\. Public Registry Export$|^### Task 13:|^## 15\. Migration and Rollout$" docs/superpowers/specs/2026-08-13-phase2-pr21a-listening-review-workflow-design.md docs/superpowers/plans/2026-08-13-phase2-pr21a-listening-review-workflow.md
git diff --check -- docs/superpowers/specs/2026-08-13-phase2-pr21a-listening-review-workflow-design.md docs/superpowers/plans/2026-08-13-phase2-pr21a-listening-review-workflow.md
```

Expected: no actual placeholder, one canonical heading for each required
section, no duplicate rollout paragraph, and zero whitespace errors. Fix every
finding before implementation or independent review.

---

### Task 1: Feature gate and shared domain vocabulary

**Files:**
- Create: `src/lib/listening-review/types.ts`
- Create: `src/lib/listening-review/feature.ts`
- Create: `src/lib/listening-review/feature.test.ts`
- Modify: `.env.example`

**Interfaces:**
- Produces: `ReviewRole`, `ReviewResult`, `ReviewSessionState`, `DeliveryEnvironment`, `EvidenceKind`, `RetentionStatus`, `ContentChecklistKey`, `DeliveryChecklistKey`, and the snapshot/decision/coverage DTOs used in Tasks 2–14.
- Produces: `decideListeningReviewFeature(environment): { enabled: boolean; reason: "ENABLED" | "FLAG_OFF" | "PRODUCTION" | "NOT_PREVIEW" }`.
- Produces: `requireListeningReviewFeature(environment = process.env): void`; throws `ListeningReviewFeatureUnavailableError` without querying Prisma.

- [ ] **Step 1: Write the failing feature-policy tests**

```ts
import { describe, expect, it } from "vitest";
import {
  decideListeningReviewFeature,
  ListeningReviewFeatureUnavailableError,
  requireListeningReviewFeature,
} from "@/lib/listening-review/feature";

describe("Listening review feature policy", () => {
  it.each([
    [{ NODE_ENV: "production", VERCEL_ENV: "production", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" }, "PRODUCTION"],
    [{ NODE_ENV: "production", VERCEL_ENV: "preview", LISTENING_REVIEW_WORKFLOW_ENABLED: "0" }, "FLAG_OFF"],
    [{ NODE_ENV: "development", LISTENING_REVIEW_WORKFLOW_ENABLED: "0" }, "FLAG_OFF"],
    [{ NODE_ENV: "test", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" }, "NOT_PREVIEW"],
  ] as const)("fails closed for %o", (environment, reason) => {
    expect(decideListeningReviewFeature(environment)).toEqual({ enabled: false, reason });
    expect(() => requireListeningReviewFeature(environment)).toThrow(ListeningReviewFeatureUnavailableError);
  });

  it.each([
    { NODE_ENV: "development", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" },
    { NODE_ENV: "production", VERCEL_ENV: "preview", LISTENING_REVIEW_WORKFLOW_ENABLED: "1" },
  ])("enables only local development or Vercel Preview", (environment) => {
    expect(decideListeningReviewFeature(environment)).toEqual({ enabled: true, reason: "ENABLED" });
  });
});
```

- [ ] **Step 2: Run the test to verify RED**

Run: `npm.cmd run test -- src/lib/listening-review/feature.test.ts`

Expected: FAIL because `feature.ts` and shared types do not exist.

- [ ] **Step 3: Define the exact bounded types**

```ts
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
export type RetentionStatus = "ACTIVE" | "PURGED";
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
```

Define decision, matrix-cell, coverage, evidence, and public-registry shapes at
their first task below; do not use `Record<string, unknown>` for public service
outputs.

- [ ] **Step 4: Implement the pure feature decision and server guard**

```ts
type ReviewFeatureEnvironment = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  LISTENING_REVIEW_WORKFLOW_ENABLED?: string;
};

export function decideListeningReviewFeature(environment: ReviewFeatureEnvironment) {
  if (environment.LISTENING_REVIEW_WORKFLOW_ENABLED !== "1") return { enabled: false as const, reason: "FLAG_OFF" as const };
  if (environment.VERCEL_ENV === "production") return { enabled: false as const, reason: "PRODUCTION" as const };
  if (environment.NODE_ENV === "development" || environment.VERCEL_ENV === "preview") return { enabled: true as const, reason: "ENABLED" as const };
  return { enabled: false as const, reason: "NOT_PREVIEW" as const };
}
```

`requireListeningReviewFeature()` must contain `import "server-only"` and throw only the bounded class.

- [ ] **Step 5: Document the disabled flag**

Add to `.env.example`:

```dotenv
# Admin-only PR21A workflow. Keep 0 in Production. Set to 1 only in local
# development or an explicitly authorized Vercel Preview environment.
LISTENING_REVIEW_WORKFLOW_ENABLED="0"

# Server-only. Added only after an explicitly authorized Private Blob store is connected.
BLOB_READ_WRITE_TOKEN=""
```

- [ ] **Step 6: Run GREEN verification**

Run: `npm.cmd run test -- src/lib/listening-review/feature.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add -- .env.example src/lib/listening-review/types.ts src/lib/listening-review/feature.ts src/lib/listening-review/feature.test.ts
git commit -m "feat(review): define Listening review feature boundary"
```

### Task 2: Canonical repository snapshot and deterministic hashes

**Files:**
- Create: `src/lib/listening-review/snapshot.ts`
- Create: `src/lib/listening-review/snapshot.test.ts`
- Read only: `content-packs/phase2-listening-pilot-001/manifest.json`
- Read only: `content-packs/phase2-listening-pilot-001/01-listening-mcq.json`
- Read only: `content-packs/phase2-listening-pilot-001/02-listening-short-answer.json`

**Interfaces:**
- Consumes: `CanonicalListeningSnapshot` and `CanonicalQuestionSnapshot` from Task 1.
- Produces: `stableCanonicalJson(value: unknown): string` with own-data-only, sorted object keys, array-order preservation, accessor rejection, cycle rejection, and unsupported-value rejection.
- Produces: `readCanonicalListeningSnapshot(options?: { rootDir?: string; gitCommitSha?: string }): Promise<CanonicalListeningSnapshot>`.
- Produces stable question IDs `${problem.slug}:q${question.metadata.questionNumber}` because the source JSON has no persisted question ID.

- [ ] **Step 1: Write failing canonicalization and real-pack tests**

Cover:

```ts
it("produces the same bytes for equivalent object key orders", () => {
  expect(stableCanonicalJson({ b: 2, a: 1 })).toBe(stableCanonicalJson({ a: 1, b: 2 }));
});

it("preserves array order and rejects accessors without invoking them", () => {
  let calls = 0;
  const hostile = Object.defineProperty({}, "answer", { enumerable: true, get() { calls += 1; return "A"; } });
  expect(() => stableCanonicalJson(hostile)).toThrow("Canonical snapshot is invalid.");
  expect(calls).toBe(0);
});

it("reads exactly the eight PR20 questions in deterministic order", async () => {
  const snapshot = await readCanonicalListeningSnapshot({ rootDir: process.cwd(), gitCommitSha: "a".repeat(40) });
  expect(snapshot.packId).toBe("phase2-listening-pilot-001");
  expect(snapshot.questions).toHaveLength(8);
  expect(snapshot.questions.map((item) => item.questionId)).toEqual([
    "phase2-listening-pilot-001-conversation-strategies:q1",
    "phase2-listening-pilot-001-conversation-strategies:q2",
    "phase2-listening-pilot-001-conversation-strategies:q3",
    "phase2-listening-pilot-001-conversation-strategies:q4",
    "phase2-listening-pilot-001-living-science-exhibit:q1",
    "phase2-listening-pilot-001-living-science-exhibit:q2",
    "phase2-listening-pilot-001-living-science-exhibit:q3",
    "phase2-listening-pilot-001-living-science-exhibit:q4",
  ]);
  expect(snapshot.packHash).toMatch(/^[a-f0-9]{64}$/);
  expect(new Set(snapshot.questions.map((item) => item.questionHash)).size).toBe(8);
});
```

Also assert: modified question content changes only that question hash and pack hash; manifest total other than 2/8 fails; non-Listening or missing `PENDING_HUMAN_SIGN_OFF` fails; duplicate generated IDs fail; invalid/missing Git SHA fails; no input mutation.
Also prove the canonical reader rejects a seven-question source, a nine-question
source, duplicate IDs, one missing required ID, and the same eight source
questions in a different order. None of those shapes may create a snapshot or
be treated as equivalent to the accepted source.

- [ ] **Step 2: Run RED**

Run: `npm.cmd run test -- src/lib/listening-review/snapshot.test.ts`

Expected: FAIL because the snapshot module is missing.

- [ ] **Step 3: Implement stable canonical JSON**

Use `Object.getOwnPropertyDescriptors()`, require enumerable own data properties, sort keys by ordinal code-unit order, preserve array indexes, allow only JSON primitives/arrays/plain records, reject `undefined`, non-finite numbers, symbols, functions, accessors, inherited enumerable data, sparse arrays, prototypes other than `Object.prototype`/`null`, and cycles. Hash UTF-8 bytes with `createHash("sha256")`.

- [ ] **Step 4: Implement the bounded pack reader**

Read exactly the manifest and two numbered split files with `fs/promises`, parse with the existing Listening contracts, require the fixed pack inventory, derive the eight stable IDs, include the complete canonical question object in each question hash, and calculate the pack hash over:

```ts
stableCanonicalJson({
  contractVersion: 1,
  packId: "phase2-listening-pilot-001",
  manifest,
  files: [
    { fileName: "01-listening-mcq.json", value: mcqPack },
    { fileName: "02-listening-short-answer.json", value: shortAnswerPack },
  ],
})
```

Resolve Git SHA from the explicit option first, then `VERCEL_GIT_COMMIT_SHA`, then `git rev-parse HEAD` only in local development. Accept exactly 40 lowercase/uppercase hex characters and normalize lowercase.

- [ ] **Step 5: Run GREEN and regression tests**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/snapshot.test.ts src/lib/questions/listening-content.test.ts
```

Expected: PASS; existing PR20 content remains byte-identical.

- [ ] **Step 6: Commit**

```powershell
git add -- src/lib/listening-review/snapshot.ts src/lib/listening-review/snapshot.test.ts
git commit -m "feat(review): bind sessions to canonical Listening content"
```

### Task 3: Checklist and representative delivery coverage policy

**Files:**
- Create: `src/lib/listening-review/checklists.ts`
- Create: `src/lib/listening-review/checklists.test.ts`
- Create: `src/lib/listening-review/coverage.ts`
- Create: `src/lib/listening-review/coverage.test.ts`
- Modify: `src/lib/listening-review/types.ts`

**Interfaces:**
- Produces: exact `CONTENT_CHECKLIST_KEYS` and `DELIVERY_CHECKLIST_KEYS` arrays; `validateCompletedChecklist(kind, value)` returns a fully typed checklist or a bounded issue list.
- Produces: `evaluateDeliveryCoverage(checks: readonly EffectiveDeliveryCheck[]): DeliveryCoverageResult`.
- `DeliveryCoverageResult` is `{ complete: boolean; missing: readonly DeliveryRequirementCode[]; satisfied: readonly DeliveryRequirementCode[] }`, both arrays in the constant requirement order.

- [ ] **Step 1: Write failing checklist tests**

Use exact content keys:

```ts
export const CONTENT_CHECKLIST_KEYS = [
  "LINGUISTICALLY_CORRECT",
  "ANSWER_UNIQUELY_DEFENSIBLE",
  "DISTRACTORS_OR_VARIANTS_BOUNDED",
  "EXPLANATION_SUPPORTED_BY_AUDIO",
  "DIFFICULTY_AND_NATURALNESS_REVIEWED",
] as const satisfies readonly ContentChecklistKey[];
```

Use exact delivery keys:

```ts
export const DELIVERY_CHECKLIST_KEYS = [
  "USER_INITIATED_NO_AUTOPLAY",
  "PLAYER_LABEL_ANNOUNCED",
  "KEYBOARD_OR_TOUCH_OPERABLE",
  "ANSWER_CONTROLS_AVAILABLE_WHEN_READY",
  "RUNTIME_FAILURE_FAILS_CLOSED",
  "TRANSCRIPT_HIDDEN_DURING_ATTEMPT",
  "POST_SUBMISSION_TRANSCRIPT_BOUNDED",
  "NO_PRIVATE_DISCLOSURE",
] as const satisfies readonly DeliveryChecklistKey[];
```

Tests reject missing keys, false values for `PASS`, extra keys, inherited keys, getters without invocation, non-booleans, and caller mutation. `NEEDS_CHANGES`/`BLOCKED` may submit a partial checklist but must still use only the allowlisted keys.

- [ ] **Step 2: Write failing coverage tests**

Define the requirement order exactly:

```ts
export const DELIVERY_REQUIREMENTS = [
  "ASSET_01", "ASSET_02", "LISTENING_MCQ", "LISTENING_SHORT_ANSWER",
  "FLOW_PRACTICE", "FLOW_DIAGNOSTIC", "FLOW_CONTEST",
  "BROWSER_CHROME", "BROWSER_EDGE", "BROWSER_FIREFOX", "BROWSER_SAFARI",
  "OS_ANDROID", "OS_IOS", "PHYSICAL_ANDROID", "PHYSICAL_IOS",
  "CLOUD_DEVICE", "AT_NVDA_WINDOWS", "AT_VOICEOVER_MACOS_OR_IOS", "AT_TALKBACK_ANDROID",
] as const satisfies readonly DeliveryRequirementCode[];
```

Construct a minimal complete set and assert `complete: true`. Then remove each representative check one at a time and assert the exact missing code. Add adversarial cases proving:

- `EMULATED` or `CLOUD_DEVICE` never satisfies `PHYSICAL_ANDROID`/`PHYSICAL_IOS`;
- NVDA without Windows fails;
- TalkBack without Android fails;
- VoiceOver without macOS/iOS fails;
- a stale or non-`PASS` check satisfies nothing;
- unknown browser/OS/flow values are rejected before evaluation;
- duplicates do not inflate coverage; and
- output order is deterministic across reversed input.

- [ ] **Step 3: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/checklists.test.ts src/lib/listening-review/coverage.test.ts
```

Expected: FAIL because policy modules do not exist.

- [ ] **Step 4: Implement checklist validation and coverage predicates**

Use explicit unions in `types.ts`:

```ts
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
  | "ASSET_01" | "ASSET_02" | "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER"
  | "FLOW_PRACTICE" | "FLOW_DIAGNOSTIC" | "FLOW_CONTEST"
  | "BROWSER_CHROME" | "BROWSER_EDGE" | "BROWSER_FIREFOX" | "BROWSER_SAFARI"
  | "OS_ANDROID" | "OS_IOS" | "PHYSICAL_ANDROID" | "PHYSICAL_IOS"
  | "CLOUD_DEVICE" | "AT_NVDA_WINDOWS" | "AT_VOICEOVER_MACOS_OR_IOS"
  | "AT_TALKBACK_ANDROID";
export type DeliveryCoverageResult = {
  complete: boolean;
  missing: readonly DeliveryRequirementCode[];
  satisfied: readonly DeliveryRequirementCode[];
};
```

Evaluate each requirement with an explicit predicate over current effective `PASS` checks. Do not use count-only shortcuts.

- [ ] **Step 5: Run GREEN**

Run the Task 3 test command. Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -- src/lib/listening-review/types.ts src/lib/listening-review/checklists.ts src/lib/listening-review/checklists.test.ts src/lib/listening-review/coverage.ts src/lib/listening-review/coverage.test.ts
git commit -m "feat(review): define Listening review and delivery policy"
```

### Task 4: Pure session state, stale, revision, and registry policy

**Files:**
- Create: `src/lib/listening-review/state.ts`
- Create: `src/lib/listening-review/state.test.ts`
- Modify: `src/lib/listening-review/types.ts`

**Interfaces:**
- Consumes: snapshot types, checklist results, and `DeliveryCoverageResult`.
- Produces: `selectEffectiveQuestionReviews()`, `selectEffectiveDeliveryChecks()`, `evaluateSessionReadiness()`, `assertSessionTransition()`, and `projectPublicReviewRegistry()`.
- Produces: `serializePublicReviewRegistry(registry): string` using `stableCanonicalJson(registry) + "\n"`.
- Adds these exact policy inputs to `types.ts`:

```ts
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
```

- [ ] **Step 1: Write failing effective-revision and stale tests**

Test exact behavior:

```ts
expect(selectEffectiveQuestionReviews({
  snapshot,
  revisions: [passRevision1, needsChangesRevision2, stalePassRevision3],
})).toEqual(new Map([[questionId, needsChangesRevision2]]));
```

The newest valid submitted revision for the exact current question hash wins. A later revision for a different hash is stale and does not make the current item pass. Duplicate revision numbers, gaps below 1, wrong role, missing question ID, or duplicate effective records fail closed.

Add focused canonical-snapshot readiness tests that mutate exactly one element
of an otherwise valid snapshot. Assert readiness returns `SNAPSHOT_STALE` for
each of: seven questions, nine questions, a duplicate question ID, a missing
question ID, and reordered questions. Assert it also rejects a pack ID, pack
hash, Git SHA, ordered ID, or ordered question-hash mismatch individually, and
accepts only an exact match across all five equivalence fields. These cases
must run through `evaluateSessionReadiness()`, not only the snapshot reader.

- [ ] **Step 2: Write failing transition/readiness tests**

Cover every allowed and denied edge:

- `DRAFT -> IN_REVIEW`: requires two distinct assigned current admin IDs and current snapshot.
- `IN_REVIEW -> READY_FOR_SIGN_OFF`: requires 8/8 current content passes, full delivery coverage, and all required verified evidence.
- `READY_FOR_SIGN_OFF -> FINALIZED`: reruns the same readiness checks.
- eligible nonterminal states may become `VOID` through an authorized service call.
- `FINALIZED` and `VOID` are terminal.
- any stale hash, role overlap, missing evidence, `NEEDS_CHANGES`, `BLOCKED`, incomplete coverage, or version conflict denies transition with an exact bounded code.

- [ ] **Step 3: Write failing public registry non-disclosure/determinism tests**

Inject sentinels into user ID, real name, note, transcript, answer, explanation, object pathname, provider URL, and retention fields. Serialize the complete public registry and assert every sentinel is absent. Reverse input order and require byte-identical output.

The public shape is exactly:

```ts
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
```

- [ ] **Step 4: Run RED**

Run: `npm.cmd run test -- src/lib/listening-review/state.test.ts`

Expected: FAIL because `state.ts` is missing.

- [ ] **Step 5: Implement pure policy**

Return structured bounded errors such as `SNAPSHOT_STALE`, `REVIEWERS_NOT_DISTINCT`, `CONTENT_REVIEW_INCOMPLETE`, `DELIVERY_COVERAGE_INCOMPLETE`, `REQUIRED_EVIDENCE_MISSING`, `STATE_TRANSITION_DENIED`, and `VERSION_CONFLICT`. Do not throw raw notes or payload values.

- [ ] **Step 6: Run GREEN**

Run Task 4 tests. Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add -- src/lib/listening-review/types.ts src/lib/listening-review/state.ts src/lib/listening-review/state.test.ts
git commit -m "feat(review): enforce append-only Listening review state"
```

### Task 5: Add normalized Prisma schema and additive migration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260813010000_add_listening_review_workflow/migration.sql`
- Create: `src/lib/listening-review/schema.test.ts`
- Create: `src/lib/listening-review/schema.postgres.test.ts`

**Interfaces:**
- Consumes the Task 1 string unions as matching Prisma enum values.
- Produces generated Prisma enums/models: `ListeningReviewSession`, `ListeningReviewAssignment`, `ListeningQuestionReview`, `ListeningDeliveryCheck`, `ListeningEvidenceRef`, `ListeningEvidenceUpload`, and `ListeningReviewIdempotency`.
- Later repository code relies on compound unique keys for `(sessionId, questionId, revision)`, `(sessionId, cellKey, revision)`, `(sessionId, role)`, `(sessionId, reviewerUserId)`, `(sessionId, reviewerCode)`, and idempotency keys. The `(sessionId, reviewerUserId)` key is mandatory and is the database-enforced concurrent separation-of-duties control.

- [ ] **Step 1: Write failing static schema tests**

Read `prisma/schema.prisma` and migration SQL. Assert all expected enums,
tables, foreign keys, indexes, check constraints, and the exact absence of
`onDelete: Cascade` from immutable review/evidence relations. For every
workflow timestamp, assert Prisma uses `@default(now()) @updatedAt` (or the
named exact equivalent) and the SQL uses the matching default/update trigger.
Assert every FK target/action is explicitly present: all session, assignment,
review, delivery, upload, and evidence parent links are `RESTRICT`; only an
explicitly nullable historical actor link may be `SET NULL`. Assert no existing
model or enum value is removed.

- [ ] **Step 2: Write opt-in PostgreSQL constraint tests**

Behind `RUN_LISTENING_REVIEW_POSTGRES_INTEGRATION=1`, use only a disposable URL from `LISTENING_REVIEW_TEST_DATABASE_URL`. Abort unless the database name contains `listening_review_test`. Apply the migration in a transaction or disposable schema and prove:

- same user cannot occupy both session roles;
- two concurrent assignments of the same user to different roles yield exactly
  one committed assignment and one unique-constraint failure;
- duplicate role assignment fails;
- duplicate question/delivery revision fails;
- duplicate idempotency key fails;
- an actor can reserve/complete only one `ListeningReviewIdempotency` row for a
  given key, including `CREATE_SESSION` with a null session ID; matching digest
  replays its stored bounded result and a changed action/session/payload digest
  returns `IDEMPOTENCY_CONFLICT`;
- evidence cannot reference both a question review and delivery check or neither;
- submitted rows reject update/delete using database triggers; and
- terminal session rows reject state rollback.

- [ ] **Step 3: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/schema.test.ts
```

Expected: FAIL because schema and migration are absent. Do not enable the PostgreSQL test without an explicitly disposable database.

- [ ] **Step 4: Add Prisma enums and User relations**

Use these exact enum names/values:

```prisma
enum ListeningReviewSessionState { DRAFT IN_REVIEW READY_FOR_SIGN_OFF FINALIZED VOID }
enum ListeningReviewRole { CONTENT_REVIEWER DELIVERY_REVIEWER }
enum ListeningReviewResult { PASS NEEDS_CHANGES BLOCKED }
enum ListeningDeliveryEnvironment { PHYSICAL CLOUD_DEVICE EMULATED }
enum ListeningEvidenceKind { SCREENSHOT TEXT_LOG STRUCTURED_LOG SCREEN_RECORDING }
enum ListeningEvidenceRetentionStatus { ACTIVE PURGED }
enum ListeningEvidenceUploadStatus { PENDING VERIFIED REJECTED ORPHANED }
```

Add explicit named relations on `User` for creator, assigner, reviewer, uploader, finalizer, and voider roles.

- [ ] **Step 5: Add normalized models**

Use scalar columns for bounded searchable fields and `Json` only for fixed structured checklists. Store `snapshotJson` on the session as an immutable copy of the eight ordered identifiers/hashes while also storing `packHash` and `gitCommitSha` as indexed scalars. Store reviewer snapshots on every submitted decision so later user edits do not change the audit record. Every mutable workflow model declares `createdAt DateTime @default(now())` and `updatedAt DateTime @default(now()) @updatedAt`; immutable submitted models keep the same represented timestamps but database triggers reject later writes.

`ListeningEvidenceUpload` records a server-generated upload ID, session, intended review target, object pathname, expected kind/MIME/limit, uploader, expiry, status, and verified metadata. `ListeningEvidenceRef` is created only after verification and references exactly one submitted revision.

`ListeningReviewIdempotency` records `actorUserId`, non-empty `action`, nullable
`sessionId`, `idempotencyKey`, SHA-256 `requestDigest`, bounded `resultJson`,
reservation/completion status, `createdAt`, and `completedAt`. It has the exact
unique key `(actorUserId, idempotencyKey)`, so a key cannot be replayed across a
different action, session, or payload. Its completed result is immutable;
repository operations reserve, complete, replay, or conflict without exposing
raw stored payloads.

Use this exact FK-action matrix in both Prisma relations and hand-authored SQL;
static tests assert every row rather than relying on provider defaults:

```text
ListeningReviewAssignment.sessionId -> ListeningReviewSession.id: RESTRICT
ListeningReviewAssignment.reviewerUserId/assignedByUserId -> User.id: RESTRICT
ListeningQuestionReview.sessionId -> ListeningReviewSession.id: RESTRICT
ListeningQuestionReview.reviewerUserId -> User.id: RESTRICT
ListeningDeliveryCheck.sessionId -> ListeningReviewSession.id: RESTRICT
ListeningDeliveryCheck.reviewerUserId -> User.id: RESTRICT
ListeningEvidenceUpload.sessionId -> ListeningReviewSession.id: RESTRICT
ListeningEvidenceUpload.uploaderUserId -> User.id: RESTRICT
ListeningEvidenceRef.sessionId -> ListeningReviewSession.id: RESTRICT
ListeningEvidenceRef.uploadId -> ListeningEvidenceUpload.id: RESTRICT
ListeningEvidenceRef.questionReviewId -> ListeningQuestionReview.id: RESTRICT
ListeningEvidenceRef.deliveryCheckId -> ListeningDeliveryCheck.id: RESTRICT
ListeningEvidenceRef.uploaderUserId -> User.id: RESTRICT
ListeningReviewSession.creatorUserId -> User.id: RESTRICT
ListeningReviewSession.finalizedByUserId/voidedByUserId -> User.id: RESTRICT
ListeningReviewIdempotency.actorUserId -> User.id: RESTRICT
ListeningReviewIdempotency.sessionId -> ListeningReviewSession.id: RESTRICT
```

- [ ] **Step 6: Hand-author additive PostgreSQL DDL**

Include:

- enum creation;
- tables and foreign keys;
- indexes and compound unique constraints;
- check constraints for revision `>= 1`, nonnegative sizes, valid hash length, exclusive review target, and reviewer separation using `(session_id, reviewer_user_id)` plus `(session_id, role)` unique constraints;
- explicit `RESTRICT` foreign keys for every session/assignment/review/delivery/upload/evidence relationship (and only documented nullable historical actor links as `SET NULL`), with no `CASCADE` action;
- `created_at DEFAULT CURRENT_TIMESTAMP`, `updated_at DEFAULT CURRENT_TIMESTAMP`, and matching update-time triggers for every mutable timestamped workflow table;
- the `(actor_user_id, idempotency_key)` unique key, bounded action/digest/
  result/status fields, and explicit `RESTRICT` actor/session foreign keys for
  `ListeningReviewIdempotency`;
- triggers preventing update/delete of submitted question reviews, delivery checks, and evidence refs; and
- a terminal-session trigger preventing transitions out of `FINALIZED`/`VOID`.

Do not run `prisma migrate dev`. Validate DDL through static tests and optional disposable PostgreSQL only.

- [ ] **Step 7: Generate Prisma client and run GREEN**

Run:

```powershell
npm.cmd run prisma:generate
npm.cmd run test -- src/lib/listening-review/schema.test.ts
npm.cmd run typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit**

```powershell
git add -- prisma/schema.prisma prisma/migrations/20260813010000_add_listening_review_workflow/migration.sql src/lib/listening-review/schema.test.ts src/lib/listening-review/schema.postgres.test.ts
git commit -m "feat(review): add Listening review persistence schema"
```

### Task 6: Validate hostile mutation input without invoking accessors

**Files:**
- Create: `src/lib/listening-review/input.ts`
- Create: `src/lib/listening-review/input.test.ts`

**Interfaces:**
- Produces: `parseCreateSessionInput`, `parseAssignmentInput`, `parseQuestionReviewInput`, `parseDeliveryCheckInput`, `parseTransitionInput`, and `parseUploadIntentPayload`.
- All parsers return cloned exact allowlisted data, reject unknown keys, require own enumerable data properties, and never invoke getters.
- Exact command outputs are:

```ts
export type ParsedCreateSessionCommand = {
  idempotencyKey: string;
};

export type ParsedAssignmentCommand = {
  sessionId: string;
  role: ReviewRole;
  reviewerUserId: string;
  reviewerCode: string;
  expectedVersion: number;
  idempotencyKey: string;
};

export type ParsedTransitionCommand = {
  sessionId: string;
  action: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID";
  expectedVersion: number;
  idempotencyKey: string;
};

export type AllowedEvidenceMime =
  | "image/png" | "image/jpeg" | "image/webp"
  | "text/plain" | "application/json"
  | "video/mp4" | "video/webm";

export type ParsedUploadIntentCommand = {
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  evidenceKind: EvidenceKind;
  declaredMimeType: AllowedEvidenceMime;
  idempotencyKey: string;
};

type ParsedQuestionReviewCommand = {
  sessionId: string;
  questionId: string;
  result: ReviewResult;
  checklist: ReviewChecklist<ContentChecklistKey>;
  note: string | null;
  verifiedUploadIds: readonly string[];
  expectedVersion: number;
  idempotencyKey: string;
};

type ParsedDeliveryCheckCommand = {
  sessionId: string;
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
  checklist: ReviewChecklist<DeliveryChecklistKey>;
  note: string | null;
  verifiedUploadIds: readonly string[];
  expectedVersion: number;
  idempotencyKey: string;
};
```

- [ ] **Step 1: Write failing hostile-input tests**

For every parser, test its exact output shape plus valid input, blank/overlong
IDs, extra keys, inherited fields, arrays where objects are expected,
non-integers, invalid enums, duplicate IDs (including duplicate verified upload
IDs), note over 2,000 UTF-16 code units, idempotency key over 128 ASCII
characters, accessor properties, proxies that throw, and caller mutation.
Assignment tests use `^[A-Z][A-Z0-9_-]{2,31}$`; upload-intent tests accept only
the seven `AllowedEvidenceMime` values above and reject every other MIME.

Representative assertion:

```ts
it("rejects an accessor-backed reviewer result without invoking it", () => {
  let calls = 0;
  const input = Object.defineProperty({ sessionId: "session-1" }, "result", {
    enumerable: true,
    get() { calls += 1; return "PASS"; },
  });
  expect(() => parseQuestionReviewInput(input)).toThrow("Dữ liệu duyệt không hợp lệ.");
  expect(calls).toBe(0);
});
```

- [ ] **Step 2: Run RED**

Run: `npm.cmd run test -- src/lib/listening-review/input.test.ts`

Expected: FAIL because parsers are missing.

- [ ] **Step 3: Implement own-data extraction then strict Zod parsing**

Use a depth/key/string/array bounded clone based on
`Object.getOwnPropertyDescriptors()` before Zod. Zod schemas use `.strict()`
and the unions from `types.ts`. Decision commands accept a deduplicated array of
1–8 verified upload IDs for `PASS` and 0–8 for the other results. The client
never supplies reviewer identity, reviewer code/role snapshot, canonical hashes,
revision number, evidence object pathname, or destination state derivation.

- [ ] **Step 4: Run GREEN**

Run Task 6 tests. Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -- src/lib/listening-review/input.ts src/lib/listening-review/input.test.ts
git commit -m "feat(review): validate Listening review mutation inputs"
```

### Task 7: Implement repository boundary and transactional workflow service

**Files:**
- Create: `src/lib/listening-review/repository.ts`
- Create: `src/lib/listening-review/repository.test.ts`
- Create: `src/lib/listening-review/service.ts`
- Create: `src/lib/listening-review/service.test.ts`

**Interfaces:**
- Consumes: Tasks 1–6 pure types/policies/parsers and `requireContentAdminInTransaction()`.
- Produces `ListeningReviewService` with methods:

```ts
createSession(input: ParsedCreateSessionCommand & { actorUserId: string }): Promise<{ sessionId: string }>;
assignReviewer(input: ParsedAssignmentCommand & { actorUserId: string }): Promise<void>;
transitionSession(input: ParsedTransitionCommand & { actorUserId: string }): Promise<void>;
submitQuestionReview(input: ParsedQuestionReviewCommand & { actorUserId: string }): Promise<{ revision: number }>;
submitDeliveryCheck(input: ParsedDeliveryCheckCommand & { actorUserId: string }): Promise<{ revision: number }>;
exportRegistry(input: { actorUserId: string; sessionId: string }): Promise<{ bytes: Uint8Array; sha256: string }>;
```

The repository also exposes only these idempotency operations, always inside
the current transaction:

```ts
type StoredIdempotencyResult = { status: "COMPLETED"; requestDigest: string; resultJson: JsonValue };
findIdempotency(tx: Prisma.TransactionClient, input: { actorUserId: string; idempotencyKey: string }): Promise<StoredIdempotencyResult | null>;
reserveIdempotency(tx: Prisma.TransactionClient, input: { actorUserId: string; action: string; sessionId: string | null; idempotencyKey: string; requestDigest: string }): Promise<void>;
completeIdempotency(tx: Prisma.TransactionClient, input: { actorUserId: string; idempotencyKey: string; resultJson: JsonValue }): Promise<void>;
```

`JsonValue` here is the Prisma JSON value type after a bounded service-result
projection; it never stores raw request bodies, notes, evidence paths, tokens,
or private canonical content.

- [ ] **Step 1: Write failing repository contract tests**

Use a fake transaction client to assert exact deterministic query ordering, explicit selects, and no raw answer/transcript fields on list queries. Verify session lock order: current user, session, assignments, question reviews, delivery checks, evidence refs.

- [ ] **Step 2: Write failing service tests**

Cover:

- canonical snapshot created server-side and fixed pack ID only;
- only the session creator may assign/reassign reviewers while the session is
  `DRAFT`; assignments become immutable when review starts;
- assigned users must be current content admins when assignment and submission occur;
- same-user dual role rejected;
- assigned-role-only submission;
- revision allocated under session lock as `max + 1`;
- submitted revision cannot be edited;
- a `PASS` with zero verified uploads rejects, while `NEEDS_CHANGES`/`BLOCKED` require a non-empty note;
- decision insert and verified-upload-to-evidence binding happen atomically in the same transaction;
- content hash refreshed on every submit/transition;
- stale submission rejected;
- `PASS` requires complete checklist/evidence;
- `NEEDS_CHANGES` and `BLOCKED` remain blocking;
- delivery check physical/AT combinations validated;
- optimistic version conflicts return `VERSION_CONFLICT`;
- authorization occurs before every idempotency lookup;
- an identical committed idempotency replay returns the original result after
  a later snapshot/state/version/assignment prerequisite changes;
- the same key with a different request digest returns only the bounded
  idempotency conflict before mutable checks or mutation;
- readiness and finalization rerun all pure policy inside one transaction;
- auth revoked during transaction rejects;
- no raw dependency error or secret sentinel is logged/returned.

- [ ] **Step 3: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/repository.test.ts src/lib/listening-review/service.test.ts
```

Expected: FAIL because persistence modules are missing.

- [ ] **Step 4: Implement narrow repository operations**

The repository exports a `ListeningReviewRepository` interface whose methods
accept a Prisma transaction where appropriate. It includes
`lockVerifiedUploadsForSubmission(tx, { sessionId, actorUserId, targetKind,
targetKey, uploadIds })`, which returns only unconsumed, unexpired `VERIFIED`
uploads for that exact review target and locks them until revision/evidence
insertion completes. Use explicit `select` objects, deterministic `orderBy`,
and database compound keys. Never pass Prisma model objects directly to UI
code.

- [ ] **Step 5: Implement service orchestration**

Each mutation enters `prisma.$transaction` and uses this exact order:

1. receives the already authenticated `actorUserId` and calls
   `requireContentAdminInTransaction(tx, actorUserId)`;
2. looks up the actor-scoped idempotency record and returns its original result
   for the same request digest, or returns bounded `IDEMPOTENCY_CONFLICT` for a
   different digest;
3. only for a new key, locks the session and bounded children, refreshes the
   canonical repository snapshot, and validates assignment, state, expected
   version, checklist, and evidence; then
4. inserts the immutable revision and converts verified uploads to `EvidenceRef`
   rows in the same transaction, or performs the one requested transition and
   records the idempotency result.

Never query idempotency before authenticating the current actor, and never
re-evaluate mutable prerequisites for a matching committed replay.

Use server-derived reviewer snapshot and revision number. Do not accept them from the client.

- [ ] **Step 6: Run GREEN and auth regression**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/repository.test.ts src/lib/listening-review/service.test.ts src/lib/auth/content-admin-transaction.test.ts
npm.cmd run typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add -- src/lib/listening-review/repository.ts src/lib/listening-review/repository.test.ts src/lib/listening-review/service.ts src/lib/listening-review/service.test.ts
git commit -m "feat(review): persist append-only Listening reviews"
```

### Task 8: Evidence policy and fake private-store adapter

**Files:**
- Create: `src/lib/listening-review/evidence-policy.ts`
- Create: `src/lib/listening-review/evidence-policy.test.ts`
- Create: `src/lib/listening-review/evidence-store.ts`
- Create: `src/lib/listening-review/evidence-store.test.ts`
- Modify: `src/lib/listening-review/types.ts`

**Interfaces:**
- Produces: `verifyEvidenceStream(input: { kind: EvidenceKind; declaredMime: string; stream: ReadableStream<Uint8Array> }): Promise<VerifiedEvidenceMetadata>`.
- Produces: `createEvidencePathname({ sessionId, uploadId, kind }): string` under `listening-review/<sessionId>/<uploadId>.<ext>` without client filename material.
- Produces `PrivateEvidenceStore`:

```ts
export interface PrivateEvidenceStore {
  read(input: { pathname: string; useCache: false }): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string; size: number } | null>;
  delete(pathname: string): Promise<void>;
}
```

The fake adapter stores bytes only in memory and exposes no URL.

- [ ] **Step 1: Write failing signature/limit tests**

Use small byte fixtures for PNG, JPEG, WebP, UTF-8 TXT, strict JSON, MP4
`ftyp`, and WebM EBML. Test exact MIME/signature match, UTF-8 fatal decode,
no BOM/NUL for text, strict JSON, zero bytes, every limit boundary, limit+1,
executable headers, HTML disguised as image, and malformed/polyglot fixtures.
Explicitly cover JPEG polyglots and trailing payload rejection where applicable,
WebM/EBML spoofing and malformed `Void`/container structures, and valid WebP
`VP8X`. For every kind, reject declared MIME, generated extension, or evidence
kind disagreement. Independently prove size overflow (limit + 1) and hash
correctness, bounded streaming, and caller-input non-mutation. The `sharp`
image boundary must be typed without TypeScript or ESLint suppression.

- [ ] **Step 2: Write failing pathname and fake-store tests**

Reject traversal, slash/backslash/control characters, invalid IDs, extensions inconsistent with evidence kind, overwrites, missing reads, and caller mutation. Prove fake-store reads return a fresh stream and no public/private URL field.

- [ ] **Step 3: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/evidence-policy.test.ts src/lib/listening-review/evidence-store.test.ts
```

Expected: FAIL because modules are missing.

- [ ] **Step 4: Implement bounded streaming verification**

Read at most the kind limit plus one byte and calculate SHA-256 while reading.
Buffer TXT/JSON and images only within their 5/10 MiB limits; validate images
with the existing `sharp` dependency. For MP4/WebM, retain only the bounded
header needed for container detection while hashing the full stream. Return:

```ts
type VerifiedEvidenceMetadata = {
  kind: EvidenceKind;
  mimeType: "image/png" | "image/jpeg" | "image/webp" | "text/plain" | "application/json" | "video/mp4" | "video/webm";
  byteLength: number;
  sha256: string;
  extension: "png" | "jpg" | "webp" | "txt" | "json" | "mp4" | "webm";
};
```

- [ ] **Step 5: Run GREEN**

Run Task 8 tests. Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -- src/lib/listening-review/types.ts src/lib/listening-review/evidence-policy.ts src/lib/listening-review/evidence-policy.test.ts src/lib/listening-review/evidence-store.ts src/lib/listening-review/evidence-store.test.ts
git commit -m "feat(review): validate private Listening review evidence"
```

### Task 9: Add Vercel Private Blob adapter and evidence service

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `src/lib/listening-review/evidence-store.vercel.ts`
- Create: `src/lib/listening-review/evidence-store.vercel.test.ts`
- Create: `src/lib/listening-review/evidence-service.ts`
- Create: `src/lib/listening-review/evidence-service.test.ts`

**Interfaces:**
- Consumes: `PrivateEvidenceStore`, evidence policy, Prisma repository, service assignments, and feature/auth boundaries.
- Produces: `createVercelPrivateEvidenceStore()` using `@vercel/blob` 2.8.0 `get(..., { access: "private", useCache: false })` and `del`.
- Produces `ListeningEvidenceService` with these exact bounded operations:

```ts
type EvidenceServiceErrorCode =
  | "EVIDENCE_UPLOAD_DENIED" | "EVIDENCE_UPLOAD_EXPIRED"
  | "EVIDENCE_UPLOAD_INVALID" | "EVIDENCE_NOT_FOUND"
  | "EVIDENCE_STORE_UNAVAILABLE";
type UploadIntentResult = {
  uploadId: string; pathname: string; clientPayload: { uploadId: string };
  expiresAt: string; acceptedMimeType: AllowedEvidenceMime; maxBytes: number;
};
type IssuedBrowserUploadDto = Pick<UploadIntentResult, "uploadId" | "pathname" | "expiresAt" | "acceptedMimeType" | "maxBytes">;
type UploadVerificationResult =
  | { kind: "VERIFIED"; uploadId: string }
  | { kind: "REJECTED"; code: EvidenceServiceErrorCode };
type RetentionCandidate = { uploadId: string; action: "ORPHAN_CLEANUP" | "BINARY_PURGE"; eligibleAt: string };
createUploadIntent(input: ParsedUploadIntentCommand & { actorUserId: string }): Promise<UploadIntentResult>;
authorizeClientUpload(input: { actorUserId: string; uploadId: string }): Promise<UploadIntentResult>;
verifyCompletedUpload(input: { uploadId: string; pathname: string; declaredMimeType: string; declaredByteLength: number }): Promise<UploadVerificationResult>;
openAuthorizedEvidence(input: { actorUserId: string; evidenceId: string }): Promise<{ stream: ReadableStream<Uint8Array>; mimeType: AllowedEvidenceMime; byteLength: number } | null>;
listRetentionCandidates(input: { now: Date }): Promise<readonly RetentionCandidate[]>;
```

All callback fields are untrusted until signature and prior-intent validation.
The browser receives an `IssuedBrowserUploadDto` so it can pass the opaque,
server-generated `pathname` to `upload()`; it also receives only
`clientPayload: { uploadId }` inside the provider token payload. The pathname
is not a Blob URL, is never public output, and a substituted pathname is
rejected against the prior upload intent.

- [ ] **Step 1: Add the exact dependency without invoking a provider**

Run:

```powershell
npm.cmd install --save-exact @vercel/blob@2.8.0
```

Expected: only `package.json` and `package-lock.json` dependency metadata changes; no store is created or accessed.

Immediately inspect the lockfile diff. It may add only the exact
`@vercel/blob@2.8.0` dependency graph required by this install. The test and
review gate must fail if unrelated optional platform selectors or Tailwind,
native, or WASM lock metadata is removed, reordered, or regenerated. Broad
lockfile regeneration is forbidden.

- [ ] **Step 2: Write failing adapter tests with a mocked SDK**

Assert:

- `get` is called with `access: "private"` and `useCache: false`;
- reads expose pathname-independent stream metadata only;
- raw SDK errors, tokens, URLs, and object pathnames do not enter public errors/logs; and
- delete is called only for a validated server pathname.

- [ ] **Step 3: Write failing evidence-service tests**

Cover:

- feature/auth/assigned-role checks occur before upload issuance;
- intent ignores the client filename and generates opaque pathname;
- upload record expiry and idempotency;
- `authorizeClientUpload()` returns a pathname-scoped constraint with
  `allowOverwrite: false`, `addRandomSuffix: false`, exact MIME/byte limits,
  expiry within 10 minutes, and only the opaque upload ID as token payload;
- completed upload must match the exact recorded pathname, size limit, MIME, and SHA;
- server re-reads bytes instead of trusting callback metadata;
- completion callback alone never creates `EvidenceRef`;
- only the workflow service can consume verified upload IDs while inserting a
  new decision revision; the evidence service exposes no standalone bind path;
- upload verification replay is idempotent;
- foreign session/evidence IDOR is denied;
- partial database/Blob failure leaves no submitted evidence ref;
- orphan candidates are unbound expired uploads older than 24 hours;
- active submitted evidence is never a deletion candidate;
- finalized/void binary purge candidate is at least 12 months old and retains metadata with `PURGED` status.
- lockfile assertions reject unrelated optional-platform, Tailwind/native, and
  WASM metadata churn; only the intended `@vercel/blob@2.8.0` graph is allowed.

- [ ] **Step 4: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/evidence-store.vercel.test.ts src/lib/listening-review/evidence-service.test.ts
```

Expected: FAIL because adapter/service are missing.

- [ ] **Step 5: Implement the Vercel adapter**

Keep `BLOB_READ_WRITE_TOKEN` server-only. The adapter returns no Blob URL; it
reads/deletes by server-owned pathname. Client token generation belongs only to
Task 10's authenticated `handleUpload()` route. Wrap SDK failures in
`EvidenceStoreUnavailableError` and log only `{ action, errorClass }`.

- [ ] **Step 6: Implement evidence lifecycle service**

Use transaction authorization and assignment checks for intent/verification/read.
`verifyCompletedUpload()` re-reads the object through the adapter, streams
through Task 8 verification, and records verified metadata only after exact
comparison. Task 7's repository method locks and consumes only unexpired,
same-session, same-review-target verified uploads while inserting the decision
and `EvidenceRef` rows. If verification fails, mark the upload `REJECTED` or
`ORPHANED`; do not create a decision or `EvidenceRef`.

- [ ] **Step 7: Run GREEN**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/evidence-store.vercel.test.ts src/lib/listening-review/evidence-service.test.ts
npm.cmd run typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit**

```powershell
git add -- package.json package-lock.json src/lib/listening-review/evidence-store.vercel.ts src/lib/listening-review/evidence-store.vercel.test.ts src/lib/listening-review/evidence-service.ts src/lib/listening-review/evidence-service.test.ts
git commit -m "feat(review): add private Listening evidence storage"
```

### Task 10: Add authenticated evidence upload, download, and registry routes

**Files:**
- Create: `src/app/api/admin/listening-review/evidence/upload/route.ts`
- Create: `src/app/api/admin/listening-review/evidence/upload/route.test.ts`
- Create: `src/app/api/admin/listening-review/evidence/[evidenceId]/route.ts`
- Create: `src/app/api/admin/listening-review/evidence/[evidenceId]/route.test.ts`
- Create: `src/app/api/admin/listening-review/registry/[sessionId]/route.ts`
- Create: `src/app/api/admin/listening-review/registry/[sessionId]/route.test.ts`

**Interfaces:**
- Consumes: existing `requireContentAdminApi()`, `validateRequestOrigin()`, feature guard, evidence/service methods.
- Upload route accepts only `unknown` request JSON. Before it is passed to the
  official `@vercel/blob/client` `handleUpload` boundary, the route extracts
  the exact own-data application payload `clientPayload: { uploadId: string }`;
  every provider callback field remains untrusted. Browser token success is
  `{ kind: "TOKEN"; issuedUpload: IssuedBrowserUploadDto; token: string }`; callback success is
  `{ kind: "CALLBACK_ACCEPTED"; uploadId: string }`; every failure is
  `{ kind: "ERROR"; code: "UPLOAD_DENIED" | "UPLOAD_INVALID" | "UPLOAD_EXPIRED" | "UPLOAD_UNAVAILABLE" }`.
- Download route returns verified evidence bytes only.
- Registry route returns canonical JSON bytes only for a finalized session.

- [ ] **Step 1: Write failing upload-route tests**

For browser token generation, mock collaborators and prove strict order:

1. feature guard;
2. admin authorization;
3. request-origin validation for token generation;
4. bounded JSON parse;
5. `evidenceService.authorizeClientUpload()`;
6. `handleUpload()` converts only those returned constraints into the client token.

Test unauthorized/disabled before browser-request body read, wrong origin,
malformed/oversized JSON, forged pathname/client payload, callback signature
failure, expired or missing prior upload intent, duplicate callback, multipart
video token, no callback-based evidence binding, and raw provider sentinel
non-disclosure. The provider callback has no browser session: after the feature
guard it uses SDK signature verification plus the exact opaque prior intent and
may call only `verifyCompletedUpload`.

- [ ] **Step 2: Write failing download/registry tests**

Assert 401/403/404 are generic and indistinguishable for foreign/missing IDs. Evidence response must contain:

```ts
expect(response.headers.get("cache-control")).toBe("private, no-store");
expect(response.headers.get("x-content-type-options")).toBe("nosniff");
expect(response.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
```

Use `attachment` for TXT/JSON and video, bounded inline only for verified images, and a sanitized server filename. Registry response is `application/json; charset=utf-8`, `private, no-store`, deterministic, and contains no private sentinels.

- [ ] **Step 3: Run RED**

Run the three new route test files. Expected: FAIL because routes are missing.

- [ ] **Step 4: Implement routes with bounded errors**

Never echo raw pathnames, client filenames, IDs from foreign sessions, SDK
errors, or credentials. For the upload callback, rely on the SDK signature
verification and invoke only `verifyCompletedUpload` for its exact opaque prior
intent. The later authenticated decision submission supplies verified upload
IDs and performs revision creation plus binding atomically.

- [ ] **Step 5: Run GREEN and static security checks**

Run:

```powershell
npm.cmd run test -- src/app/api/admin/listening-review/evidence/upload/route.test.ts src/app/api/admin/listening-review/evidence/[evidenceId]/route.test.ts src/app/api/admin/listening-review/registry/[sessionId]/route.test.ts src/lib/auth/content-admin-api.test.ts
npm.cmd run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -- src/app/api/admin/listening-review/evidence/upload/route.ts src/app/api/admin/listening-review/evidence/upload/route.test.ts src/app/api/admin/listening-review/evidence/[evidenceId]/route.ts src/app/api/admin/listening-review/evidence/[evidenceId]/route.test.ts src/app/api/admin/listening-review/registry/[sessionId]/route.ts src/app/api/admin/listening-review/registry/[sessionId]/route.test.ts
git commit -m "feat(review): protect Listening review evidence routes"
```

### Task 11: Build exact admin view models and workflow Server Actions

**Files:**
- Create: `src/lib/listening-review/view.ts`
- Create: `src/lib/listening-review/view.test.ts`
- Modify: `src/lib/listening-review/snapshot.ts`
- Create: `src/app/admin/listening-review/actions.ts`
- Create: `src/app/admin/listening-review/actions.test.ts`

**Interfaces:**
- Produces: `readCanonicalListeningReviewSource(): Promise<{ snapshot: CanonicalListeningSnapshot; reviewDto: CanonicalReviewSourceDto }>` from one parse of the same canonical file bytes.
- Produces: `getListeningReviewSessionView({ actorUserId, sessionId }): Promise<ListeningReviewSessionView>` with exact allowlisted admin fields, where `ListeningReviewSessionView` is the discriminated union `{ kind: "CURRENT"; sessionId: string; state: ReviewSessionState; audience: "CONTENT_REVIEWER" | "DELIVERY_REVIEWER"; source: ContentReviewerCanonicalSourceDto | DeliveryReviewerCanonicalSourceDto; revisions: readonly CurrentReviewRevisionDto[]; evidence: readonly EvidenceMetadataDto[] } | { kind: "STALE"; sessionId: string; reason: "CANONICAL_SOURCE_CHANGED" } | { kind: "SUMMARY_ONLY"; sessionId: string; state: ReviewSessionState }`. Task 11 Step 4 declares `ContentReviewerCanonicalSourceDto`, `DeliveryReviewerCanonicalSourceDto`, `CurrentReviewRevisionDto`, and `EvidenceMetadataDto` as finite allowlisted DTOs; the delivery source excludes answer and explanation.
- Server Actions consume `FormData`, call feature guard then `requireAdmin()`, parse through Task 6, pass only `actorUserId` plus parsed commands (including verified upload IDs for decision submission) to services, revalidate `/admin/listening-review` paths, and redirect with bounded Vietnamese result codes.

- [ ] **Step 1: Write failing view non-disclosure tests**

The atomic-source test spies on repository methods. It proves stored-snapshot
comparison occurs before every private decision/evidence query, that source
metadata and the canonical review DTO came from the same parsed bytes, and that
an answer, explanation, transcript, order, cardinality, question-ID, or
question-hash change returns exactly `STALE` with zero private queries. The
content reviewer `CURRENT` view may include canonical transcript, options,
answer, explanation, and safe Listening presentation because it is admin-only
and necessary. It must not include database password hashes, unrelated user
fields, Blob token, raw Blob URL, rights provider credentials, or arbitrary
Prisma relations. Delivery reviewer `CURRENT` view omits canonical answer and
explanation because not needed for that role. Unassigned admins receive exactly
`SUMMARY_ONLY`, never private evidence or review content; `STALE` also contains
no private content.

- [ ] **Step 2: Write failing action-boundary tests**

For each action assert feature guard and `requireAdmin()` happen before `FormData` reads or service calls. Add forged actor/hash/role/revision, cross-session ID, stale expected version, duplicate idempotency, and service error tests. Ensure no action contains direct Prisma writes.

- [ ] **Step 3: Run RED**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/view.test.ts src/app/admin/listening-review/actions.test.ts
```

Expected: FAIL because view/actions are missing.

- [ ] **Step 4: Implement role-specific exact view projection**

Export these concrete DTOs:

```ts
type ContentReviewerCanonicalSourceDto = {
  snapshot: CanonicalListeningSnapshot;
  questions: readonly {
    questionId: string; questionHash: string; type: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
    assetRef: string; prompt: string; transcript: string; explanation: string;
    options: readonly { id: string; text: string }[];
    answer: { kind: "MCQ"; correctOptionId: string } | { kind: "SHORT_ANSWER"; acceptedAnswers: readonly string[] };
  }[];
};
type DeliveryReviewerCanonicalSourceDto = {
  snapshot: CanonicalListeningSnapshot;
  cells: readonly { cellKey: string; assetId: ListeningAssetId; questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER"; flow: LearnerFlow }[];
};
type CurrentReviewRevisionDto = { id: string; targetKind: "QUESTION" | "DELIVERY"; targetKey: string; result: ReviewResult; submittedAt: string; stale: boolean };
type EvidenceMetadataDto = { id: string; kind: EvidenceKind; mimeType: AllowedEvidenceMime; byteLength: number; sha256: string; uploadedAt: string; retentionStatus: RetentionStatus };
```

Reuse `projectListeningPresentation()` for safe playback fields, but obtain
transcript/options/answer/explanation directly from the canonical server
snapshot for the assigned content reviewer. A delivery source never contains an
answer or explanation. Download URL is the authenticated application route,
never the Blob URL.

- [ ] **Step 5: Implement thin Server Actions**

Use one helper for bounded flash redirects and one helper that validates an
already supplied idempotency value. Server Actions never generate a fallback
UUID during submission: malformed or missing values reject before the service
call. Actions include create session, assign reviewer, start, submit content
review with verified upload IDs, submit delivery check with verified upload
IDs, advance/finalize, and void. There is no standalone evidence-binding
action.

- [ ] **Step 6: Run GREEN**

Run Task 11 tests and typecheck. Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add -- src/lib/listening-review/view.ts src/lib/listening-review/view.test.ts src/app/admin/listening-review/actions.ts src/app/admin/listening-review/actions.test.ts
git commit -m "feat(review): expose bounded Listening review admin actions"
```

### Task 12: Build the three-pane admin review desk

**Files:**
- Create: `src/app/admin/listening-review/page.tsx`
- Create: `src/app/admin/listening-review/page.test.tsx`
- Create: `src/app/admin/listening-review/[sessionId]/page.tsx`
- Create: `src/app/admin/listening-review/[sessionId]/page.test.tsx`
- Create: `src/components/admin/listening-review/ListeningReviewDesk.tsx`
- Create: `src/components/admin/listening-review/ListeningReviewDesk.test.tsx`
- Create: `src/components/admin/listening-review/ReviewNavigator.tsx`
- Create: `src/components/admin/listening-review/ContentReviewPanel.tsx`
- Create: `src/components/admin/listening-review/DeliveryReviewPanel.tsx`
- Create: `src/components/admin/listening-review/EvidencePanel.tsx`
- Modify: `src/app/admin/page.tsx`
- Create: `src/app/admin/listening-review/admin-entry.test.ts`

**Interfaces:**
- Consumes: Task 11 exact DTO/actions, existing `ListeningMediaPlayer`, and `@vercel/blob/client` `upload()` with `{ access: "private", multipart: kind === "SCREEN_RECORDING" }`.
- Produces no reusable learner DTO or learner route changes.
- Produces the complete admin workflow: session creation, both reviewer
  assignments, start, ready-for-sign-off, finalize, void, content decisions,
  delivery decisions, and evidence upload/verification. It never hard-codes an
  asset, question, or delivery cell.

- [ ] **Step 1: Write failing page boundary tests**

Mock feature/auth/query functions. Prove feature guard runs before `requireAdmin()` and before query; disabled/production calls `notFound()`; enabled calls admin auth and exact view loader. Admin home does not query workflow and shows the card only when pure feature decision enables it.

- [ ] **Step 2: Write failing desk structure and accessibility tests**

Render synthetic views and assert:

- exactly eight question navigator items in canonical order;
- question status, stale badge, and abbreviated hash;
- delivery matrix separate from questions;
- desktop grid has left/center/right regions and narrow CSS stacks them;
- each control has a stable unique label/description;
- status/conflict/stale notices use semantic roles;
- native audio has no autoplay;
- runtime playback failure suppresses answer controls;
- hostile note/filename HTML remains inert text;
- submitted revision/evidence controls are read-only;
- `PASS` disabled until checklist/evidence complete;
- physical requirement labels cannot be edited on submitted checks; and
- unassigned/delivery users cannot see answer/explanation/private note fields.
- forms invoke the real rendered handlers and inspect resulting `FormData` and
  verified-evidence state; reducer-only tests and shallow static-markup tests
  do not satisfy this task.
- content draft state (result, checklist, note, verified upload IDs, review
  idempotency key, upload idempotency key) is isolated per canonical question,
  and the exact equivalent state is isolated per delivery cell.
- selecting the same question/cell is a no-op; selecting a new clean cell
  creates exactly one clean candidate; dirty navigation prompts before mutation;
  decline preserves exact original state; accept creates a fresh clean draft
  with fresh keys only after confirmation; field callbacks mark dirty; and a
  successful submission is the explicit clean boundary.
- `PASS` is checklist/evidence gated; `NEEDS_CHANGES` and `BLOCKED` remain
  submittable only with their bounded note; submitted checklist/evidence history
  remains visible but immutable; and stale question/delivery status is visible.
- every result, checklist, environment, evidence, and retention label is
  Vietnamese rather than a raw enum, and component-import tests prove no
  circular component imports.

- [ ] **Step 3: Write failing evidence-panel upload tests**

Mock `upload()` and assert server-generated pathname from an upload intent is
used, client filename is not sent as pathname, private access is requested,
screen recording enables multipart, progress is bounded, upload completion
triggers server verification, and failed verification does not make the upload
ID eligible for decision submission. Assert the rendered upload handler passes
only `issuedUpload.pathname` to `upload()` and that any substituted pathname is
rejected by the route/service before a provider token or upload is attempted.

- [ ] **Step 4: Run RED**

Run all Task 12 test files. Expected: FAIL because pages/components are missing.

- [ ] **Step 5: Implement list/detail pages**

Both pages call `requireListeningReviewFeature()` before `requireAdmin()`. The session page loads one role-aware view and passes serializable bounded data to the client desk.

- [ ] **Step 6: Implement three-pane components**

Use Vietnamese copy, existing surface/field styles, native form controls,
`ListeningMediaPlayer`, and plain-text rendering. Keep each panel focused; do
not add editing for canonical pack content. Add `beforeunload` and internal
navigation confirmation only while a draft is dirty. Create idempotency keys
once when a draft is created, preserve them through retries, and make fresh
review/upload keys only after the user accepts dirty-draft replacement for a
genuinely different question/cell.

Render the actual controls for both assets, both question types, every learner
flow, and every browser/OS/device/environment/assistive-technology combination
required to satisfy all 19 delivery requirement codes. The navigator/matrix is
data-driven from the canonical DTO and coverage contract, not a single example
asset or fixed delivery cell.

- [ ] **Step 7: Run GREEN and existing player regressions**

Run:

```powershell
npm.cmd run test -- src/app/admin/listening-review/page.test.tsx src/app/admin/listening-review/[sessionId]/page.test.tsx src/components/admin/listening-review/ListeningReviewDesk.test.tsx src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningQuestion.test.tsx
npm.cmd run typecheck
```

Expected: PASS.

- [ ] **Step 8: Run React quality review**

Invoke `vercel:react-best-practices` because multiple TSX components were added. Address only concrete findings within PR21A scope, then rerun Task 12 tests.

- [ ] **Step 9: Commit**

```powershell
git add -- src/app/admin/listening-review/page.tsx src/app/admin/listening-review/page.test.tsx src/app/admin/listening-review/[sessionId]/page.tsx src/app/admin/listening-review/[sessionId]/page.test.tsx src/app/admin/listening-review/admin-entry.test.ts src/components/admin/listening-review/ListeningReviewDesk.tsx src/components/admin/listening-review/ListeningReviewDesk.test.tsx src/components/admin/listening-review/ReviewNavigator.tsx src/components/admin/listening-review/ContentReviewPanel.tsx src/components/admin/listening-review/DeliveryReviewPanel.tsx src/components/admin/listening-review/EvidencePanel.tsx src/app/admin/page.tsx
git commit -m "feat(review): add Listening review admin desk"
```

### Task 13: Deterministic exporter and retention dry-run tooling

**Files:**
- Create: `scripts/export-listening-review-registry.ts`
- Create: `scripts/export-listening-review-registry.test.ts`
- Create: `scripts/cleanup-listening-review-orphans.ts`
- Create: `scripts/cleanup-listening-review-orphans.test.ts`
- Modify: `package.json`
- Modify: `.gitignore`

**Interfaces:**
- Export script requires `--actor-user-id` and `--session-id`, revalidates that
  actor as a current content admin inside the service transaction, writes to
  stdout by default or an explicit file inside the only permitted canonical
  output root `<workspace>/.local/listening-review-exports`, and uses
  `ListeningReviewService.exportRegistry()`. Add that exact output root to
  `.gitignore`; reject every other destination and the canonical realpaths of
  `.git`, `src`, `docs`, `content-packs`, `prisma`, `public`, and
  `node_modules`.
- Cleanup script defaults to `--dry-run`, reports only bounded IDs/counts, and has no destructive mode in PR21A.

- [ ] **Step 1: Write failing exporter tests**

Test missing/invalid actor/session args, non-admin actor, non-finalized session,
stale snapshot, deterministic bytes/hash, direct JSON parse, zero stderr/banner
when run via `npm run --silent`, and complete sentinel non-disclosure. Prove it
never imports content or mutates session state. For destination mode, prove a
parent-symlink swap cannot redirect output into a protected directory;
authorization, stale, non-finalized, and dependency failures leave neither a
target nor temporary file; a valid immediate retry succeeds; an existing
destination is preserved; and `EEXIST`/other filesystem errors return bounded
export errors without overwriting output.

- [ ] **Step 2: Write failing retention reporter tests**

Inject times around the 24-hour and 12-month boundaries. For the 12-month
policy, parameterize leap day, February, a 30-day month, and a 31-day month,
with assertions immediately before, exactly at, and immediately after each
calendar-clamped cutoff. Require deterministic candidate ordering, no active
submitted evidence candidate, no path/URL/token output, and no call to
`store.delete()` or any other deletion function.

- [ ] **Step 3: Run RED**

Run both script test files. Expected: FAIL because scripts are missing.

- [ ] **Step 4: Implement scripts and package commands**

Add:

```json
"review:listening:export": "tsx -r tsconfig-paths/register scripts/export-listening-review-registry.ts",
"review:listening:retention": "tsx -r tsconfig-paths/register scripts/cleanup-listening-review-orphans.ts"
```

The retention command prints `mode=DRY_RUN` and cannot delete in PR21A. Compute
the 12-month cutoff through a pure calendar-month subtraction helper with
last-day clamping; do not use `Date#setUTCMonth`.

For an explicit output path, implement this race-resistant sequence exactly:

1. resolve and validate the destination against protected directories;
2. create a unique same-directory canonical temporary file with exclusive
   creation and mode `0600`;
3. run service authorization/readiness/export;
4. write and fsync the temporary file;
5. atomically commit with no-overwrite semantics; and
6. close and remove the temporary file on every failure path.

- [ ] **Step 5: Run GREEN**

Run:

```powershell
npm.cmd run test -- scripts/export-listening-review-registry.test.ts scripts/cleanup-listening-review-orphans.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -- package.json scripts/export-listening-review-registry.ts scripts/export-listening-review-registry.test.ts scripts/cleanup-listening-review-orphans.ts scripts/cleanup-listening-review-orphans.test.ts
git commit -m "feat(review): export Listening review readiness safely"
```

### Task 14: Synthetic full-workflow integration and security regression

**Files:**
- Create: `src/lib/listening-review/workflow.integration.test.ts`
- Create: `src/lib/listening-review/security.test.ts`

**Interfaces:**
- Exercises the real pure policies, service, repository fake, evidence fake, view projection, and registry serialization in one test flow.

- [ ] **Step 1: Write the synthetic end-to-end test**

The fixture must:

1. create a session from a cloned synthetic version of the canonical eight-question snapshot;
2. assign two distinct synthetic current admins;
3. start review;
4. submit eight complete content `PASS` revisions with evidence;
5. submit a minimal complete representative delivery set satisfying all 19 requirement codes with fake verified evidence;
6. advance to `READY_FOR_SIGN_OFF`;
7. finalize after a fresh identical snapshot read;
8. export twice and require byte-identical JSON/hash; and
9. recursively reject all private sentinel keys/values.

- [ ] **Step 2: Write the adversarial security matrix**

Include feature off, unauthenticated, learner, unassigned admin, cross-session IDs, same-role forgery, same-user dual role, stale hash, version race, idempotency replay with altered body, missing evidence, forged verified metadata, malicious note/filename, getter/proxy payload, provider failure, database failure, physical-label forgery, incomplete matrix, and direct attempt to finalize.

- [ ] **Step 3: Run the integration and security tests**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/workflow.integration.test.ts src/lib/listening-review/security.test.ts
```

Expected: PASS. Any failure identifies a missing boundary; do not weaken an
assertion to obtain GREEN.

- [ ] **Step 4: Return failures to the owning task**

If Step 3 fails, stop Task 14, reopen the owning earlier task, patch only the
module owning the failed invariant, add its focused regression, commit the
bounded fix with explicit paths, and re-review that task before resuming Task
14. Preserve every published interface.

- [ ] **Step 5: Run GREEN plus adjacent regressions**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review src/app/api/admin/listening-review src/app/admin/listening-review src/components/admin/listening-review src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningQuestion.test.tsx src/lib/dto/learner-security.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -- src/lib/listening-review/workflow.integration.test.ts src/lib/listening-review/security.test.ts
git commit -m "test(review): verify complete Listening review workflow"
```

### Task 15: Document operation, security, and follow-on boundaries

**Files:**
- Create: `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md`
- Modify: `docs/PHASE_2_CONTENT_QA_WORKFLOW.md`
- Modify: `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md`
- Modify: `handoff.md`
- Test: `src/lib/listening-review/documentation.test.ts`

**Interfaces:**
- Documents exact implemented commands, flags, migration non-application, fake/Preview evidence distinction, retention, roles, matrix, PR21B, and PR22.

- [ ] **Step 1: Write failing documentation contract tests**

Assert current docs contain:

- exact flag and default-off/production-404 behavior;
- exact canonical pack and 8-question count;
- distinct reviewer roles and no-real-name public policy;
- append-only revisions and stale hash invalidation;
- full 19-code delivery coverage list and physical-device rule;
- evidence types/limits/private headers/retention;
- synthetic-only PR21A claim;
- no real DB migration/store provisioning/import/publication/deployment;
- PR21B real review and PR22 controlled staging boundaries; and
- no statement that all eight questions are approved or release-ready.

- [ ] **Step 2: Run RED**

Run: `npm.cmd run test -- src/lib/listening-review/documentation.test.ts`

Expected: FAIL because documentation is absent.

- [ ] **Step 3: Write documentation using measured implementation evidence**

Record only commands actually run and observed counts/hashes. Explain that Private Blob code exists but no store was provisioned or accessed. Explain that the additive migration was inspected/generated but not applied to a real database. Preserve PR20 historical audit values as historical.

- [ ] **Step 4: Run GREEN and timeline scans**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review/documentation.test.ts
git grep -n -E "release.ready|human sign.off|Private Blob|LISTENING_REVIEW_WORKFLOW_ENABLED" -- docs handoff.md
```

Expected: PASS; every present-tense claim is scoped to PR21A synthetic workflow evidence.

- [ ] **Step 5: Commit**

```powershell
git add -- docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md docs/PHASE_2_CONTENT_QA_WORKFLOW.md docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md handoff.md src/lib/listening-review/documentation.test.ts
git commit -m "docs(review): document Listening review workflow"
```

### Task 16: Final verification, review, and branch handoff

**Files:**
- Modify only for independently verified defects: PR21A scoped files
- Do not modify: `walkthrough.md`, Listening content/media, learner routes/DTOs, import/publication production code

**Interfaces:**
- Produces final local evidence and a clean review handoff; performs no provider/database/deployment/integration action.

- [ ] **Step 1: Verify identity and scope before tests**

Run:

```powershell
$AllowedPaths = @(
  ".env.example", ".gitignore", "package.json", "package-lock.json", "prisma/schema.prisma",
  "prisma/migrations/20260813010000_add_listening_review_workflow",
  "src/lib/listening-review", "src/app/api/admin/listening-review",
  "src/app/admin/listening-review", "src/components/admin/listening-review",
  "src/app/admin/page.tsx", "scripts/export-listening-review-registry.ts",
  "scripts/export-listening-review-registry.test.ts", "scripts/cleanup-listening-review-orphans.ts",
  "scripts/cleanup-listening-review-orphans.test.ts", "docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md",
  "docs/PHASE_2_CONTENT_QA_WORKFLOW.md", "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md", "handoff.md"
)
git branch --show-current
git merge-base HEAD main
git diff --cached --name-only -- $AllowedPaths
git status --short --branch --untracked-files=no
git diff --name-only edd163a1bfb141bf743785ceaa21760bcd295ff1..HEAD -- $AllowedPaths
```

Expected: correct PR21A branch/worktree, empty scoped index before verification
work, only planned allowlisted files changed, protected `walkthrough.md`
unread and unenumerated.

- [ ] **Step 2: Run the complete focused matrix**

Run:

```powershell
npm.cmd run test -- src/lib/listening-review src/app/api/admin/listening-review src/app/admin/listening-review src/components/admin/listening-review scripts/export-listening-review-registry.test.ts scripts/cleanup-listening-review-orphans.test.ts src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningQuestion.test.tsx src/lib/dto/learner-security.test.ts
```

Expected: all focused files pass with zero new skips.

- [ ] **Step 3: Run repository-wide verification**

Run:

```powershell
npm.cmd run test
npm.cmd run typecheck
npm.cmd run lint
```

Expected: all pass; only the repository's documented pre-existing skips remain.

- [ ] **Step 4: Inspect and validate the migration without applying it**

Run:

```powershell
npm.cmd run prisma:generate
npm.cmd exec prisma -- validate
$AllowedPaths = @(".env.example", ".gitignore", "package.json", "package-lock.json", "prisma/schema.prisma", "prisma/migrations/20260813010000_add_listening_review_workflow", "src/lib/listening-review", "src/app/api/admin/listening-review", "src/app/admin/listening-review", "src/components/admin/listening-review", "src/app/admin/page.tsx", "scripts/export-listening-review-registry.ts", "scripts/export-listening-review-registry.test.ts", "scripts/cleanup-listening-review-orphans.ts", "scripts/cleanup-listening-review-orphans.test.ts", "docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md", "docs/PHASE_2_CONTENT_QA_WORKFLOW.md", "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md", "handoff.md")
git diff --check edd163a1bfb141bf743785ceaa21760bcd295ff1..HEAD -- $AllowedPaths
```

Expected: Prisma generation/validation and diff check pass. Do not run deploy/dev migration.

- [ ] **Step 5: Run a synthetic unreachable production build**

Run in a fresh PowerShell window so the synthetic environment disappears when
the command exits:

```powershell
powershell.exe -NoProfile -Command {
  $env:NODE_ENV = "production"
  $env:VERCEL_ENV = "preview"
  $env:DATABASE_URL = "postgresql://synthetic:synthetic@127.0.0.1:1/englishphile_build?connect_timeout=1"
  $env:DIRECT_URL = "postgresql://synthetic:synthetic@127.0.0.1:1/englishphile_build?connect_timeout=1"
  $env:SESSION_SECRET = "synthetic-build-session-secret-32-bytes-minimum"
  $env:CRON_SECRET = "synthetic-build-cron-secret-32-bytes-minimum"
  $env:OWNER_EMAIL = "owner@build.invalid"
  $env:NEXT_PUBLIC_APP_URL = "http://127.0.0.1:3000"
  $env:CLOUDFLARE_ACCOUNT_ID = ""
  $env:CLOUDFLARE_API_TOKEN = ""
  $env:LISTENING_REVIEW_WORKFLOW_ENABLED = "0"
  Remove-Item Env:BLOB_READ_WRITE_TOKEN -ErrorAction SilentlyContinue
  npm.cmd run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($LASTEXITCODE -ne 0) { throw "Synthetic production build failed." }
```

Expected: build succeeds; any database attempt fails against synthetic loopback only; no real database/provider is contacted; disabled review routes do not require Blob configuration.

- [ ] **Step 6: Run encoding and residue checks**

Run:

```powershell
$Base = "edd163a1bfb141bf743785ceaa21760bcd295ff1"
$AllowedPaths = @(
  ".env.example", ".gitignore", "package.json", "package-lock.json", "prisma/schema.prisma",
  "prisma/migrations/20260813010000_add_listening_review_workflow",
  "src/lib/listening-review", "src/app/api/admin/listening-review",
  "src/app/admin/listening-review", "src/components/admin/listening-review",
  "src/app/admin/page.tsx", "scripts/export-listening-review-registry.ts",
  "scripts/export-listening-review-registry.test.ts", "scripts/cleanup-listening-review-orphans.ts",
  "scripts/cleanup-listening-review-orphans.test.ts", "docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md",
  "docs/PHASE_2_CONTENT_QA_WORKFLOW.md", "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md", "handoff.md"
)
$Utf8Strict = [System.Text.UTF8Encoding]::new($false, $true)
$TextExtensions = @(".ts", ".tsx", ".js", ".json", ".md", ".sql", ".prisma", ".example")
$ChangedText = @(git diff --name-only --diff-filter=ACM "$Base..HEAD" -- $AllowedPaths) | Where-Object {
  $TextExtensions -contains [IO.Path]::GetExtension($_)
}
foreach ($File in $ChangedText) {
  $Bytes = [IO.File]::ReadAllBytes((Join-Path (Get-Location) $File))
  if ($Bytes.Length -ge 3 -and $Bytes[0] -eq 0xEF -and $Bytes[1] -eq 0xBB -and $Bytes[2] -eq 0xBF) { throw "BOM: $File" }
  if ($Bytes -contains 0) { throw "NUL: $File" }
  try { $Text = $Utf8Strict.GetString($Bytes) } catch { throw "Invalid UTF-8: $File" }
  if ($Bytes.Length -eq 0 -or $Bytes[-1] -ne 0x0A) { throw "Missing final newline: $File" }
  if ($Text -match '(?m)[ \t]+$') { throw "Trailing whitespace: $File" }
}
$Added = @(git diff --unified=0 "$Base..HEAD" -- $AllowedPaths) | Where-Object { $_ -match '^\+(?!\+\+)' }
$Forbidden = $Added | Select-String -Pattern '\.only\b|\.skip\b|\bas any\b|:\s*any\b|<any>|eslint-disable|@ts-ignore|@ts-expect-error|console\.(log|debug)|\b(TODO|TBD|FIXME)\b|\.blob\.vercel-storage\.com|BLOB_READ_WRITE_TOKEN\s*=\s*["''][^"'']+'
if ($Forbidden) { $Forbidden | ForEach-Object { Write-Host $_ }; throw "Added-line residue found." }
git diff --check "$Base..HEAD" -- $AllowedPaths
if ($LASTEXITCODE -ne 0) { throw "Diff check failed." }
```

Expected: no output from the residue scan and no encoding/diff failure.

- [ ] **Step 7: Request independent code review**

Invoke `superpowers:requesting-code-review` over only the explicit `AllowedPaths`
from Step 1, never an unrestricted base-to-HEAD range. Require explicit review
of authorization order, database constraints, append-only semantics, stale
hashes, Blob client-token scope, server re-verification, IDOR, disclosure,
delivery matrix, feature flag, migration non-application, and protected
artifacts. The reviewer must not read or enumerate `walkthrough.md`.

- [ ] **Step 8: Address findings additively**

Use `superpowers:receiving-code-review`. Fix concrete findings in new commits; never amend or rewrite reviewed task history. Re-run the smallest focused gate after each fix and repeat scoped review until clean.

- [ ] **Step 9: Re-run verification before claiming completion**

Invoke `superpowers:verification-before-completion` and repeat Steps 2–6 on the final HEAD. Record fresh observed test counts, build result, and exact changed-file scope; do not reuse earlier output.

- [ ] **Step 10: Commit any final verification-only documentation update**

If measured counts/hashes changed, patch only the relevant PR21A documentation, rerun documentation tests/diff check, and commit:

```powershell
git add -- docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md docs/PHASE_2_CONTENT_QA_WORKFLOW.md docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md handoff.md
git commit -m "docs(review): record PR21A verification evidence"
```

If no tracked file changed, create no empty commit.

- [ ] **Step 11: Offer branch completion choices**

Invoke `superpowers:finishing-a-development-branch`. Present merge/PR/keep/discard choices. Do not commit, push, open a PR, merge, migrate, provision Blob, deploy, import, publish, or delete without the user's explicit choice and authorization.
