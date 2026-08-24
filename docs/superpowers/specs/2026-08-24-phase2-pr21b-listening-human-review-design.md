# Phase 2 PR21B — Listening Human Review Design

Date: 2026-08-24  
Status: Proposed — approved in chat, pending written-spec review  
Repository: `trongquyluong/englishphile`  
Predecessor: PR21A Listening review workflow, merged at `07e475330ff7372071f2e4505222966cdab8a6e6`

## 1. Purpose

PR21B runs the first real human review of the eight-question Listening pilot created in PR20, using the review workflow delivered by PR21A.

The review has two independent dimensions:

1. Content quality: a real English-capable teacher reviews all eight questions.
2. Delivery quality: a separate delivery reviewer verifies playback, interaction, browser, operating-system, physical-device, cloud-device, and assistive-technology behavior.

PR21B is an evidence-gathering and review operation. It does not publish content, promote a Preview deployment to Production, seed/import content into a database, or establish release readiness.

## 2. Scope

### 2.1 In scope

- Correct the impossible representative coverage tuples in a prerequisite PR21A.1.
- Provision an isolated Vercel Preview environment.
- Provision a new isolated Neon PostgreSQL database for Preview.
- Provision a new private Vercel Blob store for Preview evidence.
- Apply the existing Prisma migrations to that Preview database only.
- Register two distinct Preview accounts and promote both to Preview-only `ADMIN`.
- Run one controlled review session lasting approximately three to four hours.
- Review all eight canonical Listening questions.
- Complete all 19 required delivery coverage codes using four feasible representative cells.
- Store minimized evidence privately and verify it through the authenticated server workflow.
- Export and hash the non-sensitive review registry/report.
- Run the retention dry-run and record teardown/fail-closed evidence.

### 2.2 Out of scope

- Production database, Production Blob, Production environment variables, or Production feature enablement.
- Content import, publication, migration rollback, seed, deployment promotion, or PR22 staging.
- Automatic paid plan activation.
- Fabricated evidence, manual database overrides, forced finalization, or weakened gates.
- In-session patching of a content defect discovered by the reviewer.
- Automated deletion of Preview evidence or database state.

## 3. Roles

| Role | Person | Required properties |
|---|---|---|
| Session owner | Project owner | Preview `ADMIN`; owns the review session |
| `DELIVERY_REVIEWER` | Project owner | Same person as session owner; runs device/browser/accessibility checks |
| `CONTENT_REVIEWER` | Independent teacher | Preview `ADMIN`; English-capable; reviews all eight questions independently |

The two reviewers must resolve to distinct database user IDs. The workflow must fail closed if the same user is assigned to both roles.

Both users create fresh accounts in the isolated Preview database. The project owner may reuse the same email string as their Production account because the databases are separate, but no Production account record or credential is copied.

## 4. Prerequisite PR21A.1

The current canonical representative matrix contains physically impossible browser/OS/assistive-technology combinations. PR21B must not begin until a bounded prerequisite PR corrects them.

### 4.1 Exact correction

Change only these browser values in the canonical tuples:

1. Physical iOS + VoiceOver: `EDGE` to `SAFARI`.
2. Physical Windows + NVDA: `SAFARI` to `EDGE`.

### 4.2 Required regression coverage

- Update exact tuple and cell-key expectations.
- Assert that the four feasible cells in Section 8 cover all 19 required coverage codes.
- Reject the old impossible cell keys.
- Add a brief workflow documentation checkpoint.
- Run the focused suite, full suite, typecheck, lint, synthetic unreachable-database build, and `git diff --check`.
- Obtain independent code review before merge.

### 4.3 Isolation

PR21A.1 must not provision a database or Blob store, apply migrations, enable the feature flag, deploy Preview, perform human review, or access Production state.

## 5. Preview Architecture

Use branch `phase2/21b-listening-human-review` after PR21A.1 is merged.

The environment consists of:

- A Vercel Preview deployment of the exact reviewed Git commit.
- A new Neon PostgreSQL database dedicated to PR21B Preview.
- A new Private Vercel Blob store dedicated to PR21B Preview evidence.
- The eight canonical Listening questions read from the deployed repository snapshot.

