# Phase 2 PR21A Listening Review Workflow — Design

**Date:** 2026-08-13

**Status:** Approved committed specification

**Canonical base:** `edd163a1bfb141bf743785ceaa21760bcd295ff1`

**Target implementation branch:** `phase2/21a-listening-review-workflow`

## 1. Purpose

PR21A adds a bounded, admin-only workflow for collecting and preserving human
review decisions for the eight questions and two media assets in
`phase2-listening-pilot-001`.

The workflow supports two independent review responsibilities:

1. a content owner reviews linguistic correctness, answer defensibility,
   explanation quality, and question-by-question readiness; and
2. a different human reviews playback, browser/device behavior, and
   accessibility.

PR21A builds and verifies the workflow using synthetic review sessions. It does
not perform the real human sign-off, mark the Listening pilot release-ready,
import or publish the pack, modify learner behavior, or provision production
infrastructure. Real evidence and final decisions belong to PR21B. Controlled
staging import and publication consideration belong to PR22.

## 2. Current State and Evidence Boundary

The canonical base already contains the PR20 Listening pilot:

- two `NEEDS_REVIEW` Listening problems;
- eight questions, four `LISTENING_MCQ` and four
  `LISTENING_SHORT_ANSWER`;
- two versioned VOA MP3 files;
- normalized transcript artifacts and repository rights evidence;
- fail-closed playback, scoring, import, QA, publication, and post-submission
  transcript boundaries.

Every pilot item remains `PENDING_HUMAN_SIGN_OFF`. PR20 repository evidence is
not a substitute for human linguistic, playback, accessibility, calibration,
or publication approval.

PR21A may prove workflow behavior with synthetic accounts, decisions, evidence,
and storage adapters. It must not claim that a real reviewer completed any
check or that the pilot is ready for release.

## 3. Approved Product Decisions

### 3.1 Review roles

- `CONTENT_REVIEWER`: reviews each of the eight questions individually.
- `DELIVERY_REVIEWER`: reviews representative playback and accessibility
  coverage across the required delivery matrix.
- Public artifacts identify reviewers by immutable reviewer code and role, not
  by a real name.
- Database records retain the authenticated `userId` for authorization and an
  immutable reviewer-code/role snapshot for auditability.
- One user cannot fill both roles in the same review session.

### 3.2 Decision states

Every submitted content or delivery revision has exactly one result:

- `PASS`
- `NEEDS_CHANGES`
- `BLOCKED`

`NEEDS_CHANGES` and `BLOCKED` prevent readiness. If content changes after a
decision, its hash changes, the prior decision becomes stale, and the item must
be reviewed again.

### 3.3 Release-readiness rule

A session can become ready for sign-off only when:

- all eight current question hashes have an effective content-review `PASS`;
- all required delivery-matrix cells have an effective delivery-review
  `PASS`;
- every effective `PASS` question review and delivery check has at least one
  verified evidence attachment;
- the session pack hash and Git commit remain current;
- the content and delivery reviewers are distinct authenticated users; and
- no effective decision is `NEEDS_CHANGES`, `BLOCKED`, stale, or incomplete.

PR21A exercises this rule only with synthetic fixtures. PR21B performs the real
review and produces the final release-readiness registry.

## 4. Scope

### 4.1 Included in PR21A

- Additive Prisma migration and normalized review-workflow models.
- Canonical repository snapshot and SHA-256 binding service.
- Append-only review revisions and deterministic effective-state calculation.
- Reviewer assignment with hard separation of duties.
- Private evidence abstraction with a Vercel Private Blob implementation.
- Authenticated evidence upload and download routes.
- Listening-pilot-specific three-pane admin review desk.
- Delivery coverage verifier for the approved matrix.
- Deterministic finalized-session public registry exporter.
- Feature flags, authorization, security tests, workflow tests, and operating
  documentation.
- Synthetic end-to-end verification of the complete workflow.

### 4.2 Explicitly excluded from PR21A

- Real review of the eight questions or two assets.
- Real reviewer names in repository or public output.
- A real `release-ready` claim for the Listening pilot.
- Content, answer, transcript, media, or rights-evidence edits, except isolated
  synthetic test fixtures.
