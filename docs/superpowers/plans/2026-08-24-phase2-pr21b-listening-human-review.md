# Phase 2 PR21B Listening Human Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run a real isolated-Preview review of the canonical eight-question Listening pilot and produce privacy-safe evidence establishing either `FINALIZED + PASS` or a truthful blocked/change-required outcome.

**Architecture:** Use the existing PR21A workflow without importing content: repository files provide the canonical snapshot; an isolated Neon database stores accounts and review state; a dedicated Private Blob store holds minimized evidence. PR21A.1 must first replace the impossible delivery tuples with a feasible four-cell matrix.

**Tech Stack:** Next.js 16, React 19, Prisma 6, Neon PostgreSQL, Vercel Preview, Private Vercel Blob, PowerShell, Vitest 4, BrowserStack free trial, NVDA, VoiceOver, TalkBack.

**Spec:** `docs/superpowers/specs/2026-08-24-phase2-pr21b-listening-human-review-design.md`

## Global Constraints

- Execute only after PR21A.1 is merged and independently reviewed.
- Use branch `phase2/21b-listening-human-review` in an isolated worktree.
- Use a new isolated Neon database and new Private Blob store dedicated to Preview.
- Apply existing migrations only to that isolated Preview database.
- Never access or mutate Production database, Blob, environment variables, deployment, content, or accounts.
- Use free tier/trial only. Stop at every billing, payment, or paid-upgrade gate.
- Do not seed/import/publish content or promote Preview to Production.
- Keep `LISTENING_REVIEW_WORKFLOW_ENABLED=1` only in Preview; Production remains unavailable.
- Two distinct Preview users must be current admins and hold different review roles.
- Evidence is minimized, private, server-verified, and excluded from Git.
- Use idempotency keys for every mutating workflow request; do not bypass version conflicts.
- Do not amend or rewrite commits. Corrections use additive commits.
- A truthful `NEEDS_CHANGES` or `BLOCKED` outcome completes review evidence but does not unlock PR22.
- Do not inspect, modify, delete, or stage protected untracked artifacts such as `walkthrough.md`.

---

## File Map

- Create: `docs/PHASE_2_LISTENING_HUMAN_REVIEW.md` — non-sensitive operational result.
- Create: `src/lib/listening-review/human-review-documentation.test.ts` — fail-closed report contract.
- Modify: `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md` — current PR21B checkpoint.
- Modify: `docs/PHASE_2_CONTENT_QA_WORKFLOW.md` — current content-review status.
- Modify: `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md` — repository/Preview/Production evidence separation.
- Modify: `handoff.md` — operational handoff and PR22 boundary.
- Local only: `.local/listening-review-exports/` — registry, hashes, and redacted operator ledger.
- Provider only: isolated Neon state and private Blob evidence.

### Task 1: Start from the merged prerequisite

**Files:**
- Read: `handoff.md`
- Read: approved spec and both implementation plans.

**Interfaces:**
- Consumes: merged PR21A.1 and canonical remote `main`.
- Produces: clean PR21B worktree and recorded base SHA.

- [ ] **Step 1: Verify PR21A.1 and clean canonical state**