The Preview database stores only accounts, review session state, assignments, decisions, evidence metadata, idempotency records, and workflow audit state. It does not receive a content-pack import.

Prefer branch-scoped Preview environment variables and resources. If the existing Vercel project cannot prove adequate isolation from Production, use a temporary separate Vercel project for PR21B. If neither arrangement can prove isolation, stop.

## 6. Environment Configuration

Configure only the isolated Preview environment with:

- `DATABASE_URL`
- `DIRECT_URL`
- `SESSION_SECRET`
- `OWNER_EMAIL`
- `NEXT_PUBLIC_APP_URL`
- `LISTENING_REVIEW_WORKFLOW_ENABLED=1`
- `BLOB_READ_WRITE_TOKEN`

`AUTH_SECRET` may remain blank when the documented compatibility fallback is used.

Requirements:

- Generate a unique Preview session secret.
- Do not reuse Production database, Blob, or application secrets.
- Do not paste secret values into chat, Git, reports, screenshots, or command output retained as evidence.
- Confirm free-tier or trial status before provisioning. Stop at any billing or paid-upgrade gate.
- Keep the Production feature flag disabled or absent and verify that the Production review route remains unavailable.

## 7. Provisioning and Migration Runbook

1. Verify PR21A.1 is merged and local/remote `main` agree.
2. Create the PR21B branch from the verified base.
3. Confirm the Vercel project and target environment before any mutation.
4. Provision isolated Neon and Private Blob resources under free-tier/trial limits.
5. Set Preview-only environment variables without printing their values.
6. Apply all existing Prisma migrations using `prisma migrate deploy` against the isolated Preview database only.
7. Confirm migration status includes:
   - `20260813010000_add_listening_review_workflow`
   - `20260822102000_add_listening_evidence_ready_state`
8. Deploy Preview and record the deployed Git SHA.
9. Verify the Preview workflow is available and Production remains fail-closed.
10. Verify Private Blob upload and authenticated retrieval using non-sensitive test evidence, then remove the test object if it is not part of the review record.

Every destructive or provider-mutating command must resolve and display its non-secret target first. Any target ambiguity is a stop condition.

## 8. Feasible Delivery Matrix

The delivery reviewer completes these four cells after PR21A.1:

| Cell | Device | Browser | Assistive technology | Flow | Asset/question mode |
|---|---|---|---|---|---|
| A | Physical Android | Chrome | TalkBack | Practice | Asset 01 / MCQ |
| B | Borrowed physical iPhone or iPad | Safari | VoiceOver | Diagnostic | Asset 02 / short answer |
| C | BrowserStack Android cloud device | Firefox | None required | Contest | Asset 01 / MCQ |
| D | Physical Windows computer | Edge | NVDA | Practice | Asset 02 / short answer |

Together these cells must cover exactly the required set:

`ASSET_01`, `ASSET_02`, `LISTENING_MCQ`, `LISTENING_SHORT_ANSWER`, `FLOW_PRACTICE`, `FLOW_DIAGNOSTIC`, `FLOW_CONTEST`, `BROWSER_CHROME`, `BROWSER_EDGE`, `BROWSER_FIREFOX`, `BROWSER_SAFARI`, `OS_ANDROID`, `OS_IOS`, `PHYSICAL_ANDROID`, `PHYSICAL_IOS`, `CLOUD_DEVICE`, `AT_NVDA_WINDOWS`, `AT_VOICEOVER_MACOS_OR_IOS`, `AT_TALKBACK_ANDROID`.

BrowserStack is supplementary cloud-device evidence and cannot replace the physical iOS cell. If the free trial is unavailable, exhausted, or requests payment, mark the session blocked rather than purchasing access automatically.

## 9. Human Review Procedure

### 9.1 Preflight

Before creating a review session, confirm:

- Correct PR21A.1 code is deployed.
- Deployed Git SHA matches the expected commit.
- Preview database migration status is clean.
- Private Blob upload and authenticated read work.
- Production workflow returns 404/unavailable.
- Two distinct Preview admins exist.
- Physical Windows, Android, borrowed iOS, BrowserStack, NVDA, TalkBack, and VoiceOver are available.

### 9.2 Session setup

1. The owner creates a `DRAFT` session from the canonical eight-question snapshot.
2. Assign anonymous reviewer codes rather than names in exported/public artifacts.
3. Assign the independent teacher as `CONTENT_REVIEWER`.
4. Assign the owner as `DELIVERY_REVIEWER`.
5. Verify role separation and snapshot identity.
6. Transition the session to `IN_REVIEW`.

### 9.3 Content review

For each of the eight questions, the content reviewer independently assesses:

- Audio and transcript agreement.
- Prompt accuracy and clarity.
- Correct answer or accepted-answer variants.
- Distractor quality.
- Explanation quality.
- Dialect, naturalness, ambiguity, and learner suitability.

Each decision must use the workflow’s supported status and include the required evidence. The reviewer must not merely confirm the authored matrix.

### 9.4 Delivery review

For every matrix cell, verify at minimum:

- Correct asset and question mode.
- Playback controls and no autoplay.
- Successful audio start, pause, resume, and replay.
- Answer control operation.
- Runtime media failure remains fail-closed.
- Keyboard/focus behavior where applicable.
- Screen-reader labeling and unavailable-state announcement.
- No transcript disclosure before submission.
- Transcript availability only in the authorized finalized-result context.

## 10. Evidence Handling

- Prefer cropped screenshots for static results.
- Use short recordings only when needed to prove playback, focus order, or a multi-step interaction.
- Remove or obscure email, real name, notifications, account identifiers, device identifiers, unrelated tabs, and personal data before upload.
- Store evidence only in the dedicated Private Blob store.
- The client callback may mark evidence ready for verification but cannot approve it.
- The authenticated server must re-read the object and validate container, MIME, size, and workflow binding before evidence becomes verified.
- Evidence routes must remain admin-authenticated and return `private, no-store` with `X-Content-Type-Options: nosniff`.
- Never place raw Blob URLs, evidence content, credentials, or provider data into Git or the exported registry.

For the borrowed iOS device:

- Disable notification previews.
- Use private browsing if compatible with the flow.
- Do not save credentials.
- Log out after testing.
- Remove temporary screenshots/recordings and relevant site data after the evidence is safely uploaded and verified.

For BrowserStack:

- Do not save credentials in the remote device.
- End the cloud session after testing.
- Confirm no evidence remains exposed in the session interface.

## 11. State and Finalization Rules

Normal lifecycle:

`DRAFT → IN_REVIEW → READY_FOR_SIGN_OFF → FINALIZED`

Finalization is permitted only when all conditions are simultaneously true:

- Snapshot still matches the deployed canonical eight-question content.
- Latest content decisions are 8/8 `PASS`.
- Required delivery coverage is 19/19.
- All required evidence is server-verified.
- Content and delivery reviewers are distinct users.
- No stale version, role conflict, unresolved block, or idempotency conflict exists.

If a reviewer records `NEEDS_CHANGES` or `BLOCKED`:

- Do not edit content inside the review session.
- Do not manually change database state.
- Do not force finalization or lower the gate.
- Export the report.
- Implement the correction through a separate reviewed PR.
- Treat the old session as historical/stale.
- Create a new session against the corrected snapshot and repeat the required review.

All mutating workflow requests must use idempotency keys. A repeated request must replay the original result or return a conflict; it must not create duplicate state.

## 12. Failure and Stop Conditions

Stop immediately if any of the following occurs:

- A free-tier/trial action requests billing or paid activation.
- Preview resource isolation cannot be demonstrated.
- A database URL, Blob token, app URL, or deployment target could point to Production.
- Migration status is unexpected.
- The deployed SHA is wrong.
- The two reviewer IDs are equal.
- Evidence is missing, invalid, unverified, or contains prohibited personal data.
- Coverage is below 19/19.
- A content decision is not `PASS`.
- The snapshot is stale.
- BrowserStack or a required physical device is unavailable.
- An operation returns a version or idempotency conflict that cannot be safely reconciled.