- Import, publication, migration of real data, seed, or deployment.
- Learner-facing route, DTO, player, scorer, or transcript behavior changes.
- Automatic creation or connection of a Vercel Blob store.
- A generic review platform for other packs or question families.
- Browser or screen-reader certification from automated tests.
- PR22 staging import or publication work.

## 5. Architecture

```text
Canonical repository pack
  (Git SHA + pack hash + 8 question hashes)
                |
                v
Listening review workflow service
  (authorization, assignments, append-only revisions,
   stale detection, coverage, state transitions)
        |                              |
        v                              v
PostgreSQL review records       Private evidence adapter
                                (Vercel Private Blob in Preview)
        |                              |
        +---------------+--------------+
                        v
               Admin review desk
                        |
                        v
          Deterministic public registry export
          (only after a finalized real session in PR21B)
```

### 5.1 Canonical source reader

The service reads only the allowlisted repository pack
`phase2-listening-pilot-001` from the deployed application bundle. It does not
accept an arbitrary uploaded pack or treat database content as the canonical
review source.

Session creation records:

- canonical Git commit SHA;
- pack ID;
- canonical pack SHA-256;
- ordered question IDs and SHA-256 values; and
- the contract version used to compute the snapshot.

Canonicalization must be deterministic and tested. A session cannot silently
float to later repository content.

The canonical snapshot contains **exactly eight** Listening questions in the
declared repository order. Readiness rejects a snapshot with seven, nine,
duplicate, missing, or reordered questions. Snapshot equivalence is exact and
covers the pack ID, pack hash, Git SHA, ordered question IDs, and the question
hash at each ordered position; matching only a pack hash or a set of IDs is not
sufficient.

### 5.2 Workflow service

One server-only service owns:

- session creation and transitions;
- reviewer assignment and separation of duties;
- decision submission and revision numbering;
- evidence binding;
- stale-content detection;
- delivery coverage evaluation; and
- finalized public-registry projection.

Pages and route handlers call this service rather than duplicating state or
authorization rules.

### 5.3 Evidence service

Evidence binaries live in Vercel Private Blob. PostgreSQL stores bounded
metadata, hashes, and provider-neutral object pathnames only. Raw private Blob
URLs and Blob credentials are never persisted in public output or sent to the
browser.

Local development and tests use a deterministic fake adapter. Using a real
Preview Blob store requires a separately authorized infrastructure action.

## 6. Data Model

PR21A uses normalized models rather than a review JSON blob.

### 6.1 `ReviewSession`

Required fields include:

- primary key;
- pack ID;
- canonical Git SHA;
- canonical pack hash;
- contract version;
- state;
- creator user ID;
- optimistic-concurrency version;
- created, updated, finalized, and voided timestamps where applicable.

Session states:

- `DRAFT`
- `IN_REVIEW`
- `READY_FOR_SIGN_OFF`
- `FINALIZED`
- `VOID`

### 6.2 Reviewer assignments

A normalized assignment record binds one session role to:

- authenticated user ID;
- immutable public reviewer code;
- immutable role snapshot; and
- assignment timestamp and assigning admin.

The database and service both reject assigning the same user to both roles in
one session. The database has unique constraints equivalent to both
`(sessionId, role)` and `(sessionId, reviewerUserId)`, so the latter prevents
dual-role occupancy even under concurrent assignment transactions.

### 6.3 `QuestionReview`

Each record binds:

- session ID;
- question ID and reviewed question hash;
- review kind `CONTENT`;
- monotonic revision number;
- result;
- bounded structured checklist;
- bounded reviewer note;
- reviewer user ID plus immutable reviewer-code/role snapshot; and
- submission timestamp.

Submitted rows are immutable. A correction creates the next revision. No
update or delete path exists for a submitted decision.

### 6.4 `DeliveryCheck`

Each record binds:

- session ID;
- asset identity;
- question type and learner flow represented;
- browser, operating system, device class, and environment;
- assistive technology where applicable;
- monotonic revision, result, checklist, and note;
- reviewer identity snapshot; and
- submission timestamp.

The environment is one of:

- `PHYSICAL`
- `CLOUD_DEVICE`
- `EMULATED`

An emulated record cannot satisfy a physical-device requirement.

### 6.5 `EvidenceRef`

Each evidence record links to exactly one submitted question-review or
delivery-check revision and stores:

- server-generated provider pathname;
- SHA-256;
- verified MIME type;
- verified byte length;
- bounded evidence type;
- uploader user ID;
- upload and verification timestamps; and
- retention status.

It does not store a public URL. Evidence bound to a submitted revision is never
silently replaced or deleted.

### 6.6 Persistence invariants

Every workflow table with timestamps represents `createdAt` and `updatedAt`
consistently in Prisma and SQL: Prisma uses `@default(now())` and `@updatedAt`
(or one documented exact equivalent), and SQL supplies the matching
`DEFAULT CURRENT_TIMESTAMP` plus an update-time trigger where the database
must maintain the value. Schema and migration tests compare both layers.

The migration declares every foreign-key target and action explicitly. Session
to creator/finalizer/voider user references, assignment to session/reviewer/
assigner references, submitted decision to session/reviewer references, upload
to session/uploader references, evidence to its session/reviewer/upload/single
submitted-decision target, and idempotency to actor/session references all use
`RESTRICT`. No immutable decision or evidence relationship uses cascade
deletion. Database triggers reject `UPDATE` and
`DELETE` for every submitted immutable model: question reviews, delivery
checks, and evidence references.

### 6.7 Durable idempotency

`ListeningReviewIdempotency` stores the authenticated actor ID, a non-empty
action name, nullable session ID, idempotency key, SHA-256 request digest,
bounded serialized original result, created/completed timestamps, and the
minimal status needed to reserve/complete a mutation. A database uniqueness
constraint equivalent to `(actorUserId, idempotencyKey)` makes the key global
to that actor, including session creation where no session yet exists. The
service compares the action/session/payload digest before mutable checks;
completed matching records replay their original result, while mismatches return
the bounded conflict.

## 7. State Machine and Append-Only Semantics

Allowed session transitions:

```text
DRAFT -> IN_REVIEW -> READY_FOR_SIGN_OFF -> FINALIZED
  |          |                |
  +----------+----------------+-> VOID
```

`FINALIZED` is terminal. `VOID` is terminal. Only the creator or an explicitly
authorized admin may void an eligible session.

Transition rules:

- `DRAFT -> IN_REVIEW` requires both distinct reviewers and a current canonical
  snapshot.
- `IN_REVIEW -> READY_FOR_SIGN_OFF` requires complete current content and
  delivery passes plus required verified evidence.
- `READY_FOR_SIGN_OFF -> FINALIZED` re-runs all hash, assignment, evidence, and
  coverage checks in the same transaction.
- Any stale hash or non-pass effective decision prevents forward movement.
- Concurrent writes use optimistic version checks and fail with a conflict;
  they never overwrite a newer revision.
- Mutation order is exact: current actor/admin authorization, then idempotency
  replay/conflict lookup, then mutable session/snapshot/version/state checks,
  then mutation. Replay lookup never precedes current-actor authentication.
- An identical committed replay returns its original bounded result even if
  mutable prerequisites later changed. The same key with an altered request
  digest returns a bounded idempotency conflict and performs no mutation.

The effective decision is the newest valid submitted revision for the exact
current hash and required role. Historical revisions remain queryable by
authorized admins but never count as current once superseded or stale.

## 8. Authorization and Disclosure Boundaries

### 8.1 Route and action authorization

Every browser-initiated page, route handler, server action, upload intent,
evidence read, and export entry point calls `requireAdmin()` server-side before
reading workflow data. A feature flag is an availability control, not
authorization.

The Vercel Blob upload-completion webhook is the sole exception because it has
no browser session. It must pass the SDK's cryptographic callback-signature
verification and match a previously authorized, unexpired, opaque upload intent.
The callback may only mark that upload as ready for server re-verification; it
cannot submit a review, create an `EvidenceRef`, transition a session, or read
unrelated workflow data.

The workflow is enabled only in local development and an explicitly configured
Preview review environment. With the flag off, production routes return 404 and
perform no workflow query.

