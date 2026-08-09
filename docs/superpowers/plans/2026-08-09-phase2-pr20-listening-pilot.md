# Phase 2 PR20 Listening Pilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a repository-verifiable Listening vertical slice with two licensed VOA assets, two `NEEDS_REVIEW` problems/eight questions, safe playback in every learner mode, transcript disclosure only after an owned completed attempt, and fail-closed standalone-contest migration.

**Architecture:** Keep the PR19 Listening descriptor as the single contract. Add repository-only provenance/media verification, a dedicated content pack, one shared media player, one shared transcript review card, and a server-only transcript projection layer. Practice, diagnostic, and contest result flows adapt to that projection; standalone contest sections store the same descriptor in `ContestSection.metadata.listening`, while legacy `audioUrl`/`transcript` remain admin-only repair hints.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma 6, Zod 4, Vitest 4, `music-metadata` as a direct dev dependency, JSON content packs, PowerShell 7 on Windows.

## Global Constraints

- Canonical branch is `phase2/20-listening-pilot`; approved design commit is `81bffce` on base `e963933fa0b27ca5972efc58ab57114fc53054f5`.
- Never read, open, hash, edit, move, delete, restore, clean, stage, or commit `walkthrough.md`.
- Preserve unrelated worktree state. The expected initial status is only `?? walkthrough.md`.
- Do not use `git stash`, `git checkout`, `git restore`, `git reset`, `git clean`, or rebase.
- Do not access or mutate a real database, provider, deployment, import, publication, migration, or seed.
- Do not hotlink VOA at runtime. Commit exact whole, unedited, unre-encoded MP3 bytes under `/public/media/listening/...`.
- Do not reuse article images.
- Both problems remain `NEEDS_REVIEW`; imported `Problem.isDiagnosticEligible` remains `false` through the Prisma default; each problem and question carries `reviewStatus: "PENDING_HUMAN_SIGN_OFF"` in metadata for repository review evidence.
- Learners never receive transcript text before completion, canonical answers, accepted variants, explanations, raw Listening metadata, rights evidence, source URLs, credentials, provider data, or repair hints.
- Transcript review is one collapsed card per consistent asset after an owned persisted/completed attempt only.
- Incomplete DRAFT contest sections may be saved. Every path to `LIVE`/`SCHEDULED` rejects missing, legacy-only, malformed, unavailable, archived, inconsistent, or accessor-backed canonical Listening data.
- No Prisma schema or migration changes.
- Every behavior change follows red-green-refactor: write the failing test, run it and observe the intended failure, implement the minimum production change, rerun green, then commit only after explicit commit authorization.
- Suggested commit commands below are conditional. If commit authorization has not been granted, record the suggested commit and leave all files unstaged.
- Use `npm.cmd`, not `npm`, in PowerShell when execution policy blocks `npm.ps1`.
- Do not predict final audit bytes, SHA-256, `shortExplanations`, or duplicate groups. Record them only after two byte-identical final audits.

---

## Task 1: Recovery Gate and Baseline Freeze

**Files:**

- Inspect: `AGENTS.md`
- Inspect: `docs/superpowers/specs/2026-08-09-phase2-pr20-listening-pilot-design.md`
- Inspect: `package.json`
- Do not touch: `walkthrough.md`

- [ ] **Step 1: Verify identity without reading protected artifacts**

Run:

```powershell
$ExpectedBase = "e963933fa0b27ca5972efc58ab57114fc53054f5"
$ExpectedDesign = "81bffce"

if ((git branch --show-current) -ne "phase2/20-listening-pilot") { throw "Wrong branch." }
if ((git merge-base HEAD main) -ne $ExpectedBase) { throw "Wrong merge base." }
if ((git rev-parse HEAD) -notlike "$ExpectedDesign*") { throw "Design commit is not HEAD." }
if (@(git diff --cached --name-only).Count -ne 0) { throw "Index is not empty." }

$Unexpected = @(git status --porcelain | Where-Object { $_ -ne "?? walkthrough.md" })
if ($Unexpected.Count) { $Unexpected; throw "Unexpected inherited worktree state." }
```

Expected: branch/base/design match, index empty, only the protected untracked path is reported.

- [ ] **Step 2: Capture read-only baseline evidence outside the repository**

```powershell
$EvidenceDir = Join-Path ([IO.Path]::GetTempPath()) ("englishphile-pr20-baseline-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $EvidenceDir | Out-Null
git status --porcelain=v1 | Set-Content -LiteralPath (Join-Path $EvidenceDir "status.txt") -Encoding utf8NoBOM
git diff --stat | Set-Content -LiteralPath (Join-Path $EvidenceDir "diff-stat.txt") -Encoding utf8NoBOM
npm.cmd run --silent audit:content-packs -- --format=json > (Join-Path $EvidenceDir "audit.json")
if ($LASTEXITCODE -ne 0) { throw "Baseline audit failed." }
```

Assert the baseline parses and reports 2 packs, 17 selected split files, 101 problems, 495 questions, Listening 0/0, renderer issues 0, normalizer warnings 0, pronunciation span issues 0, short explanations 409, duplicate groups 3, inventory errors false.

- [ ] **Step 3: Stop on any prerequisite mismatch**

Do not repair or clean unexpected state. Report the exact blocker and request direction.

---

## Task 2: Rights Registry and Media Verification Contract

**Files:**

- Create: `src/lib/content-packs/listening-rights-evidence.ts`
- Create: `src/lib/content-packs/listening-rights-evidence.test.ts`
- Create: `scripts/verify-listening-media.ts`
- Create: `scripts/verify-listening-media.test.ts`
- Modify: `package.json`
- Modify: `package-lock.json`