Do not use blind retries. Inspect the failure, preserve evidence, and either safely resume or mark the session blocked.

## 13. Verification Checkpoints

### 13.1 PR21A.1 code verification

- Focused coverage tests.
- Full test suite.
- Typecheck.
- Lint.
- Synthetic unreachable-database production build.
- `git diff --check`.
- Independent review.

### 13.2 PR21B baseline verification

- Confirm the deployed commit and canonical eight-question snapshot.
- Run relevant Listening workflow tests and documentation checks.
- Confirm repository content audit remains deterministic.
- Confirm no content-pack or publication mutation.

### 13.3 Real environment verification

- Migration status from the isolated Preview database.
- Preview authentication and two distinct admin accounts.
- Private upload and authenticated re-read.
- Four delivery matrix cells completed.
- Eight content reviews completed.
- Evidence verification count reconciles with submitted evidence.
- Production route negative check.

### 13.4 Completion verification

- Export parses successfully.
- Export session/snapshot identity matches the deployed commit.
- Review decisions are 8/8 `PASS` for a successful finalization.
- Coverage is 19/19.
- Reviewer separation holds.
- Registry/report SHA-256 is recorded.
- Retention dry-run is recorded.
- Preview feature flag is set to `0` or removed and the workflow becomes unavailable.
- Isolated Preview DB and Blob remain retained for audit unless separately authorized for deletion.

## 14. Deliverables

Commit only non-sensitive artifacts:

1. PR21A.1 code, tests, and brief documentation correction.
2. PR21B human-review report.
3. Redacted Preview provisioning and migration checklist.
4. Eight-question content-review summary using anonymous reviewer codes.
5. Nineteen-code delivery coverage summary.
6. Evidence inventory containing identifiers/status/counts only, not raw URLs or media.
7. Export/registry SHA-256 and parsing result.
8. Retention dry-run report.
9. Teardown/fail-closed proof.
10. Evidence-boundary and non-claims section.

Private evidence remains in Blob. Accounts, workflow state, and evidence metadata remain in the isolated Preview database.

## 15. Success Criteria

### 15.1 Successful PR21B finalization

PR21B may be reported as `FINALIZED + PASS` only when:

- All eight questions pass independent content review.
- All 19 delivery coverage codes are satisfied through the feasible matrix.
- All required evidence is verified.
- The reviewers are distinct.
- The snapshot is current.
- The export/report is complete and hashed.
- Production remained untouched and fail-closed.
- Preview was disabled after evidence export.

This result permits proposing PR22, but does not itself authorize PR22 or Production staging.

### 15.2 Valid non-passing outcome

A session ending `NEEDS_CHANGES` or `BLOCKED` is still a valid PR21B review result if it truthfully records the defect or operational blocker. It does not unlock PR22.

## 16. Evidence Boundaries and Non-Claims

PR21B may provide evidence for:

- Isolated Preview deployment and database-backed review workflow.
- Private evidence storage and authenticated verification.
- Independent content review of the eight-question snapshot.
- Browser/device/accessibility checks represented by the four approved cells.
- Workflow state, role separation, idempotency, export, and retention dry-run behavior.

PR21B must not claim:

- Production readiness or publication approval.
- Comprehensive coverage of every browser, OS, device, or assistive-technology version.
- Permanent media availability.
- Legal certification of licensing or accessibility compliance.
- Successful PR22 staging.
- Production database/provider verification.

## 17. Post-Session State

After the report and export are secured:

1. Set `LISTENING_REVIEW_WORKFLOW_ENABLED=0` or remove it from Preview.
2. Verify the Preview review workflow fails closed.
3. Confirm Production remains unchanged and unavailable.
4. Log out of borrowed/cloud devices and clear temporary data.
5. Preserve the isolated Preview database and Blob evidence for audit.
6. Do not automatically purge or delete resources.
7. Request separate authorization for PR22 or later evidence deletion.