```powershell
$Repo = "C:\dev\englishphile"
Set-Location $Repo
git fetch origin main
$Base = (git rev-parse origin/main).Trim()
$Coverage = git show "$Base`:src/lib/listening-review/coverage.ts"
if ($Coverage -notmatch 'browser: "SAFARI", operatingSystem: "IOS"') { throw "Safari/iOS correction absent." }
if ($Coverage -notmatch 'browser: "EDGE", operatingSystem: "WINDOWS"') { throw "Edge/Windows correction absent." }
if (-not (git diff --quiet)) { throw "Tracked main worktree is dirty." }
if (-not (git diff --cached --quiet)) { throw "Main index is not empty." }
```

- [ ] **Step 2: Create the isolated worktree**

```powershell
$Branch = "phase2/21b-listening-human-review"
$Worktree = "C:\dev\englishphile-pr21b"
if (git show-ref --verify --quiet "refs/heads/$Branch") { throw "PR21B branch exists." }
if (Test-Path -LiteralPath $Worktree) { throw "PR21B worktree exists." }
git worktree add $Worktree -b $Branch $Base
if ($LASTEXITCODE -ne 0) { throw "Worktree creation failed." }
Set-Location $Worktree
Get-Content -LiteralPath "handoff.md" -Raw | Out-Null
```

- [ ] **Step 3: Create an ignored local ledger**

```powershell
$LedgerRoot = ".local/listening-review-exports"
New-Item -ItemType Directory -Force -Path $LedgerRoot | Out-Null
$Base | Set-Content -LiteralPath "$LedgerRoot/source-base.txt" -Encoding utf8NoBOM
git check-ignore "$LedgerRoot/source-base.txt"
if ($LASTEXITCODE -ne 0) { throw "Local ledger is not ignored." }
```

Do not store secrets, emails, names, user IDs, provider URLs, or raw Blob URLs in the ledger.

### Task 2: Run local readiness gates

**Files:**
- Verify: existing workflow, coverage, security, migrations, and documentation.

**Interfaces:**
- Consumes: PR21A/PR21A.1 code.
- Produces: local readiness evidence before provider mutation.

- [ ] **Step 1: Verify migrations and focused workflow**

```powershell
$RequiredMigrations = @(
  "prisma/migrations/20260813010000_add_listening_review_workflow/migration.sql",
  "prisma/migrations/20260822102000_add_listening_evidence_ready_state/migration.sql"
)
foreach ($Path in $RequiredMigrations) {
  if (-not (Test-Path -LiteralPath $Path)) { throw "Missing migration: $Path" }
}
npm.cmd run test -- src/lib/listening-review/coverage.test.ts src/lib/listening-review/security.test.ts src/lib/listening-review/workflow.integration.test.ts src/lib/listening-review/documentation.test.ts
if ($LASTEXITCODE -ne 0) { throw "Listening readiness tests failed." }
```

- [ ] **Step 2: Verify static quality**

```powershell
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }
npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw "Lint failed." }
git diff --check
if ($LASTEXITCODE -ne 0) { throw "Diff check failed." }
```

- [ ] **Step 3: Record a non-sensitive readiness receipt**

```powershell
@(
  "baseSha=$Base"
  "coverageMatrix=FEASIBLE_4_CELLS"
  "requiredCodes=19"
  "migrationsPresent=2"
  "localReadiness=PASS"
) | Set-Content -LiteralPath "$LedgerRoot/readiness.txt" -Encoding utf8NoBOM
```

### Task 3: Provision isolated free Preview resources

**Files:**
- Provider mutation only; no repository edit.

**Interfaces:**
- Consumes: authenticated Vercel project access.
- Produces: isolated free Neon and Private Blob resources with Preview-only bindings.

- [ ] **Step 1: Load Vercel execution skills**

The executing agent must invoke the Vercel bootstrap, marketplace, storage, environment-variable, and deployment skills before any provider mutation. Resolve authenticated account, project, environment, and branch without printing secrets.

- [ ] **Step 2: Verify target and free-tier boundary**

Require:

```text
environment=preview
gitBranch=phase2/21b-listening-human-review
databasePlan=free
blobAccess=private
billingAuthorized=false
```

If any step asks for payment, a card, or automatic paid activation, stop and classify `BLOCKED_FREE_TIER`.

- [ ] **Step 3: Create a new isolated Neon resource**

Use Vercel Marketplace to create a new Neon database dedicated to PR21B Preview. Reject any existing Production database. Bind `DATABASE_URL` and `DIRECT_URL` only to Preview and this branch without displaying values.

Success receipt:

```text
neonResource=new
neonEnvironment=preview-only
productionDatabaseReused=false
```

- [ ] **Step 4: Create a new Private Blob store**

Require private access and bind `BLOB_READ_WRITE_TOKEN` only to Preview. Stop if privacy or isolation cannot be proven.

Success receipt:

```text
blobResource=new
blobAccess=private
blobEnvironment=preview-only
productionBlobReused=false
```

- [ ] **Step 5: Configure remaining Preview variables**

Set exactly:

```text
SESSION_SECRET
OWNER_EMAIL
NEXT_PUBLIC_APP_URL
LISTENING_REVIEW_WORKFLOW_ENABLED=1
DATABASE_URL
DIRECT_URL
BLOB_READ_WRITE_TOKEN
```

Generate a unique `SESSION_SECRET` from at least 32 random bytes. Do not reuse Production secrets. Keep `AUTH_SECRET` unset unless existing compatibility demonstrably requires it.

- [ ] **Step 6: Verify Production configuration was not changed**

Use read-only Vercel configuration inspection. Record scope/status counts only, never values.

### Task 4: Apply migrations and deploy Preview

**Files:**
- Provider/database mutation only.

**Interfaces:**
- Consumes: isolated Preview resources and branch-scoped environment.
- Produces: migrated Preview database and READY deployment of exact source SHA.

- [ ] **Step 1: Resolve the target identity**

Confirm the database and Blob resource labels match the newly created Preview resources and differ from every known Production target. Ambiguity is a stop condition.

- [ ] **Step 2: Pull Preview environment to OS temp**

```powershell
$PreviewEnv = Join-Path $env:TEMP "englishphile-pr21b-preview.env"
if (Test-Path -LiteralPath $PreviewEnv) { Remove-Item -LiteralPath $PreviewEnv -Force }
vercel env pull $PreviewEnv --environment=preview --git-branch=phase2/21b-listening-human-review --yes
if ($LASTEXITCODE -ne 0) { throw "Preview environment pull failed." }
```

Never print or hash this file.

- [ ] **Step 3: Run `prisma migrate deploy` with only Preview DB variables**

Create ignored local runner `.local/listening-review-exports/run-preview-command.cjs`:

```js
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const dotenv = require("dotenv");