- [ ] **Step 1: Write failing rights-registry tests**

Test a strict versioned registry with exactly this public shape:

```ts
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
    sha256: string;
    listenCheck: "VERIFIED_FULL_AUDIO";
    discrepancies: string[];
  };
};

export function parseListeningRightsEvidence(value: unknown): {
  version: 1;
  records: ListeningRightsEvidenceRecord[];
};
```

Cover duplicate IDs/paths, non-HTTPS source URLs, wrong policy URLs, malformed dates/hashes, unsupported MIME, out-of-contract byte/duration bounds, missing/blank assessment notes, forbidden AP/Reuters/AFP ambiguity, inherited/accessor properties, throwing getters, unknown fields, and caller mutation.

- [ ] **Step 2: Run the new test and observe red**

```powershell
npm.cmd run test -- src/lib/content-packs/listening-rights-evidence.test.ts
```

Expected: fail because the module does not exist.

- [ ] **Step 3: Implement the strict pure parser**

Use own data-property reads only, reject unknown record fields, sort nothing implicitly, preserve record order, and expose no raw value in errors. Keep this module independent from Prisma and Node file APIs.

- [ ] **Step 4: Add the dev-only MP3 dependency**

```powershell
npm.cmd install --save-dev music-metadata
```

Verify `music-metadata` appears only under `devDependencies`; production modules must not import it.

- [ ] **Step 5: Write failing verifier tests**

Export from `scripts/verify-listening-media.ts`:

```ts
export type VerifiedListeningAsset = {
  repositoryPath: string;
  byteLength: number;
  durationMs: number;
  sha256: string;
};

export function normalizeOfficialTranscript(text: string): string;
export async function verifyListeningMedia(rootDir: string): Promise<VerifiedListeningAsset[]>;
```

Test exact SHA-256/byte length, MP3 format, duration tolerance of at most 250 ms between parsed media and evidence, repository path containment, transcript hash, exact evidence references, duplicate asset rejection, missing files, mismatches, and deterministic result order. Test transcript normalization using CRLF, trailing spaces, repeated blank lines, meaningful punctuation, and final LF.

- [ ] **Step 6: Implement the verifier and CLI**

The CLI reads only:

```text
content-packs/phase2-listening-pilot-001/rights-evidence.json
content-packs/phase2-listening-pilot-001/01-listening-mcq.json
content-packs/phase2-listening-pilot-001/02-listening-short-answer.json
public/media/listening/phase2-listening-pilot-001/*.mp3
```

It must print a fixed bounded summary, never transcript text, source URLs, answers, or rights notes. Exit nonzero on any mismatch.

- [ ] **Step 7: Run focused green tests**

```powershell
npm.cmd run test -- src/lib/content-packs/listening-rights-evidence.test.ts scripts/verify-listening-media.test.ts
```

- [ ] **Step 8: Suggested commit after explicit authorization**

```powershell
git add -- package.json package-lock.json src/lib/content-packs/listening-rights-evidence.ts src/lib/content-packs/listening-rights-evidence.test.ts scripts/verify-listening-media.ts scripts/verify-listening-media.test.ts
git commit -m "test(content): define listening media evidence gate"
```

---

## Task 3: Deterministically Acquire and Freeze the Two VOA Assets

**Files:**

- Create: `public/media/listening/phase2-listening-pilot-001/continue-a-conversation-v1.mp3`
- Create: `public/media/listening/phase2-listening-pilot-001/living-science-exhibit-v1.mp3`
- Create: `content-packs/phase2-listening-pilot-001/rights-evidence.json`

- [ ] **Step 1: Create an external acquisition directory**

```powershell
$AcquireDir = Join-Path ([IO.Path]::GetTempPath()) ("englishphile-pr20-media-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $AcquireDir | Out-Null
```

- [ ] **Step 2: Download each official file twice**

Use these exact source URLs:

```powershell
$Sources = @(
  [PSCustomObject]@{
    Name = "continue-a-conversation"
    Url = "https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1"
    RepositoryName = "continue-a-conversation-v1.mp3"
  },
  [PSCustomObject]@{
    Name = "living-science-exhibit"
    Url = "https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1"
    RepositoryName = "living-science-exhibit-v1.mp3"
  }
)

foreach ($Source in $Sources) {
  1..2 | ForEach-Object {
    Invoke-WebRequest -Uri $Source.Url -OutFile (Join-Path $AcquireDir "$($Source.Name)-download-$_.mp3")
  }
}
```

- [ ] **Step 3: Require byte-identical duplicate downloads**

```powershell
foreach ($Source in $Sources) {
  $First = Join-Path $AcquireDir "$($Source.Name)-download-1.mp3"
  $Second = Join-Path $AcquireDir "$($Source.Name)-download-2.mp3"
  $FirstHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $First).Hash.ToLowerInvariant()
  $SecondHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $Second).Hash.ToLowerInvariant()
  if ($FirstHash -ne $SecondHash) { throw "Double-download hash mismatch: $($Source.Name)" }
}
```

Stop if any pair differs. Do not select a preferred copy.

- [ ] **Step 4: Copy only verified first downloads into the repository**

```powershell
$MediaDir = "public/media/listening/phase2-listening-pilot-001"
New-Item -ItemType Directory -Path $MediaDir -Force | Out-Null
foreach ($Source in $Sources) {
  Copy-Item -LiteralPath (Join-Path $AcquireDir "$($Source.Name)-download-1.mp3") -Destination (Join-Path $MediaDir $Source.RepositoryName)
}
```