The service derives user identity, reviewer role, session state, and canonical
hashes server-side. Client-supplied identity, role, revision, hash, object path,
or state transition is never trusted.

### 8.2 Reviewer permissions

- Only the session creator may assign or replace reviewers while the session is
  `DRAFT`; assignments become immutable when the session enters `IN_REVIEW`.
- A content reviewer may submit content decisions only for their assigned
  session.
- A delivery reviewer may submit delivery checks only for their assigned
  session.
- An admin who is not the assigned reviewer cannot forge that reviewer's
  decision.
- Evidence reads require authorization to the owning session and revision.
- Session IDs, review IDs, and evidence IDs are checked for ownership to prevent
  IDOR access.

### 8.3 Learner and public boundaries

PR21A adds no learner import. No learner page receives review workflow data,
transcripts, answers, reviewer identities, private evidence, or provider
metadata.

The deterministic public registry projection contains only bounded release
facts such as pack/hash identities, reviewer codes and roles, effective result
summaries, timestamps, and coverage labels. It excludes:

- user IDs and real names;
- private object paths or URLs;
- private notes and checklist free text;
- transcript text, answers, explanations, and raw question metadata;
- provider credentials and retention internals.

## 9. Evidence Upload and Retrieval

### 9.1 Allowed evidence

| Type | MIME | Maximum size |
|---|---|---:|
| Image | `image/png`, `image/jpeg`, `image/webp` | 10 MiB |
| Text | `text/plain`, `application/json` | 5 MiB |
| Video | `video/mp4`, `video/webm` | 100 MiB |

Empty files, unsupported types, executable content, MIME/signature mismatch,
oversized files, invalid hashes, and ambiguous polyglot content fail closed.
The only accepted MIME values are `image/png`, `image/jpeg`, `image/webp`,
`text/plain`, `application/json`, `video/mp4`, and `video/webm`.

### 9.2 Upload flow

1. An authenticated assigned reviewer requests an upload intent for a specific
   draft decision.
2. The server creates an opaque, server-generated pathname under the session
   namespace.
3. The client uploads to the private store without learning a reusable store
   credential.
4. The signed completion callback matches the previously authorized upload
   intent but creates no submitted review or evidence binding.
5. The server reads the private object and verifies physical containment,
   byte length, detected MIME/signature, and SHA-256.
6. A review submission supplies only verified upload IDs. In one database
   transaction, the service creates the immutable decision revision and binds
   at least one verified upload as an `EvidenceRef` to that new revision.
7. A Blob or database failure leaves no partial submitted decision.

Authenticated download routes stream verified bytes with:

- `Cache-Control: private, no-store`;
- `X-Content-Type-Options: nosniff`;
- a bounded content disposition; and
- no raw provider error or URL disclosure.

Every `PASS` submission requires at least one verified upload. Evidence is
optional for `NEEDS_CHANGES` and `BLOCKED`, but those results require a non-empty
reviewer note. Orphan uploads are eligible for cleanup after 24 hours. Evidence
attached to a submitted revision is immutable.

### 9.3 Hostile-input parser contract

All six mutation parsers produce cloned, bounded, own-data-only output and
reject accessors without invoking them, inherited properties, throwing proxies,
unknown keys, duplicate IDs, invalid enums, and later caller mutation. Reviewer
codes match `^[A-Z][A-Z0-9_-]{2,31}$`. The create-session command is exactly
`{ idempotencyKey }`; assignment is exactly `{ sessionId, role, reviewerUserId,
reviewerCode, expectedVersion, idempotencyKey }`; transition is exactly
`{ sessionId, action: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID",
expectedVersion, idempotencyKey }`; and upload intent is exactly `{ sessionId,
targetKind, targetKey, evidenceKind, declaredMimeType, idempotencyKey }`.
Question-review and delivery-check commands remain their separately declared
bounded command shapes.

## 10. Delivery Coverage Contract

Delivery review is representative rather than an eight-question cross product.
The effective set must collectively cover:

- both Listening assets;
- both question types (`LISTENING_MCQ` and `LISTENING_SHORT_ANSWER`);
- practice, diagnostic, and contest flows;
- Chrome, Edge, Firefox, and Safari;
- Android and iOS;
- at least one physical Android device;
- at least one physical iPhone or iPad;
- a cloud-device run;
- NVDA on Windows;
- VoiceOver on macOS or iOS; and
- TalkBack on Android.

Each check records its environment truthfully. Cloud-device and emulated checks
may add evidence but cannot satisfy either physical-device minimum.

Required delivery checklists cover:

- playback starts only after user action and never autoplays;
- player labels and descriptions are announced meaningfully;
- keyboard and touch controls are operable;
- answer controls remain usable while playback is available;
- runtime media failure removes or disables answer controls and exposes a fixed
  accessible unavailable status;
- transcript remains absent during the attempt;
- authorized post-submission transcript review behaves as designed; and
- no private evidence, answer, transcript, or provider detail leaks into an
  unauthorized response.

The coverage verifier is deterministic and explains every missing matrix cell.

## 11. Admin Review Desk

### 11.1 Layout

The desktop-first page uses three panes:

1. **Left navigator** — exactly eight questions with question ID, review status,
   stale indicator, and abbreviated hash; delivery coverage is a separate
   section.
2. **Center workspace** — focused question or delivery check using the shared
   safe Listening playback presentation.
3. **Right evidence panel** — upload controls, verified evidence metadata, and
   immutable evidence attached to submitted revisions.

On narrower screens, the panes stack without dropping status, checklist, or
evidence information.

### 11.2 Content-review workspace

An authorized assigned content reviewer may see the canonical transcript,
options, answers, and explanation needed for review. These fields remain on the
admin-only server boundary and are not reused from a learner DTO.

The reviewer completes a structured checklist, optional bounded note, evidence
requirements, and one of the three result states. `PASS` remains disabled until
all required fields and evidence are satisfied.

The UI does not edit canonical pack content. Selecting `NEEDS_CHANGES` leads to
a repository correction; the resulting new hash invalidates the old review.

### 11.3 Delivery-review workspace

The delivery reviewer sees required and completed matrix cells, environment
labels, device/assistive-technology fields, checklist, notes, and evidence.
Physical-device requirements are explicit and cannot be satisfied by changing
the environment label on an existing cloud or emulator record.

### 11.4 Interaction rules

- Native controls and keyboard navigation are preferred.
- Status messages use semantic live regions where appropriate.
- Form controls have unique stable labels and descriptions.
- No autoplay is introduced.
- Runtime media failure suppresses answer controls.
- Unsaved drafts prompt before navigation.
- A stale snapshot disables submission and explains the required refresh.
- Concurrency conflicts preserve the user's draft and offer a safe reload.
- Hostile notes and filenames render as text; no raw HTML is used.

### 11.5 Atomic source and draft contract

One canonical-source operation parses the same repository file bytes once and
derives both snapshot metadata/hashes and the bounded canonical review DTO.
Before any private decision or evidence query, the server compares the stored
session snapshot against that atomic source. A change to answer, explanation,
transcript, order, cardinality, question ID, or question hash returns a bounded
discriminated `STALE` result and performs zero private queries. The view
contract is `CURRENT`, `STALE`, or `SUMMARY_ONLY`; `STALE` and `SUMMARY_ONLY`
never expose private review content.

Server Actions never generate a fallback UUID at submit time. Each new form or
draft creates one valid idempotency key before its first submit and preserves it
for retries; missing or malformed keys reject before the service call. Content
draft state (decision, checklist, note, verified upload IDs, review key, and
upload key) is isolated per question, and the equivalent state is isolated per
delivery cell. Changing to a different question/cell first asks about a dirty
draft: declining preserves the exact state, while accepting creates one fresh,
clean candidate draft with fresh keys. Selecting the same cell is a no-op;
successful submission is the explicit clean boundary; actual field callbacks,
not inferred render state, mark drafts dirty. Submitted history stays visible
but immutable.

## 12. Public Registry Export

The exporter accepts only a `FINALIZED` session and recomputes readiness from
stored immutable revisions and the current canonical snapshot. It emits stable
key and array ordering so equivalent runs are byte-identical.