const [envPath, ...command] = process.argv.slice(2);
const parsed = dotenv.parse(fs.readFileSync(envPath));
const env = { ...process.env };
for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
  if (!parsed[key]) throw new Error(`Missing ${key}`);
  env[key] = parsed[key];
}
const result = spawnSync(command[0], command.slice(1), {
  env,
  stdio: "inherit",
  shell: true,
});
process.exit(result.status ?? 1);
```

Run:

```powershell
node "$LedgerRoot/run-preview-command.cjs" $PreviewEnv npm.cmd run prisma:deploy
if ($LASTEXITCODE -ne 0) { throw "Preview migration failed." }
```

- [ ] **Step 4: Verify migration status**

```powershell
node "$LedgerRoot/run-preview-command.cjs" $PreviewEnv npx.cmd prisma migrate status
if ($LASTEXITCODE -ne 0) { throw "Migration status failed." }
```

Require both named migrations applied and no pending migration.

- [ ] **Step 5: Remove temporary secrets**

```powershell
Remove-Item -LiteralPath $PreviewEnv -Force -ErrorAction SilentlyContinue
$env:DATABASE_URL = $null
$env:DIRECT_URL = $null
$env:BLOB_READ_WRITE_TOKEN = $null
```

- [ ] **Step 6: Deploy the exact PR21B SHA**

Use the Vercel deployment skill. Require status `READY` and provider-reported source SHA equal to:

```powershell
$ExpectedDeploySha = (git rev-parse HEAD).Trim()
```

- [ ] **Step 7: Verify environment boundaries**

With authenticated browser checks:

- Preview workflow is available only to an authenticated admin.
- Anonymous Preview access is denied without disclosure.
- Production review route is generic 404/unavailable.
- No Production database/provider mutation occurred.

### Task 5: Create two distinct Preview admins

**Files:**
- Preview account/database state only.

**Interfaces:**
- Consumes: deployed registration and isolated Preview DB.
- Produces: two distinct current-admin accounts.

- [ ] **Step 1: Register owner**

The owner self-registers in Preview using a unique Preview password. The email may match their Production email string, but the account and credential are separate.

- [ ] **Step 2: Promote owner**

Load Preview DB variables via the restricted runner. Supply the email only through the local process environment, then run:

```powershell
npm.cmd run admin:promote
```

Expected generic result: selected account becomes `ADMIN` or was already `ADMIN`.

- [ ] **Step 3: Register and promote content reviewer**

The independent teacher self-registers and is promoted through the same isolated process. Never record either email, password, name, or user ID in Git/chat/evidence.

- [ ] **Step 4: Verify distinct users**

Through the workflow UI, verify the owner is assignable as `DELIVERY_REVIEWER`, the teacher as `CONTENT_REVIEWER`, and assigning the same account to both roles fails closed. Public codes are `DELIVERY_01` and `CONTENT_01`.

### Task 6: Create and start the review session

**Files:**
- Preview workflow state only.

**Interfaces:**
- Consumes: two admins, READY Preview deployment, private Blob, canonical snapshot.
- Produces: one `IN_REVIEW` session with correct assignments.

- [ ] **Step 1: Confirm device readiness**

Require physical Windows + Edge + NVDA, physical Android + Chrome + TalkBack, borrowed physical iPhone/iPad + Safari + VoiceOver, and BrowserStack Android + Firefox. If one required cell is unavailable, stop before session creation.

Reserve one continuous three-to-four-hour in-person session with both reviewers present. If a provider/device interruption prevents reliable completion, preserve the partial evidence and classify the session blocked rather than rushing sign-off.

- [ ] **Step 2: Create DRAFT**

Use the admin UI and UI-generated idempotency key. Verify pack `phase2-listening-pilot-001`, exactly eight questions, and deployed Git SHA.

- [ ] **Step 3: Assign reviewers**

```text
CONTENT_REVIEWER → CONTENT_01 → independent teacher
DELIVERY_REVIEWER → DELIVERY_01 → owner
```

Confirm underlying user IDs differ without copying them into reportable artifacts.

- [ ] **Step 4: Transition to IN_REVIEW**

Use current version and a fresh idempotency key. Inspect stale/version/idempotency conflicts; never retry blindly or edit DB state.

### Task 7: Complete independent content review

**Files:**
- Private evidence and Preview workflow state only.

**Interfaces:**
- Consumes: eight canonical questions and `CONTENT_01`.
- Produces: latest evidence-backed decision for every question.

- [ ] **Step 1: Review all eight questions**

The teacher independently assesses audio/transcript agreement, prompt clarity, correct answer or accepted variants, distractors, explanation, dialect, naturalness, ambiguity, and learner suitability.

- [ ] **Step 2: Minimize evidence before upload**

Crop/redact email, name, notifications, account/device identifiers, unrelated tabs, and personal data. Prefer screenshots; use short recordings only for playback/focus sequences.

- [ ] **Step 3: Verify every upload server-side**

Require:

```text
PENDING → READY_FOR_VERIFICATION → VERIFIED
```

The callback alone is insufficient. Do not submit a review decision with READY or rejected evidence.

- [ ] **Step 4: Submit each latest decision**

Use a unique idempotency key and current session version. A real defect becomes `NEEDS_CHANGES` or `BLOCKED`; do not approve it to finish the session.

- [ ] **Step 5: Reconcile effective decisions**

Require exactly one latest effective decision for each of the eight snapshot questions. Any non-PASS decision selects Task 9's non-passing branch.

### Task 8: Complete the four delivery cells

**Files:**
- Private evidence and Preview workflow state only.

**Interfaces:**
- Consumes: `DELIVERY_01` and corrected representative catalog.
- Produces: latest verified checks covering 19/19 codes.

For every flow, verify that the start/attempt surface receives `transcript: null`; transcript text may appear only on an owned finalized-result surface after server-side ownership and completion checks. A transcript visible before submission or on a foreign/incomplete result is an immediate `NEEDS_CHANGES` finding.

- [ ] **Step 1: Cell A**

```text
Physical Android | Chrome | TalkBack | Practice | Asset 01 | LISTENING_MCQ
```

Verify start/pause/resume/replay, no autoplay, answer interaction, labels, focus, pre-submission transcript non-disclosure, and runtime fail-closed behavior.

- [ ] **Step 2: Cell B**

```text
Borrowed physical iPhone/iPad | Safari | VoiceOver | Diagnostic | Asset 02 | LISTENING_SHORT_ANSWER
```

Disable notification previews; save no credentials; upload minimized evidence; log out and remove temporary data afterward.

- [ ] **Step 3: Cell C**

```text
BrowserStack Android cloud device | Firefox | NONE | Contest | Asset 01 | LISTENING_MCQ
```

Use free trial only. End the session and leave no credentials/evidence. Payment request means `BLOCKED_FREE_TIER`.

- [ ] **Step 4: Cell D**

```text
Physical Windows | Edge | NVDA | Practice | Asset 02 | LISTENING_SHORT_ANSWER
```

Verify keyboard operation, NVDA labels/instructions, player behavior, answer control, and unavailable-state announcement.

- [ ] **Step 5: Reconcile coverage**

Require current `PASS` for all four corrected keys and 19/19 codes. Historical Edge/iOS/VoiceOver and Safari/Windows/NVDA keys must be rejected.

### Task 9: Finalize or record a truthful non-passing result

**Files:**
- Preview workflow state only.

**Interfaces:**
- Consumes: latest content and delivery decisions.
- Produces: `FINALIZED` or documented non-passing outcome.

- [ ] **Step 1: Evaluate the gate**

Require simultaneously:

```text
snapshotFresh=true
questionPasses=8
questionTotal=8
coverageSatisfied=19
coverageRequired=19
reviewersDistinct=true
allRequiredEvidenceVerified=true
```

- [ ] **Step 2A: Passing branch**

Transition `IN_REVIEW → READY_FOR_SIGN_OFF → FINALIZED`, using current version and a new idempotency key for each mutation. Re-read state after every transition. Verify `finalizedAt` and terminal immutability.

- [ ] **Step 2B: Non-passing branch**

Do not force transition. Record exactly one public-safe category:

```text
NEEDS_CHANGES_CONTENT
BLOCKED_DEVICE
BLOCKED_FREE_TIER
BLOCKED_PROVIDER_ISOLATION
BLOCKED_EVIDENCE
BLOCKED_STALE_SNAPSHOT
BLOCKED_OTHER
```

Keep the session historical and state that PR22 remains blocked.

### Task 10: Export, hash, run retention dry-run, and disable Preview

**Files:**
- Local only: `.local/listening-review-exports/registry.json`
- Provider configuration: Preview flag only.

**Interfaces:**
- Consumes: finalized session for passing branch.
- Produces: parsed registry/hash, dry-run report, disabled workflow.

- [ ] **Step 1: Export finalized registry**

```powershell
npm.cmd run --silent review:listening:export -- --actor-user-id $ActorUserId --session-id $SessionId --output .local/listening-review-exports/registry.json
if ($LASTEXITCODE -ne 0) { throw "Registry export failed." }
```

Use locally resolved opaque IDs. Do not print them or commit the raw export. The exporter must refuse overwrite.

- [ ] **Step 2: Validate and hash without printing data**

```powershell
$RegistryPath = ".local/listening-review-exports/registry.json"
$Registry = Get-Content -LiteralPath $RegistryPath -Raw | ConvertFrom-Json
if ($Registry.schemaVersion -ne 1) { throw "Unexpected registry schema." }
if ($Registry.packId -ne "phase2-listening-pilot-001") { throw "Unexpected pack." }
if (@($Registry.questionReviews).Count -ne 8) { throw "Expected 8 reviews." }
if (@($Registry.deliveryCoverage).Count -ne 19) { throw "Expected 19 coverage rows." }
if (@($Registry.reviewers).Count -ne 2) { throw "Expected two reviewer codes." }
if (@($Registry.questionReviews | Where-Object result -ne "PASS").Count -ne 0) { throw "Non-PASS review." }
if (@($Registry.deliveryCoverage | Where-Object result -ne "PASS").Count -ne 0) { throw "Non-PASS coverage." }
$RegistryHash = (Get-FileHash -Algorithm SHA256 $RegistryPath).Hash.ToLowerInvariant()
```

- [ ] **Step 3: Run retention dry-run**

Using isolated Preview DB only:

```powershell
npm.cmd run review:listening:retention -- --dry-run *> .local/listening-review-exports/retention-dry-run.txt
if ($LASTEXITCODE -ne 0) { throw "Retention dry-run failed." }
```

Require `mode=DRY_RUN`; no delete action is authorized.

- [ ] **Step 4: Disable Preview workflow**

Set `LISTENING_REVIEW_WORKFLOW_ENABLED=0` or remove the branch value. Redeploy if needed. Confirm Preview and Production review routes are unavailable. Retain isolated DB/Blob; do not delete them.

### Task 11: Create a test-first privacy-safe report

**Files:**
- Create: `src/lib/listening-review/human-review-documentation.test.ts`
- Create: `docs/PHASE_2_LISTENING_HUMAN_REVIEW.md`

**Interfaces:**
- Consumes: observed outcome and local evidence summary.
- Produces: report that cannot falsely unlock PR22.

- [ ] **Step 1: Write the failing report test**

```ts
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const path = resolve(process.cwd(), "docs/PHASE_2_LISTENING_HUMAN_REVIEW.md");
const bytes = readFileSync(path);
const text = bytes.toString("utf8").replace(/\r\n/g, "\n");