- [ ] **Step 5: Normalize official transcripts and perform the full listen-check**

Copy the official article transcript exactly from:

- `https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html`
- `https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html`

Apply only `normalizeOfficialTranscript`. Listen to each full committed MP3 while comparing every line. Record each discrepancy in order; use `[]` only when none exists. Stop if a discrepancy affects any prompt, key, accepted variant, inference, or speaker purpose.

- [ ] **Step 6: Author the evidence registry using measured values**

Create `rights-evidence.json` with version `1` and exactly two records:

```text
phase2-listening-pilot-001:voa-asset-01
phase2-listening-pilot-001:voa-asset-02
```

Record literal measured hashes/bytes/durations, the two exact source URLs above, exact learner credits, `checkedAt: "2026-08-09"`, the two policy URLs, and specific third-party assessment notes. Credits must name Jill Robbins/Ashley Thompson for asset 01 and Mike O'Sullivan/Jerilyn Watson/Bob Doughty for asset 02.

- [ ] **Step 7: Run the real verifier**

```powershell
npm.cmd exec tsx -- -r tsconfig-paths/register scripts/verify-listening-media.ts
```

Expected: two assets verified, no sensitive output.

- [ ] **Step 8: Suggested commit after explicit authorization**

```powershell
git add -- public/media/listening/phase2-listening-pilot-001 content-packs/phase2-listening-pilot-001/rights-evidence.json
git commit -m "feat(content): add verified VOA listening assets"
```

---

## Task 4: Author the Real 2/8 Listening Pack Under Tests

**Files:**

- Create: `content-packs/phase2-listening-pilot-001/manifest.json`
- Create: `content-packs/phase2-listening-pilot-001/01-listening-mcq.json`
- Create: `content-packs/phase2-listening-pilot-001/02-listening-short-answer.json`
- Create: `src/lib/questions/listening-content.test.ts`
- Inspect and preserve unless a contract regression is proven: `src/lib/import/types.ts`
- Inspect and preserve unless a contract regression is proven: `src/lib/import/validation.ts`
- Modify: `src/lib/import/atomic-import.test.ts`

- [ ] **Step 1: Write the failing real-content test first**

Load the real JSON/assets/registry and assert:

- one manifest, two selected split files, two problems, eight questions;
- problem 1 is B2 with four `LISTENING_MCQ`; problem 2 is C1 with four `LISTENING_SHORT_ANSWER`;
- all descriptors validate and are contract-equivalent within an asset group;
- descriptors match the evidence registry byte length, duration, SHA-backed path, transcript hash, credit, and evidence ID;
- all metadata contains `reviewStatus: "PENDING_HUMAN_SIGN_OFF"`;
- normalized import problems remain `NEEDS_REVIEW` and persisted `isDiagnosticEligible` remains `false` through the schema default;
- four MCQs use exact ordered A-D options and member keys;
- short-answer variants are 1-8, bounded, and unique after scorer normalization;
- prompts are answerable from audio alone and explanations exceed the repository heuristic;
- learner DTO serialization contains none of the transcript, keys, variants, explanations, source URLs, evidence IDs, or rights notes;
- validation and projection do not mutate input.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/questions/listening-content.test.ts
```

Expected: missing pack files.

- [ ] **Step 3: Extend normalized import typing only where needed**

Do not add `isDiagnosticEligible` to pack JSON unless the import contract persists it. The current Prisma default is already `false`. Add a regression in `atomic-import.test.ts` that an imported PR20-style problem omitting the field creates no `isDiagnosticEligible: true` write. Keep `NormalizedProblem` unchanged unless a failing test proves an explicit field is required.

- [ ] **Step 4: Author the B2 MCQs with these fixed evidence targets**

Use exactly these question intents and keys; rewrite only if the full listen-check disproves the premise:

```text
Q1 Main purpose — A: give strategies for keeping an English conversation going.
Q2 Early detail — B: listen carefully, then ask a follow-up using who/what/where/when/why/how.
Q3 Later detail — C: expand a yes/no answer and ask the other person a question.
Q4 Inference — D: slow, clear speech can communicate the message despite imperfect pronunciation.
```

Each distractor must be plausible but contradicted by one audio detail. Store `answer: { correctOptionId: "A" | "B" | "C" | "D" }`. Explanations are Vietnamese and cite the relevant spoken evidence without exposing timestamps as a substitute for reasoning.

- [ ] **Step 5: Author the C1 short-answer questions with bounded variants**

Use these answer domains:

```text
Q1 previous use of the site: a parking lot
Q2 reason the western pond turtle population is declining: changed habitat / more permanent water replacing seasonal streams
Q3 benefit for city children: rare contact with nature / real-life understanding of plants and food
Q4 purpose of the indoor-outdoor redesign: visitors can participate in / be part of the experience
```

Store only 1-8 explicit variants that the existing normalizer can score safely. Do not add broad semantic fragments such as `nature`, `water`, or `experience` alone.

- [ ] **Step 6: Author manifest and source collection metadata**

Use repository-relative file names, exact 2/8 totals, `sourceType: "OTHER"`, VOA credit/copyright note, stable slugs, and `isDiagnosticEligible` evidence via the default-false import regression rather than an ignored unknown JSON key.

- [ ] **Step 7: Run focused pack and import tests**

```powershell
npm.cmd run test -- src/lib/questions/listening-content.test.ts src/lib/import/listening-import.test.ts src/lib/import/atomic-import.test.ts
npm.cmd exec tsx -- -r tsconfig-paths/register scripts/verify-listening-media.ts
```

- [ ] **Step 8: Suggested commit after explicit authorization**

```powershell
git add -- content-packs/phase2-listening-pilot-001/manifest.json content-packs/phase2-listening-pilot-001/01-listening-mcq.json content-packs/phase2-listening-pilot-001/02-listening-short-answer.json src/lib/questions/listening-content.test.ts src/lib/import/atomic-import.test.ts
git commit -m "feat(content): add pending Listening pilot pack"
```

---

## Task 5: Add the Server-Only Transcript Review Projection

**Files:**

- Create: `src/lib/listening-transcript-review.ts`
- Create: `src/lib/listening-transcript-review.test.ts`
- Modify: `src/lib/questions/listening-contract.ts`
- Modify: `src/lib/questions/listening-contract.test.ts`

- [ ] **Step 1: Write failing pure grouping and authorization-loader tests**

Define the only learner review shape:

```ts
export type ListeningTranscriptReviewDTO = {
  partLabel: string | null;
  languageTag: string;
  transcript: string;
};