For a file destination, the only permitted existing canonical parent is the
ignored local directory `<workspace>/.local/listening-review-exports`; every
other repository directory is protected, including `.git`, `src`, `docs`,
`content-packs`, `prisma`, `public`, and `node_modules`. The exporter resolves
and validates that physical parent before creating a unique same-directory
canonical temporary file with exclusive creation and mode `0600`, then runs service
authorization/readiness/export. It writes and fsyncs that temporary file and
commits it with atomic no-overwrite semantics. Every failure closes and removes
the temporary file. Existing destinations are preserved; `EEXIST` and other
filesystem errors map to bounded export errors. Stdout output remains
deterministic and banner-free under `npm run --silent`.

PR21A tests this exporter using synthetic finalized data. It must not commit a
registry claiming that the real Listening pilot is approved. PR21B runs the
actual review, finalizes the real session, and commits the bounded registry.

Any later canonical content change invalidates the real registry's applicability
until a new session and review are completed.

## 13. Failure Handling

- Canonical hash mismatch: mark affected decisions stale and block transitions.
- Missing or malformed repository pack: fail session creation or refresh closed.
- Duplicate or reordered submission: enforce revision uniqueness and
  idempotency.
- Database unavailable: return a bounded error and preserve prior state.
- Blob unavailable: do not create a verified evidence reference or submitted
  decision.
- Upload verification mismatch: quarantine/orphan the object and report a
  bounded validation error.
- Required evidence missing: disable `PASS` submission or reject it server-side.
- Delivery coverage incomplete: enumerate missing requirements and block
  readiness.
- Accessor-backed, inherited, or malformed API payload: reject without invoking
  getters where the boundary accepts unknown structured data.
- Logging: never log transcripts, answers, private notes, Blob credentials, or
  raw private URLs.

## 14. Retention

- Unbound uploads may be deleted after 24 hours.
- Evidence for an active session is retained.
- Evidence for a finalized or void session is retained for 12 months, after
  which binary purge is permitted by an explicit maintenance action.
- Purging preserves the `EvidenceRef` metadata, SHA-256, MIME, byte length,
  timestamps, and `PURGED` status.
- The public registry contains no private object pathname or retention data.

PR21A implements policy representation and testable cleanup selection. It does
not automatically schedule or execute production deletion.

The 12-month cutoff uses calendar-month subtraction with last-day clamping,
never raw `Date#setUTCMonth`. It is evaluated at exact instants, including leap
days and February/30-day/31-day transitions. PR21A retention tooling is dry-run
only and must never call deletion.

## 15. Migration and Rollout

- Prisma changes are additive; existing learner and content rows are untouched.
- A real migration requires the repository's normal backup and deployment
  procedure. PR21A does not apply it to a real database.
- The feature flag defaults to off.
- Production returns 404 even if the flag is accidentally enabled.
- Local tests use the fake evidence adapter.
- Preview may use Vercel Private Blob only after explicit store provisioning and
  environment authorization.
- No seed, import, publication, or provider mutation is part of implementation
  verification.
- Installing `@vercel/blob@2.8.0` may change only its intended dependency graph;
  unrelated optional-platform selectors and Tailwind/native/WASM lock metadata
  must be preserved, with no broad lockfile regeneration.

## 16. Verification Strategy

### 16.1 Unit tests

- Deterministic canonical pack and question hashing.
- Exact eight-question snapshot cardinality/order/equivalence checks, including
  seven/nine/duplicate/missing/reordered rejection.
- Hash changes create stale decisions.
- State-transition truth table.
- Append-only revision and effective-decision selection.
- Database-enforced concurrent separation-of-duties, timestamp alignment,
  explicit foreign-key actions, and immutable-row update/delete rejection.
- Delivery coverage evaluation and missing-cell explanations.
- All six hostile-input parser output contracts and no-getter/no-mutation
  behavior.
- Evidence MIME, signature, size, hash, and retention selection, including
  JPEG trailing payload, WebM/EBML/`Void` spoofing, valid WebP `VP8X`, MIME/
  extension/kind disagreement, strict UTF-8, bounded streaming, and typed
  Sharp integration without suppression.