describe("PR21B human-review report", () => {
  it("uses one outcome and preserves the PR22 gate", () => {
    const outcomes = ["FINALIZED_PASS", "NEEDS_CHANGES", "BLOCKED"]
      .filter((value) => text.includes(`Outcome: \`${value}\``));
    expect(outcomes).toHaveLength(1);
    expect(text).toContain("PR22 remains separately authorized");
  });

  it("requires complete evidence before a passing claim", () => {
    if (!text.includes("Outcome: `FINALIZED_PASS`")) return;
    expect(text).toContain("Question decisions: `8/8 PASS`");
    expect(text).toContain("Delivery coverage: `19/19`");
    expect(text).toMatch(/Registry SHA-256: `[a-f0-9]{64}`/);
    expect(text).toContain("Reviewers distinct: `true`");
    expect(text).toContain("Preview workflow disabled after export: `true`");
  });

  it("forbids secrets and personal/provider identifiers", () => {
    expect(text).not.toMatch(/DATABASE_URL|DIRECT_URL|BLOB_READ_WRITE_TOKEN|SESSION_SECRET|passwordHash/i);
    expect(text).not.toMatch(/postgres(?:ql)?:\/\/|https:\/\/[^\s`]*\.blob\.vercel-storage\.com/i);
    expect(text).not.toMatch(/reviewer email|real name|user id|deployment id|database host/i);
  });

  it("keeps encoding clean and forbids release claims", () => {
    expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false);
    expect(text).not.toContain("\r");
    expect(text.endsWith("\n")).toBe(true);
    expect(text).not.toMatch(/Production ready|release ready|publication approved/i);
  });
});
```

- [ ] **Step 2: Run RED**

```powershell
npm.cmd run test -- src/lib/listening-review/human-review-documentation.test.ts
if ($LASTEXITCODE -eq 0) { throw "Expected missing report to fail." }
```

- [ ] **Step 3: Generate the report from already verified runtime values**

For the passing branch, validate the values and generate the document without a placeholder stage:

```powershell
if ($ExpectedDeploySha -notmatch '^[a-f0-9]{40}$') { throw "Invalid deployed SHA." }
if ($RegistryHash -notmatch '^[a-f0-9]{64}$') { throw "Invalid registry hash." }
$Report = @"
# Phase 2 PR21B — Listening human-review result

## Outcome

Outcome: ``FINALIZED_PASS``

## Reviewed source

- Pack: ``phase2-listening-pilot-001``
- Deployed Git commit: ``$ExpectedDeploySha``
- Questions represented: ``8``

## Human-review result

- Question decisions: ``8/8 PASS``
- Delivery coverage: ``19/19``
- Reviewers distinct: ``true``
- Reviewer codes: ``CONTENT_01``, ``DELIVERY_01``

## Evidence and export

- Evidence store: isolated Private Preview Blob
- Evidence disclosure: counts and verification states only
- Registry SHA-256: ``$RegistryHash``
- Retention run: ``DRY_RUN``
- Preview workflow disabled after export: ``true``

## Boundaries

PR22 remains separately authorized. This report does not establish Production readiness, publication approval, legal certification, exhaustive accessibility certification, or successful PR22 staging. No Production database, Blob store, content, account, environment variable, or deployment was accessed or changed.
"@
[IO.File]::WriteAllText(
  (Join-Path (Get-Location) "docs/PHASE_2_LISTENING_HUMAN_REVIEW.md"),
  ($Report.TrimEnd() + "`n"),
  [Text.UTF8Encoding]::new($false)
)
```

For `NEEDS_CHANGES` or `BLOCKED`, construct the same sections from the observed counts and one Task 9 safe category; omit the registry-hash line when no finalized export exists, state that PR22 remains blocked, then run the same report-contract test. Never save an intermediate document containing invented values.

- [ ] **Step 4: Run GREEN and commit**

```powershell
npm.cmd run test -- src/lib/listening-review/human-review-documentation.test.ts
if ($LASTEXITCODE -ne 0) { throw "Report contract failed." }
git add -- docs/PHASE_2_LISTENING_HUMAN_REVIEW.md src/lib/listening-review/human-review-documentation.test.ts
$Staged = @(git diff --cached --name-only)
if ($Staged.Count -ne 2) { throw "Unexpected report scope." }
git commit -m "docs(listening): record PR21B human review"
if ($LASTEXITCODE -ne 0) { throw "Report commit failed." }
```

### Task 12: Reconcile project documentation

**Files:**
- Modify: `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md`
- Modify: `docs/PHASE_2_CONTENT_QA_WORKFLOW.md`
- Modify: `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md`
- Modify: `handoff.md`
- Modify: `src/lib/listening-review/documentation.test.ts`

**Interfaces:**
- Consumes: observed Task 11 outcome.
- Produces: consistent historical/current evidence classification.

- [ ] **Step 1: Add failing current-checkpoint assertions**

Extend `documentation.test.ts` to read `PHASE_2_LISTENING_HUMAN_REVIEW.md` and require:

```text
PR21A = synthetic historical evidence
PR21A.1 = feasible-matrix correction
PR21B = observed real Preview outcome
PR22 = separately authorized and incomplete
Production = untouched and workflow unavailable
```

For `FINALIZED_PASS`, require 8/8, 19/19, reviewer separation, registry hash, retention dry-run, and Preview-disabled evidence. For a non-passing outcome, forbid PR22-unlock and approval claims.

- [ ] **Step 2: Run RED**

```powershell
npm.cmd run test -- src/lib/listening-review/documentation.test.ts src/lib/listening-review/human-review-documentation.test.ts
if ($LASTEXITCODE -eq 0) { throw "Expected stale documents to fail." }
```

- [ ] **Step 3: Update all four documents**

Add a clearly dated PR21B section to each. Preserve PR21A figures as historical. Do not include provider identifiers, emails, names, user IDs, deployment IDs, raw Blob URLs, or evidence contents. Do not claim release readiness or publication approval.

- [ ] **Step 4: Run GREEN and commit**

```powershell
npm.cmd run test -- src/lib/listening-review/documentation.test.ts src/lib/listening-review/human-review-documentation.test.ts
if ($LASTEXITCODE -ne 0) { throw "Documentation reconciliation failed." }
git diff --check
if ($LASTEXITCODE -ne 0) { throw "Documentation diff check failed." }
git add -- docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md docs/PHASE_2_CONTENT_QA_WORKFLOW.md docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md handoff.md src/lib/listening-review/documentation.test.ts
$Staged = @(git diff --cached --name-only)
if ($Staged.Count -ne 5) { throw "Unexpected reconciliation scope." }
git commit -m "docs(listening): reconcile PR21B review evidence"
if ($LASTEXITCODE -ne 0) { throw "Reconciliation commit failed." }
```

### Task 13: Final verification and independent review

**Files:**
- Verify: all committed PR21B files and provider-evidence boundaries.

**Interfaces:**
- Consumes: Tasks 1–12.
- Produces: reviewed branch; no integration or PR22 action.

- [ ] **Step 1: Run focused and full suites**

```powershell
npm.cmd run test -- src/lib/listening-review src/lib/questions/listening-contract.test.ts src/components/questions/ListeningQuestion.test.tsx src/lib/import/listening-import.test.ts src/lib/content-audit.test.ts
if ($LASTEXITCODE -ne 0) { throw "Focused suite failed." }
npm.cmd run test
if ($LASTEXITCODE -ne 0) { throw "Full suite failed." }
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }
npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw "Lint failed." }
git diff --check $(git merge-base HEAD origin/main)..HEAD
if ($LASTEXITCODE -ne 0) { throw "Branch diff check failed." }
```

- [ ] **Step 2: Run deterministic audit twice**

```powershell
$Audit1 = Join-Path $env:TEMP "englishphile-pr21b-audit-1.json"
$Audit2 = Join-Path $env:TEMP "englishphile-pr21b-audit-2.json"
cmd.exe /d /c "npm run --silent audit:content-packs -- --format=json 1>`"$Audit1`" 2>nul"
if ($LASTEXITCODE -ne 0) { throw "Audit 1 failed." }
cmd.exe /d /c "npm run --silent audit:content-packs -- --format=json 1>`"$Audit2`" 2>nul"
if ($LASTEXITCODE -ne 0) { throw "Audit 2 failed." }
Get-Content -LiteralPath $Audit1 -Raw | ConvertFrom-Json | Out-Null
Get-Content -LiteralPath $Audit2 -Raw | ConvertFrom-Json | Out-Null
$Hash1 = (Get-FileHash -Algorithm SHA256 $Audit1).Hash
$Hash2 = (Get-FileHash -Algorithm SHA256 $Audit2).Hash
if ($Hash1 -ne $Hash2) { throw "Audits are not byte-identical." }
Remove-Item -LiteralPath $Audit1, $Audit2 -Force
```

- [ ] **Step 3: Run synthetic loopback build**

Use the PR21A.1 build recipe: workflow flag `0`, loopback-only DB URLs, synthetic secrets, empty provider credentials. Do not use Preview DB as build evidence.

- [ ] **Step 4: Verify privacy, encoding, and residue**

Scan changed text files for BOM, NUL, mixed line endings, trailing whitespace, assigned secrets, connection strings, raw Blob URLs, emails, user IDs, `.only`, new `.skip`, debug output, broad `any`, and TypeScript/ESLint suppressions. Variable names mentioned as forbidden documentation examples are allowed; assigned values are not.

- [ ] **Step 5: Request independent review**

Reviewer must verify:

- Free-tier and provider isolation.
- Exact deployed SHA and migration evidence.
- Two distinct admins without identity disclosure.
- Eight independent content decisions.
- Four feasible delivery cells and 19/19 for passing outcome.
- Private verified evidence and callback/server-re-read separation.
- Registry hash, retention dry-run, Preview disablement, Production 404.
- Truthful non-passing path.
- No PR22, publication, release-readiness, legal, or exhaustive-accessibility overclaim.

- [ ] **Step 6: Confirm final state**

```powershell
if (-not (git diff --quiet)) { throw "Tracked worktree is dirty." }
if (-not (git diff --cached --quiet)) { throw "Index is not empty." }
git status --short --branch
git log --oneline --decorate -6
```

Expected provider state: Preview workflow disabled; isolated Neon/Blob retained; Production untouched. Do not merge, push, open a PR, delete evidence, or begin PR22 without separate user authorization.