export async function getPracticeListeningTranscriptReviews(
  input: { submissionId: string; userId: string },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]>;

export async function getDiagnosticListeningTranscriptReviews(
  input: { attemptId: string; userId: string },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]>;

export async function getContestListeningTranscriptReviews(
  input: { attemptId: string; contestId: string; userId: string },
  db?: ListeningTranscriptReviewDb,
): Promise<ListeningTranscriptReviewDTO[]>;
```

Cover owned completed state, foreign user, incomplete state, missing persistence, archived/unpublished problem/question, unavailable descriptor, duplicate asset, conflicting repeated descriptors, inherited/accessor-backed fields, throwing getters with zero invocations, deterministic order, and full serialization non-disclosure.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/listening-transcript-review.test.ts
```

- [ ] **Step 3: Add one bounded contract projection helper**

In `listening-contract.ts`, add a pure helper that returns the transcript review fields only after `validateListeningMetadata` succeeds. Do not expose `assetRef`, `evidenceRef`, answers, or rights. Keep database orchestration out of the contract module.

- [ ] **Step 4: Implement the server-only loader**

Start the new module with:

```ts
import "server-only";
```

Use injected structural database types for unit tests and `prisma` by default. Group by exact `assetRef`; compare all canonical descriptor fields before projecting; fail the complete asset group on a conflict. Return `[]` for unauthorized/incomplete/invalid states without confirming record existence.

Practice must re-read a persisted owned submission. Diagnostic must require owned `COMPLETED`/`NEEDS_REVIEW` state plus `completedAt`. Contest must require owned `SUBMITTED`/`LATE`/`NEEDS_REVIEW` plus `submittedAt`. Query only recorded question/problem/section IDs and active published content where applicable.

- [ ] **Step 5: Run green and mutation tests**

```powershell
npm.cmd run test -- src/lib/listening-transcript-review.test.ts src/lib/questions/listening-contract.test.ts
```

- [ ] **Step 6: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/listening-transcript-review.ts src/lib/listening-transcript-review.test.ts src/lib/questions/listening-contract.ts src/lib/questions/listening-contract.test.ts
git commit -m "feat(listening): add authorized transcript projection"
```

---

## Task 6: Share Playback and Transcript Review UI

**Files:**

- Create: `src/components/questions/ListeningMediaPlayer.tsx`
- Create: `src/components/questions/ListeningMediaPlayer.test.tsx`
- Create: `src/components/questions/ListeningTranscriptCard.tsx`
- Create: `src/components/questions/ListeningTranscriptCard.test.tsx`
- Modify: `src/components/questions/ListeningQuestion.tsx`
- Modify: `src/components/questions/ListeningQuestion.test.tsx`

- [ ] **Step 1: Write failing component tests**

Test native controls, `preload="metadata"`, no autoplay, Vietnamese accessible labels, linked descriptions, fixed unavailable `role="status"`/`aria-live="polite"`, unique IDs, disabled/prior-answer states, escaped hostile markup, default-collapsed `<details>`, one `Xem transcript` summary, and runtime source error removing both player and child answer controls.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningTranscriptCard.test.tsx
```

- [ ] **Step 3: Implement the shared player**

Use this bounded composition API:

```tsx
type ListeningMediaPlayerProps = {
  presentation: ListeningPresentationDTO;
  children?: React.ReactNode;
  disabled?: boolean;
};
```

The player owns failed-source state. It renders children only when the presentation is ready and the source has not failed.

- [ ] **Step 4: Implement the transcript card**

The component accepts only `ListeningTranscriptReviewDTO`, renders text through React interpolation, preserves newlines with CSS, and contains no authorization or raw metadata logic.

- [ ] **Step 5: Refactor `ListeningQuestion` onto the shared player**

Preserve all PR19 behavior and test count coverage. Remove the duplicate `<audio>`/failed-source implementation from `ListeningQuestion`.

- [ ] **Step 6: Run green**

```powershell
npm.cmd run test -- src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningTranscriptCard.test.tsx src/components/questions/ListeningQuestion.test.tsx
```

- [ ] **Step 7: Suggested commit after explicit authorization**

```powershell
git add -- src/components/questions/ListeningMediaPlayer.tsx src/components/questions/ListeningMediaPlayer.test.tsx src/components/questions/ListeningTranscriptCard.tsx src/components/questions/ListeningTranscriptCard.test.tsx src/components/questions/ListeningQuestion.tsx src/components/questions/ListeningQuestion.test.tsx
git commit -m "refactor(listening): share safe playback and review UI"
```

---

## Task 7: Return Practice Transcripts Only After Persistence

**Files:**

