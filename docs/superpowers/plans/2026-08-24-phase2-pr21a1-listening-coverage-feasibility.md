# Phase 2 PR21A.1 Listening Coverage Feasibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace two impossible Listening delivery tuples with feasible Safari/iOS/VoiceOver and Edge/Windows/NVDA tuples while preserving the fixed 19-code coverage policy.

**Architecture:** Keep the existing `REPRESENTATIVE_DELIVERY_CELLS` catalog and fail-closed evaluator unchanged. Change only two browser values, lock the new canonical keys with tests, reject both historical impossible keys, and add a short historical checkpoint to the workflow documentation.

**Tech Stack:** TypeScript, Vitest 4, Node.js, Next.js 16, PowerShell, Git worktrees.

**Spec:** `docs/superpowers/specs/2026-08-24-phase2-pr21b-listening-human-review-design.md`

## Global Constraints

- Start from current canonical `main` after confirming the PR21A merge is present.
- Use branch `phase2/21a1-listening-coverage-feasibility` in an isolated worktree.
- Preserve the 19-item `DELIVERY_REQUIREMENTS` array byte-for-byte.
- Modify exactly two production tuple fields: iOS physical VoiceOver uses `SAFARI`; Windows physical NVDA uses `EDGE`.
- Do not provision Vercel, Neon, or Blob resources.
- Do not apply migrations, seed/import/publish content, deploy, access Production, or read protected untracked artifacts.
- Use TDD and additive commits; do not amend or rewrite implementation history.
- Preserve caller-input validation, canonical key derivation, fail-closed behavior, and deterministic requirement ordering.

---

## File Map

- Modify: `src/lib/listening-review/coverage.ts` — canonical representative delivery-cell catalog.
- Modify: `src/lib/listening-review/coverage.test.ts` — exact feasible tuples, old-key rejection, 19-code coverage.
- Modify: `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md` — PR21A.1 historical checkpoint.
- Modify: `src/lib/listening-review/documentation.test.ts` — documentation contract.

### Task 1: Establish the isolated baseline

**Files:**
- Read: `handoff.md`
- Read: the approved spec and this plan.
- Read: `src/lib/listening-review/coverage.ts`
- Read: `src/lib/listening-review/coverage.test.ts`

**Interfaces:**
- Consumes: canonical `main` and approved PR21B spec.
- Produces: clean worktree on `phase2/21a1-listening-coverage-feasibility`.

- [ ] **Step 1: Verify canonical base**

```powershell
$Repo = "C:\dev\englishphile"
Set-Location $Repo
git fetch origin main
$LocalMain = (git rev-parse main).Trim()
$RemoteMain = (git rev-parse origin/main).Trim()
if ($LocalMain -ne $RemoteMain) { throw "main and origin/main differ." }
if (-not (git diff --quiet)) { throw "Tracked main worktree is dirty." }
if (-not (git diff --cached --quiet)) { throw "Main index is not empty." }
Write-Host "Verified base: $LocalMain"
```

Expected: local/remote main match; tracked worktree and index are clean. Do not enumerate or open protected untracked artifacts.

- [ ] **Step 2: Create the isolated worktree**

```powershell
$Branch = "phase2/21a1-listening-coverage-feasibility"
$Worktree = "C:\dev\englishphile-pr21a1"
if (git show-ref --verify --quiet "refs/heads/$Branch") { throw "Branch exists." }
if (Test-Path -LiteralPath $Worktree) { throw "Worktree exists." }
git worktree add $Worktree -b $Branch $RemoteMain
if ($LASTEXITCODE -ne 0) { throw "Worktree creation failed." }
Set-Location $Worktree
Get-Content -LiteralPath "handoff.md" -Raw | Out-Null
git status --short --branch
```

Expected: clean branch at the verified base. If `walkthrough.md` exists, leave it unread and untouched.

### Task 2: Correct the representative matrix with TDD

**Files:**
- Modify: `src/lib/listening-review/coverage.test.ts`
- Modify: `src/lib/listening-review/coverage.ts`

**Interfaces:**
- Consumes: `REPRESENTATIVE_DELIVERY_CELLS`, `evaluateDeliveryCoverage`, `DELIVERY_REQUIREMENTS`.
- Produces: unchanged exports/types with two corrected canonical cell keys.

- [ ] **Step 1: Update the two feasible test fixtures**

In `completeChecks`, replace the second and fourth objects with:

```ts
{
  cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|DIAGNOSTIC|SAFARI|IOS|PHONE|PHYSICAL|VOICEOVER",
  assetId: "phase2-listening-pilot-001:voa-asset-02",
  questionType: "LISTENING_SHORT_ANSWER",
  flow: "DIAGNOSTIC",
  browser: "SAFARI",
  operatingSystem: "IOS",
  deviceClass: "PHONE",
  environment: "PHYSICAL",
  assistiveTechnology: "VOICEOVER",
  result: "PASS",
  stale: false,
},
{
  cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|PRACTICE|EDGE|WINDOWS|DESKTOP|PHYSICAL|NVDA",
  assetId: "phase2-listening-pilot-001:voa-asset-02",
  questionType: "LISTENING_SHORT_ANSWER",
  flow: "PRACTICE",
  browser: "EDGE",
  operatingSystem: "WINDOWS",
  deviceClass: "DESKTOP",
  environment: "PHYSICAL",
  assistiveTechnology: "NVDA",
  result: "PASS",
  stale: false,
},
```

Update the exact missing-code rows to:

```ts
[completeChecks[1].cellKey, ["FLOW_DIAGNOSTIC", "BROWSER_SAFARI", "OS_IOS", "PHYSICAL_IOS", "AT_VOICEOVER_MACOS_OR_IOS"]],
[completeChecks[3].cellKey, ["BROWSER_EDGE", "AT_NVDA_WINDOWS"]],
```

- [ ] **Step 2: Add feasible-coverage and old-key rejection tests**

```ts
it("covers all 19 requirements with four physically feasible representative cells", () => {
  const result = evaluateDeliveryCoverage(completeChecks);
  expect(result).toEqual({
    complete: true,
    missing: [],
    satisfied: DELIVERY_REQUIREMENTS,
  });
});

it.each([
  {
    ...completeChecks[1],
    cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|DIAGNOSTIC|EDGE|IOS|PHONE|PHYSICAL|VOICEOVER",
    browser: "EDGE",
  },
  {
    ...completeChecks[3],
    cellKey: "phase2-listening-pilot-001:voa-asset-02|LISTENING_SHORT_ANSWER|PRACTICE|SAFARI|WINDOWS|DESKTOP|PHYSICAL|NVDA",
    browser: "SAFARI",
  },
])("rejects a historical impossible delivery cell", (value) => {
  expect(() => evaluateDeliveryCoverage([value])).toThrow(DeliveryCoverageValidationError);
});
```

- [ ] **Step 3: Run RED**

```powershell
npm.cmd run test -- src/lib/listening-review/coverage.test.ts
if ($LASTEXITCODE -eq 0) { throw "Expected new catalog tests to fail before implementation." }
```

Expected: the feasible keys are rejected because production still contains the historical keys.

- [ ] **Step 4: Make the minimal production correction**

In `DELIVERY_CELL_TUPLES`, make exactly these replacements:

```ts
// Physical iOS + VoiceOver
browser: "EDGE"   // before
browser: "SAFARI" // after

// Physical Windows + NVDA
browser: "SAFARI" // before
browser: "EDGE"   // after
```

Do not modify any other tuple or predicate.

- [ ] **Step 5: Run GREEN and inspect the delta**

```powershell
npm.cmd run test -- src/lib/listening-review/coverage.test.ts
if ($LASTEXITCODE -ne 0) { throw "Coverage tests failed." }
git diff -- src/lib/listening-review/coverage.ts src/lib/listening-review/coverage.test.ts
git diff --check
```

Expected: two production string changes and bounded test updates.

- [ ] **Step 6: Commit the code/test correction**

```powershell
git add -- src/lib/listening-review/coverage.ts src/lib/listening-review/coverage.test.ts
$Staged = @(git diff --cached --name-only)
if ($Staged.Count -ne 2) { throw "Unexpected staged scope." }
git commit -m "fix(listening): correct feasible delivery coverage cells"
if ($LASTEXITCODE -ne 0) { throw "Coverage commit failed." }
```

### Task 3: Document the PR21A.1 checkpoint

**Files:**
- Modify: `docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md`
- Modify: `src/lib/listening-review/documentation.test.ts`

**Interfaces:**
- Consumes: corrected keys from Task 2.
- Produces: explicit historical checkpoint with no real-review claim.

- [ ] **Step 1: Add the failing documentation assertion**

Add:

```ts
const PR21A1_LINE = "PR21A.1 chỉ sửa hai browser trong ma trận đại diện: iOS vật lý + VoiceOver dùng Safari; Windows vật lý + NVDA dùng Edge. Bốn cell khả thi vẫn phủ đúng 19 mã; bước này không phải review người thật hoặc bằng chứng PR21B.";
```

Add `PR21A1_LINE` to the values asserted by `assertWorkflowContract`.

- [ ] **Step 2: Run RED**

```powershell
npm.cmd run test -- src/lib/listening-review/documentation.test.ts
if ($LASTEXITCODE -eq 0) { throw "Expected missing PR21A.1 checkpoint to fail." }
```

- [ ] **Step 3: Add the exact workflow checkpoint**

```markdown
## PR21A.1 — correction of feasible representative delivery cells

PR21A.1 chỉ sửa hai browser trong ma trận đại diện: iOS vật lý + VoiceOver dùng Safari; Windows vật lý + NVDA dùng Edge. Bốn cell khả thi vẫn phủ đúng 19 mã; bước này không phải review người thật hoặc bằng chứng PR21B.
```

- [ ] **Step 4: Run GREEN and commit**

```powershell
npm.cmd run test -- src/lib/listening-review/documentation.test.ts src/lib/listening-review/coverage.test.ts
if ($LASTEXITCODE -ne 0) { throw "PR21A.1 focused tests failed." }
git add -- docs/PHASE_2_LISTENING_REVIEW_WORKFLOW.md src/lib/listening-review/documentation.test.ts
$Staged = @(git diff --cached --name-only)
if ($Staged.Count -ne 2) { throw "Unexpected documentation scope." }
git commit -m "docs(listening): record feasible review matrix"
if ($LASTEXITCODE -ne 0) { throw "Documentation commit failed." }
```

### Task 4: Verify and review PR21A.1

**Files:**
- Verify: all four changed files.

**Interfaces:**
- Consumes: Tasks 2–3 commits.
- Produces: independently reviewed prerequisite branch ready for its own PR.

- [ ] **Step 1: Run focused and full verification**

```powershell
npm.cmd run test -- src/lib/listening-review/coverage.test.ts src/lib/listening-review/documentation.test.ts src/lib/listening-review/service.test.ts src/lib/listening-review/workflow.integration.test.ts
if ($LASTEXITCODE -ne 0) { throw "Focused suite failed." }
npm.cmd run test
if ($LASTEXITCODE -ne 0) { throw "Full suite failed." }
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }
npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw "Lint failed." }
git diff --check $(git merge-base HEAD origin/main)..HEAD
if ($LASTEXITCODE -ne 0) { throw "Diff check failed." }
```

- [ ] **Step 2: Run a loopback-only synthetic build**

```powershell
$BuildScript = @'
$env:NODE_ENV = "production"
$env:VERCEL_ENV = "preview"
$env:LISTENING_REVIEW_WORKFLOW_ENABLED = "0"
$env:DATABASE_URL = "postgresql://synthetic:synthetic@127.0.0.1:1/synthetic?connect_timeout=1"
$env:DIRECT_URL = "postgresql://synthetic:synthetic@127.0.0.1:1/synthetic?connect_timeout=1"
$env:SESSION_SECRET = "synthetic-build-secret-with-at-least-32-bytes"
$env:OWNER_EMAIL = "owner@example.invalid"
$env:NEXT_PUBLIC_APP_URL = "http://127.0.0.1:3000"
$env:BLOB_READ_WRITE_TOKEN = ""
npm.cmd run build
exit $LASTEXITCODE
'@
powershell.exe -NoProfile -Command $BuildScript
if ($LASTEXITCODE -ne 0) { throw "Synthetic build failed." }
```

- [ ] **Step 3: Request independent review**

Reviewer checklist:

- Exactly two production browser values changed.
- Four feasible cells cover all 19 requirements.
- Both old impossible keys are rejected.
- Validation and deterministic ordering remain intact.
- No provider, migration, deployment, real-review, or Production claim was introduced.

- [ ] **Step 4: Confirm clean final state**

```powershell
if (-not (git diff --quiet)) { throw "Tracked worktree is dirty." }
if (-not (git diff --cached --quiet)) { throw "Index is not empty." }
git status --short --branch
git log --oneline --decorate -4
```

Do not push, merge, open a PR, or start PR21B without separate instruction.