- Deterministic public registry serialization and non-disclosure.
- Race-resistant no-overwrite export, cleanup, retry, and calendar-clamped
  retention-boundary behavior.

### 16.2 Integration and security tests

- Every route/action requires an authenticated admin.
- Feature flag off returns 404 without a workflow query.
- Assigned-role enforcement and cross-session IDOR rejection.
- Forged identity, role, hash, revision, state, and object pathname rejection.
- Duplicate submission and replay idempotency.
- Current-actor authorization before idempotency lookup; identical replay after
  mutable prerequisite change; and altered-digest conflict.
- Hostile upload and filename handling.
- Private evidence download authorization and response headers.
- Canonical-content race between form load and submit.
- Transaction failure leaves no partial decision/evidence binding.
- Serialized learner and public outputs exclude all private sentinels.

### 16.3 UI tests

- Keyboard navigation and focus behavior.
- `PASS` gating and required-evidence behavior.
- Stale and concurrency-conflict rendering.
- Runtime playback failure suppresses answer controls.
- Hostile content renders as inert text.
- Unique IDs and accessible status semantics.
- Desktop three-pane and narrow stacked structure.
- Real rendered form handlers and `FormData`/evidence-state behavior for all
  workflow controls, isolated per question/delivery cell, with Vietnamese
  labels and no circular component imports.

### 16.4 Synthetic end-to-end test

The test creates a synthetic session, assigns two distinct synthetic admins,
submits eight synthetic content passes and the complete representative delivery
matrix with fake private evidence, reaches `READY_FOR_SIGN_OFF`, finalizes, and
exports a deterministic non-disclosing registry.

It does not reuse the real Listening pilot to claim real approval.

### 16.5 Repository gates

Implementation completion requires:

- focused workflow/security/UI suites;
- the full test suite;
- typecheck;
- lint;
- production build with approved synthetic unreachable database/provider
  configuration;
- Prisma migration inspection;
- `git diff --check`;
- UTF-8/BOM/NUL/final-newline/trailing-whitespace checks; and
- a final independent security and scope review.

## 17. Acceptance Criteria

PR21A is acceptable only when all of the following are true:

1. Every workflow entry point is admin-authorized and feature-flagged.
2. One user cannot perform both review roles in one session.
3. Submitted decisions and bound evidence are append-only.
4. Content/hash changes invalidate prior decisions and block readiness.
5. The deterministic coverage verifier enforces the full approved matrix,
   including physical Android and iOS requirements.
6. Private evidence is verified server-side and cannot be accessed by IDOR,
   leaked through client DTOs, or exposed in public registry output.
7. Synthetic end-to-end workflow and deterministic export pass.
8. The feature flag remains off by default and production routes remain absent.
9. No learner behavior, Listening content, import, publication, real database,
   real Blob store, or deployment state is changed.
10. `walkthrough.md` and unrelated repository artifacts remain untouched.

## 18. Follow-on Work

### PR21B — Real human review and evidence

- Provision the explicitly authorized Preview evidence store.
- Assign the content and delivery reviewers.
- Review all eight current question hashes.
- Execute and document the full representative delivery matrix.
- Correct any content defects in additive repository commits and re-review all
  invalidated hashes.
- Finalize the real session only after all requirements pass.
- Commit the deterministic bounded public release-readiness registry.

### PR22 — Controlled staging import and publication consideration

- Back up the staging database.
- Apply approved migrations through the normal deployment path.
- Import the reviewed pack into staging with `NEEDS_REVIEW` retained unless a
  separately approved transition says otherwise.
- Re-run QA, preview, playback/range, transcript, authorization, and disclosure
  checks against persisted staging rows.
- Treat publication as a separate explicit human decision; do not infer it from
  structural or review-workflow success alone.

## 19. Explicit Non-Claims

This design does not establish that:

- the eight Listening questions are linguistically approved;
- the media is accessible on any real browser, device, or screen reader;
- a real reviewer has submitted evidence;
- Vercel Private Blob has been provisioned or connected;
- a real database has been migrated or populated;
- the pack is imported, published, diagnostic-eligible, or learner-visible; or
- Preview or Production has been deployed or tested.

Those claims require the later, explicitly authorized work described above.