- Modify: `src/lib/dto/submission.ts`
- Modify: `src/lib/dto/submission.test.ts`
- Modify: `src/lib/problem-types.ts`
- Modify: `src/app/api/submissions/route.ts`
- Modify: `src/app/api/submissions/route.test.ts`
- Modify: `src/components/problems/ProblemClient.tsx`
- Modify: `src/components/problems/ProblemClient.test.tsx`
- Modify: `src/components/submissions/SubmissionResult.tsx`
- Modify: `src/components/submissions/SubmissionResult.test.tsx`

- [ ] **Step 1: Write failing API/DTO/UI tests**

Add `listeningTranscripts: ListeningTranscriptReviewDTO[]` to `SubmissionResultDTO` and `SubmissionResultPayload`. Test no transcript on GET/initial markup, unauthenticated/rejected-origin/invalid-question requests, failed transaction, foreign submission, or non-Listening submission. Test transcript appears once only after the submission transaction succeeds and a persisted owned submission re-read passes.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/dto/submission.test.ts src/app/api/submissions/route.test.ts src/components/problems/ProblemClient.test.tsx src/components/submissions/SubmissionResult.test.tsx
```

- [ ] **Step 3: Implement bounded response wiring**

After the existing transaction returns successfully, call `getPracticeListeningTranscriptReviews`. If that helper fails, log only a fixed safe signal and return `listeningTranscripts: []`; never roll back or misreport a saved submission. Render cards from the returned DTO array in `SubmissionResult`.

- [ ] **Step 4: Run green plus security regression**

```powershell
npm.cmd run test -- src/lib/dto/submission.test.ts src/app/api/submissions/route.test.ts src/components/problems/ProblemClient.test.tsx src/components/submissions/SubmissionResult.test.tsx src/lib/dto/learner-security.test.ts
```

- [ ] **Step 5: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/dto/submission.ts src/lib/dto/submission.test.ts src/lib/problem-types.ts src/app/api/submissions/route.ts src/app/api/submissions/route.test.ts src/components/problems/ProblemClient.tsx src/components/problems/ProblemClient.test.tsx src/components/submissions/SubmissionResult.tsx src/components/submissions/SubmissionResult.test.tsx
git commit -m "feat(listening): reveal practice transcript after save"
```

---

## Task 8: Add Diagnostic Result Transcript Review

**Files:**

- Modify: `src/lib/diagnostic.ts`
- Modify: `src/lib/diagnostic-security.test.ts`
- Modify: `src/app/diagnostic/result/page.tsx`
- Modify: `src/app/diagnostic/result/page.test.tsx`
- Assert unchanged behavior in: `src/app/diagnostic/start/page.tsx`

- [ ] **Step 1: Write failing disclosure-lifecycle tests**

Test start-page HTML has no transcript. Result requires the current owner and completed state, restricts descriptors to recorded diagnostic question IDs, deduplicates one asset, and returns none for foreign/incomplete/malformed/archived content.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/diagnostic-security.test.ts src/app/diagnostic/result/page.test.tsx
```

- [ ] **Step 3: Wire the server-only helper into the result page**

Keep `requireUser()` first. Call the helper only after `getLearnerDiagnosticResult` confirms the owned attempt. Render `ListeningTranscriptCard` after the existing result summary. Do not pass transcript data into the start page or client hydration.

- [ ] **Step 4: Run green**

```powershell
npm.cmd run test -- src/lib/diagnostic-security.test.ts src/app/diagnostic/result/page.test.tsx
```

- [ ] **Step 5: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/diagnostic.ts src/lib/diagnostic-security.test.ts src/app/diagnostic/result/page.tsx src/app/diagnostic/result/page.test.tsx
git commit -m "feat(listening): add diagnostic transcript review"
```

---

## Task 9: Make Problem-Backed and Standalone Contest Listening Safe

**Files:**

- Modify: `src/lib/contests.ts`
- Create: `src/lib/contests.test.ts`
- Modify: `src/lib/dto/contest-attempt.ts`
- Modify: `src/lib/dto/contest-attempt.test.ts`
- Modify: `src/app/contests/[id]/start/page.tsx`
- Create: `src/app/contests/[id]/start/page.test.tsx`
- Modify: `src/app/contests/[id]/result/page.tsx`
- Create: `src/app/contests/[id]/result/page.test.tsx`

- [ ] **Step 1: Write failing contest start/result tests**

Cover problem-backed and standalone Listening. Start pages must contain no transcript and must use the shared player. Runtime failure hides standalone answer controls. Result pages require owner plus `SUBMITTED`/`LATE`/`NEEDS_REVIEW` and `submittedAt`; they deduplicate an asset shared across questions/sections. Foreign/in-progress/invalid/legacy-only sections reveal nothing.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/contests.test.ts src/lib/dto/contest-attempt.test.ts src/app/contests/[id]/start/page.test.tsx src/app/contests/[id]/result/page.test.tsx
```

- [ ] **Step 3: Project standalone metadata through the canonical contract**

Add the required media-only safe projection in `listening-contract.ts`; standalone sections must never manufacture fake question options or answers to reuse the question projection:

```ts
export function projectListeningMediaPresentation(metadata: unknown): ListeningPresentationDTO;
```

It validates the same descriptor and never returns transcript text. In `BuilderSection`, replace direct `section.audioUrl` rendering with `ListeningMediaPlayer`; wrap the section questions as children so a source error removes their controls.

- [ ] **Step 4: Wire transcript cards on the result page**

Use `getContestListeningTranscriptReviews` after the existing owned completed-attempt query. Preserve contest score/result DTO non-disclosure.

- [ ] **Step 5: Confirm legacy problem-only contest mutations are not a standalone bypass**

`src/lib/contests.ts#createContest/updateContest` accept only `problems`, not `ContestSection`; add a regression documenting that they cannot publish standalone legacy audio. Do not mix standalone validation into these legacy problem-backed functions.

- [ ] **Step 6: Run green**

```powershell
npm.cmd run test -- src/lib/contests.test.ts src/lib/dto/contest-attempt.test.ts src/app/contests/[id]/start/page.test.tsx src/app/contests/[id]/result/page.test.tsx src/lib/questions/listening-contract.test.ts
```

- [ ] **Step 7: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/contests.ts src/lib/contests.test.ts src/lib/dto/contest-attempt.ts src/lib/dto/contest-attempt.test.ts src/app/contests/[id]/start/page.tsx src/app/contests/[id]/start/page.test.tsx src/app/contests/[id]/result/page.tsx src/app/contests/[id]/result/page.test.tsx src/lib/questions/listening-contract.ts src/lib/questions/listening-contract.test.ts
git commit -m "feat(listening): secure contest playback and review"
```

---

## Task 10: Add Canonical Standalone Contest Admin Repair and Publication Gates

**Files:**

- Create: `src/lib/admin/contest-listening.ts`
- Create: `src/lib/admin/contest-listening.test.ts`
- Modify: `src/lib/admin/contest-mutations.ts`
- Modify: `src/lib/admin/contest-mutations.test.ts`
- Modify: `src/app/admin/contests-builder/actions.ts`
- Create: `src/app/admin/contests-builder/actions.test.ts`
- Modify: `src/app/admin/contests-builder/[id]/edit/page.tsx`
- Modify: `src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.tsx`
- Create: `src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.test.tsx`
- Modify: `src/lib/import/excel-contest-parser.test.ts`

- [ ] **Step 1: Write failing pure form-parser and publication tests**

Define:

```ts
export function parseContestListeningMetadataFormData(formData: FormData): unknown;
export function getContestListeningFormValues(metadata: unknown): {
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
```

Test incomplete DRAFT save, complete canonical save, blank-field removal, bounded coercion, inherited/accessor rejection, no legacy auto-copy, no raw metadata echo, and caller non-mutation.

For `getContestPublishErrors`, test every required descriptor field, unavailable/archived/legacy-only sections, MCQ and short-answer contracts, conflicting descriptor groups, locked atomic recheck, and unchanged non-Listening contests.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/admin/contest-listening.test.ts src/lib/admin/contest-mutations.test.ts src/app/admin/contests-builder/actions.test.ts src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.test.tsx
```

- [ ] **Step 3: Persist canonical metadata without a migration**

Extend `ContestSectionInput`:

```ts
metadata?: Prisma.InputJsonValue | typeof Prisma.DbNull;
```

Include `metadata` in the authorized edit-page query. Save incomplete canonical objects for DRAFT repair. Keep legacy `audioUrl` and `transcript` fields unchanged and visibly label them `Dữ liệu cũ để sửa; không phải bằng chứng xuất bản`.

- [ ] **Step 4: Replace shallow Listening publication checks**

In `getContestPublishErrors`, validate `section.metadata` with the canonical Listening descriptor and validate each question through `validateListeningMCQContract`/`validateListeningShortAnswerContract`. Legacy-only data must produce a fixed Vietnamese blocking error. The existing `publishContestAtomically` locked transaction remains the sole standalone-section activation path.

- [ ] **Step 5: Preserve spreadsheet legacy behavior**

The Excel parser/action may store `audio_url` and `transcript_admin_only` only in legacy repair fields on DRAFT data. Add a test proving it never creates `metadata.listening` and cannot pass publication.

- [ ] **Step 6: Run green**

```powershell
npm.cmd run test -- src/lib/admin/contest-listening.test.ts src/lib/admin/contest-mutations.test.ts src/app/admin/contests-builder/actions.test.ts src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.test.tsx src/lib/import/excel-contest-parser.test.ts
```

- [ ] **Step 7: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/admin/contest-listening.ts src/lib/admin/contest-listening.test.ts src/lib/admin/contest-mutations.ts src/lib/admin/contest-mutations.test.ts src/app/admin/contests-builder/actions.ts src/app/admin/contests-builder/actions.test.ts src/app/admin/contests-builder/[id]/edit/page.tsx src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.tsx src/app/admin/contests-builder/[id]/edit/ContestBuilderEdit.test.tsx src/lib/import/excel-contest-parser.test.ts
git commit -m "feat(admin): gate standalone Listening publication"
```

---

## Task 11: Reconcile Import, QA, Publication, Audit, and Security

**Files:**

- Modify: `src/lib/import/listening-import.test.ts`
- Modify: `src/lib/import/immediate-publication.test.ts`
- Modify: `src/lib/content-packs/qa.test.ts`
- Modify: `src/lib/admin/problem-mutations.test.ts`
- Modify: `src/lib/content-audit.test.ts`
- Inspect: `src/lib/content-audit.ts` — modify only when the new real-pack/non-disclosure test demonstrates a production defect; otherwise preserve it byte-identically
- Inspect: `scripts/audit-content-packs.ts` — modify only when the new inventory test demonstrates that automatic pack discovery misses the third pack; otherwise preserve it byte-identically
- Modify: `src/lib/dto/learner-security.test.ts`

- [ ] **Step 1: Write failing real-pack boundary tests**

Assert the real pack normalizes with zero structural warnings, remains `NEEDS_REVIEW`, is not diagnostic-eligible after an atomic import fixture, passes persisted QA structurally, and is accepted by publication validators only when an authorized human explicitly requests publication later. No test may perform a real import or publication.

Assert audit JSON contains inventory/count/provenance summaries only and contains no transcript text, key, accepted variant, explanation, sourceAudioUrl, evidence notes, `evidenceRef`, credential, provider, or user data.

- [ ] **Step 2: Run red**

```powershell
npm.cmd run test -- src/lib/import/listening-import.test.ts src/lib/import/immediate-publication.test.ts src/lib/content-packs/qa.test.ts src/lib/admin/problem-mutations.test.ts src/lib/content-audit.test.ts src/lib/dto/learner-security.test.ts
```

- [ ] **Step 3: Make the smallest production/audit changes required**

Do not expose provenance detail in the audit. Update inventory discovery so the third pack and its two split files are counted. Keep renderer/warning/pronunciation/inventory error counts at zero. Do not hard-code final bytes, hash, short explanation count, or duplicate group count in tests before observing the real report.

- [ ] **Step 4: Run focused green tests and the media verifier**

```powershell
npm.cmd run test -- src/lib/import/listening-import.test.ts src/lib/import/immediate-publication.test.ts src/lib/content-packs/qa.test.ts src/lib/admin/problem-mutations.test.ts src/lib/content-audit.test.ts src/lib/dto/learner-security.test.ts
npm.cmd exec tsx -- -r tsconfig-paths/register scripts/verify-listening-media.ts
```

- [ ] **Step 5: Suggested commit after explicit authorization**

```powershell
git add -- src/lib/import/listening-import.test.ts src/lib/import/immediate-publication.test.ts src/lib/content-packs/qa.test.ts src/lib/admin/problem-mutations.test.ts src/lib/content-audit.test.ts src/lib/dto/learner-security.test.ts
git commit -m "test(listening): reconcile QA and disclosure boundaries"
```

Only add files that actually changed; do not stage unchanged optional paths.

---

## Task 12: Document the Exact Implemented Evidence

**Files:**

- Create: `docs/PHASE_2_LISTENING_PILOT_001.md`
- Modify: `docs/PHASE_2_LISTENING_CONTRACT.md`
- Modify: `docs/PHASE_2_CONTENT_QA_WORKFLOW.md`
- Modify: `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md`
- Modify: `handoff.md`

- [ ] **Step 1: Write the evidence record from measured output**

Document source page/audio/policy URLs, measured bytes/durations/hashes, exact credits, third-party assessment, transcript normalization, full-listen discrepancies, 2/8 question matrix, answer/accepted-variant rationale, `NEEDS_REVIEW`, default `isDiagnosticEligible:false`, and `PENDING_HUMAN_SIGN_OFF`.

- [ ] **Step 2: Document lifecycle and migration boundaries**

Record all four learner modes, post-completion-only transcript behavior, shared playback, legacy contest repair hints, canonical section validation, no auto-backfill, and fail-closed publication.

- [ ] **Step 3: Preserve historical audit checkpoints**

Label PR19 values as historical. Add one current post-PR20 section only after final audits. Do not call historical values current and do not claim real database, deployed playback, screen-reader certification, calibration, or publication approval.

- [ ] **Step 4: Check documentation for stale/current contradictions**

```powershell
$Docs = @(
  "docs/PHASE_2_LISTENING_PILOT_001.md",
  "docs/PHASE_2_LISTENING_CONTRACT.md",
  "docs/PHASE_2_CONTENT_QA_WORKFLOW.md",
  "docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md",
  "handoff.md"
)
Select-String -Path $Docs -Pattern "current|remains|143245|85c4f3e1|Listening problems|Listening questions" -Context 1,1
```

- [ ] **Step 5: Suggested commit after explicit authorization**

```powershell
git add -- docs/PHASE_2_LISTENING_PILOT_001.md docs/PHASE_2_LISTENING_CONTRACT.md docs/PHASE_2_CONTENT_QA_WORKFLOW.md docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md handoff.md
git commit -m "docs: record Phase 2 Listening pilot evidence"
```

---

## Task 13: Full Verification and Static Media Delivery

**Files:**

- Verify all changed files
- Do not modify protected or unrelated files

- [ ] **Step 1: Run the media and focused suites**

```powershell
npm.cmd exec tsx -- -r tsconfig-paths/register scripts/verify-listening-media.ts
npm.cmd run test -- `
  src/lib/content-packs/listening-rights-evidence.test.ts `
  scripts/verify-listening-media.test.ts `
  src/lib/questions/listening-content.test.ts `
  src/lib/listening-transcript-review.test.ts `
  src/components/questions/ListeningMediaPlayer.test.tsx `
  src/components/questions/ListeningTranscriptCard.test.tsx `
  src/components/questions/ListeningQuestion.test.tsx `
  src/app/api/submissions/route.test.ts `
  src/lib/diagnostic-security.test.ts `
  src/app/diagnostic/result/page.test.tsx `
  src/lib/contests.test.ts `
  src/app/contests/[id]/start/page.test.tsx `
  src/app/contests/[id]/result/page.test.tsx `
  src/lib/admin/contest-listening.test.ts `
  src/lib/admin/contest-mutations.test.ts `
  src/lib/import/listening-import.test.ts `
  src/lib/content-packs/qa.test.ts `
  src/lib/content-audit.test.ts `
  src/lib/dto/learner-security.test.ts
```

- [ ] **Step 2: Run the complete static checks and suite**

```powershell
npm.cmd run test
if ($LASTEXITCODE -ne 0) { throw "Full Vitest failed." }
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }
npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw "Lint failed." }
git diff --check
if ($LASTEXITCODE -ne 0) { throw "git diff --check failed." }
```

- [ ] **Step 3: Build against unreachable synthetic services**

Use a clean external snapshot if the established repository build procedure requires it. Set deliberately unreachable loopback PostgreSQL URLs, blank provider credentials, and disabled telemetry. Expect only fixed generic fail-closed database collection logs; no real credentials or services.

```powershell
$env:DATABASE_URL = "postgresql://invalid:invalid@127.0.0.1:1/englishphile_pr20_build"
$env:DIRECT_URL = $env:DATABASE_URL
$env:OPENAI_API_KEY = ""
$env:ANTHROPIC_API_KEY = ""
$env:NEXT_TELEMETRY_DISABLED = "1"
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Production build failed." }
```

- [ ] **Step 4: Verify built static media responses and ranges**

Start the built server on an unused loopback port. For each media path, assert `200`, `Content-Type: audio/mpeg`, exact full byte length, then request `Range: bytes=0-1023` and assert `206`, a valid `Content-Range`, and exactly 1024 response bytes. Stop the process cleanly. Do not claim remote/deployed playback.

- [ ] **Step 5: Run two direct silent audits outside the repository**

```powershell
$AuditDir = Join-Path ([IO.Path]::GetTempPath()) ("englishphile-pr20-audit-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $AuditDir | Out-Null

npm.cmd run --silent audit:content-packs -- --format=json > (Join-Path $AuditDir "audit-1.json")
if ($LASTEXITCODE -ne 0) { throw "Audit 1 failed." }
npm.cmd run --silent audit:content-packs -- --format=json > (Join-Path $AuditDir "audit-2.json")
if ($LASTEXITCODE -ne 0) { throw "Audit 2 failed." }

$Hash1 = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $AuditDir "audit-1.json")).Hash.ToLowerInvariant()
$Hash2 = (Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $AuditDir "audit-2.json")).Hash.ToLowerInvariant()
if ($Hash1 -ne $Hash2) { throw "Audits are not byte-identical." }
```

Parse the reports and assert 3 packs, 103 problems, 503 questions, Listening 2/8, renderer issues 0, normalizer warnings 0, pronunciation span issues 0, inventory errors false. Observe and then record final bytes/hash/short-explanation/duplicate-group values.

- [ ] **Step 6: Run encoding and residue checks**

For every changed/new text file: strict UTF-8, no BOM, no NUL, final newline, no trailing whitespace. Scan added lines for `.only`, new `.skip`, `console.*`, broad `any`, ESLint suppression, `@ts-ignore`, `@ts-expect-error`, placeholder markers, secrets, source transcript leakage, and temporary paths. Confirm no `.patch`, audit JSON, download copy, or debug script remains in the repository.

- [ ] **Step 7: Confirm final scope and empty index**

```powershell
if (@(git diff --cached --name-only).Count -ne 0) { throw "Index is not empty." }
git status --short --branch
```

The only unrelated status entry remains `?? walkthrough.md`; do not inspect it.

---

## Task 14: Review, Handoff, and Optional Publication of the Branch

**Files:**

- Review: complete PR20 diff
- Update only if evidence changed: `docs/PHASE_2_LISTENING_PILOT_001.md`, `docs/PHASE_2_CONTENT_QA_WORKFLOW.md`, `docs/PHASE_2_PRODUCT_CONTENT_AUDIT.md`, `handoff.md`

- [ ] **Step 1: Apply `superpowers:verification-before-completion`**

Do not state complete/passing based on earlier output. Re-run the required commands or cite fresh output from Task 13.

- [ ] **Step 2: Apply `superpowers:requesting-code-review`**

Request an independent review focused on:

- source rights and third-party status;
- exact media bytes and transcript listen-check;
- all four transcript authorization paths;
- learner disclosure boundaries;
- standalone contest legacy/canonical migration;
- all activation/publication paths;
- real 2/8 content quality and answer uniqueness;
- audit non-disclosure and deterministic ordering.

- [ ] **Step 3: Address actionable review feedback with `superpowers:receiving-code-review`**

Verify each finding technically before changing code. Use TDD for every correction. Re-run the affected focused suites plus the full completion gate.

- [ ] **Step 4: Present the exact final evidence and request integration authorization**

Report exact changed files, measured media/evidence values, 2/8 matrix, transcript lifecycle, focused/full test counts, typecheck/lint/build, static 200/206 checks, two audit hashes/bytes/counts, Git identity/index/status, and evidence boundaries.

- [ ] **Step 5: Only after explicit authorization, finish the branch**

Use `superpowers:finishing-a-development-branch` and the GitHub `yeet` skill if the user asks to commit/push/open the PR. Never include `walkthrough.md`. Confirm the intended diff before every write to GitHub.

---

## Plan Self-Review Checklist

- [ ] Every approved design section maps to at least one task above.
- [ ] No task changes Prisma schema/migrations or connects to a real database/provider.
- [ ] Both exact official source page URLs and direct MP3 URLs are literal and bounded.
- [ ] `isDiagnosticEligible:false` is proven through the existing Prisma default rather than an ignored JSON key.
- [ ] Practice, diagnostic, problem-backed contest, and standalone contest each have before/after/foreign/incomplete tests.
- [ ] Standalone canonical metadata and legacy repair hints are never conflated.
- [ ] Shared player and transcript card remove duplicate runtime contracts.
- [ ] Rights/media validation never enters the production client bundle.
- [ ] Audit and learner responses serialize no sensitive Listening content.
- [ ] Final dynamic figures are observed, not predicted.
- [ ] `walkthrough.md` remains completely untouched.
