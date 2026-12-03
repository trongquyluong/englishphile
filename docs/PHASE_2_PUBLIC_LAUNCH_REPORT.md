# Englishphile public-launch readiness

**Decision: NO-GO.** The local candidate has unfinished release boundaries,
unverified content and human evidence, and unresolved security and recovery
risks. This is not a Production inspection, publication approval,
accessibility certification, or authorization for PR22.

The code baseline for this report is `cad044b9e7dc7fc85e2345afb2c7527fc9bcd9b1`;
the report itself and any subsequent changes must be included in the final
candidate and verified at its exact commit. Local changes after the earlier
Preview have not been deployed. An older isolated Preview was verified for
uploaded-file parity, but that evidence does not verify this candidate.

## Scope and mode decisions

The owner requires all listed modes in one public release. `FIX_IN_SCOPE`
means additional fixes or verification are required before release; it is not
an assertion that a deployed mode is safe. No mode is currently declared READY,
and disabling a mode does not satisfy this launch scope.

| Mode or journey | Decision | Evidence and open gate |
| --- | --- | --- |
| Signup, sign-in, learner/admin permissions | FIX_IN_SCOPE | Existing permission boundaries and synthetic security tests need exact-candidate browser, session and authorization verification. Public signup must remain learner-only. |
| Diagnostic | FIX_IN_SCOPE | Published fallback, question readiness, answer validation and bounded candidate selection have local tests. An implementer reported a disposable local PostgreSQL probe of concurrent scoring-service submissions; complete end-to-end scoring and result review remain unverified, and separate candidate scans do not share one snapshot. See `src/lib/diagnostic.ts` and `src/lib/diagnostic-safety-proof.ts`. |
| Gym and Use of English practice | FIX_IN_SCOPE | Practice retry, scoring validation and question revision checks have local tests; full learner journeys, content approval and real database concurrency remain open. Scope includes Pronunciation, Multiple Choice, Open Cloze, Guided Cloze, Word Formation, Sentence Transformation, Error Identification, Trios / Gapped Sentences, Collocations, Phrasal Verbs, Transitions and Grammar Focus. |
| Reading | FIX_IN_SCOPE | With Listening disabled, Reading discovery now links to the conservative published bank. Its caps and metadata exclusions can omit legitimate material, and actual learner journeys and content approval remain unverified. |
| Writing | FIX_IN_SCOPE | A local fix explains when feedback is unavailable while preserving saved feedback. Ordinary practice, the configured grader and stored results still need browser/end-to-end verification and approved content. |
| Listening | FIX_IN_SCOPE | The existing pilot's human decisions and required evidence have not been reconciled. Playback and the full learner journey need exact-candidate verification; no completion or accessibility certification is claimed. |
| Contests | FIX_IN_SCOPE | Listing and content checks have local guard tests, but learner start, submit, scoring, private access, results and leaderboard need exact-candidate end-to-end and real-database verification. Some historical results and leaderboards are unavailable when Listening is disabled. |
| Wiki | FIX_IN_SCOPE | Discovery, navigation and mobile/keyboard behavior require exact-candidate smoke testing. Confirm legacy `/theory` handling. |
| Progress, history, analytics and recommendations | FIX_IN_SCOPE | Conservative Listening-disabled guards make parts of history, analytics, wrong-answer review, recommendations and Gym progress/counts unavailable. These are material launch-scope regressions, not completed journeys. |

## Listening review and isolation

The most recent recorded direct Preview observation in the
[PR21B ledger](superpowers/2026-08-24-phase2-pr21b-listening-human-review-ledger.md)
showed the existing session `IN_REVIEW`, a current eight-question snapshot and
delivery coverage of `0/19` **at that observation**, not necessarily now. The
Content reviewer's role-filtered results were not visible to the Delivery
reviewer. Later reports of human approval must be reconciled with the saved
decisions and server-verified evidence. BrowserStack was reported
`BLOCKED_FREE_TIER`; its current persisted status is unverified. Never count a
blocked cell as PASS or infer an outcome from chat.

Preserve the existing session, snapshot and distinct reviewer assignments.
First reconcile and reuse saved valid decisions and matching server-verified
evidence; the assigned reviewers submit only missing or invalid items after
performing their own checks. Finalization requires eight of eight effective
content decisions at PASS, all 19 delivery requirements backed by VERIFIED
evidence, distinct assigned reviewers and a current snapshot, with no
unresolved BLOCKED or NEEDS_CHANGES decisions. Only then perform the approved
finalization, export and SHA-256 verification, retention dry-run and Preview
teardown/fail-closed checks. These are separate from Production readiness.

The local `LISTENING_LEARNER_ENABLED` control and guards cover several
navigation, problem, practice, diagnostic, contest and media paths; they do
not yet prove one complete release boundary. See
`src/lib/listening-learner-access.ts`, `src/proxy.ts`,
`src/lib/diagnostic.ts` and `src/lib/contests.ts`. Legacy metadata with
unrecognized audio-bearing keys, resource limits and deployed media/CDN
behavior remain open. Some disabled-mode query paths use conservative SQL
null checks and bounded scans; they can exclude otherwise safe content and
limit discovery. Synthetic PGlite checks are not proof of real PostgreSQL
semantics, concurrency or performance. Actual enabled and disabled behavior
must be checked on the exact candidate in an independently authorized isolated
Preview before claiming a safe Listening-disabled launch.

## Content inventory and approval

The repository-only structural audit found 103 problems and 503 questions:
101/495 classified CHUYEN, and one four-question Listening problem at each
of B2 and C1. No C2 or HSG items were found. CHUYEN is not a CEFR level.
Reading has 2 problems/10 questions, Writing 1/5 and Listening 2/8. The Use of
English breakdown is Pronunciation 6/30, Multiple Choice 19/95, Open Cloze
4/15, Guided Cloze 4/15, Word Formation 20/100, Sentence Transformation 15/75,
Error Identification 11/55, Trios 3/15, Phrasal Verbs 8/40, Transitions 4/20
and Grammar Focus 4/20. No separate Collocations skill was found; some related
material is classified as Multiple Choice. Short-explanation and duplicate
prompt signals require review.

These counts do not establish current database inventory, sufficient coverage
at each level, publication rights, human approval or published status. Obtain
the approved, publishable bank by type and level through the normal content
workflow; do not publish or import on the strength of repository counts.
Two original four-question Reading drafts, estimated B2 and C2, were prepared
locally and passed structural normalization. They are not approved, imported
or published. Human editorial and level review, rights/originality checks and
database-backed duplicate checks remain necessary.
Future Listening sources must follow `docs/PHASE_2_CONTENT_QA_WORKFLOW.md` and
the source-rights policy; the active pilot snapshot remains unchanged. Source
links are editorial provenance only. Current runtime delivery requires a
permitted, validated same-origin versioned MP3 and a reviewed transcript;
external-link playback and YouTube embeds are not supported. Link-only sources
remain blocked until a separate delivery contract and rights basis are
approved.

## Local changes and verification status

- Local changes add defensive scoring/validation, retry and stale-question
  handling, diagnostic fallback and candidate bounds, partial Listening
  isolation, content-source guidance and targeted dependency updates. Focused
  synthetic tests and independent reviews exist for individual slices; they
  do not establish the complete deployed journey.
- When the Writing grader is unavailable, its form now displays a Vietnamese
  explanation for signed-in learners and guests while keeping submission
  disabled. Nine focused component tests and an independent scoped review
  passed; the configured grader and browser accessibility remain unverified.
- Local synthetic PostgreSQL 17 testing used a new loopback-only database and
  the existing versioned migrations. A service-level concurrent Diagnostic
  submission probe reported one accepted result, one rejection and one saved
  skill profile. Its execution result has not been independently reproduced
  from a retained receipt. These checks do not validate Preview or Production, the
  practice submission route, operational backup readiness, or every
  application concurrency path. See the sanitized local verification receipt
  for evidence and independent-review limits.
- The question revision fingerprint requires older clients to reload. Its
  timestamp-based version can miss same-precision edits, out-of-band writes
  or restored timestamps; concurrent real PostgreSQL edit/submit behavior has
  not been verified. See `src/lib/question-set-version.ts` and
  `src/app/api/submissions/route.ts`.
- The signed diagnostic proof fails closed for unsigned legacy data, after
  authentication-key rotation, and across the existing portable export/restore
  path where proof or its binding is not preserved. This is a recovery and
  accessibility-of-results blocker, not a verified restore. See
  `src/lib/diagnostic-safety-proof.ts` and the portable backup workflow.
- The latest production-scope dependency audit after targeted updates reported
  **0 critical, 3 high, 7 moderate** package-graph entries. Remaining high
  entries involve Prisma and `deepmerge-ts`; a tested major override changes
  Map semantics and is not an accepted fix. The two new scoped overrides cross
  upstream exact pins, so focused compatibility checks do not prove complete
  integration compatibility. Counts do not establish deployed exploitability;
  final-candidate audit and triage remain required.
- A prior restricted synthetic run at an intermediate commit recorded 2,458
  passes, 22 skipped database tests and one stale assertion later corrected.
  It is not a full-suite pass for this candidate. A clean raw-blob export
  build also passed at an earlier commit only. Final-candidate full suite,
  skipped-test accounting, clean tracked-only export build, lint, typecheck,
  real database tests and browser smoke tests: **PENDING**.
- An earlier test invocation inherited the process environment and was
  interrupted. No database or provider request was intended, but incidental
  access during that interval cannot be excluded from the available evidence.
  Subsequent reported focused tests used isolated synthetic configuration.

## Consolidated reviewer checklist

- First reconcile existing saved results and their matching VERIFIED evidence;
  reuse every valid item. The assigned reviewer performs and submits only
  checks or evidence that are missing or invalid.
- The assigned Content reviewer checks all eight existing questions for
  audio/transcript agreement, prompt clarity, answer and accepted variants,
  distractors, explanation, dialect, naturalness, ambiguity and learner
  suitability. Save each actual decision with its own minimized evidence and
  wait for server verification.
- The assigned Delivery reviewer completes the required matrix:
  physical Android/Chrome/TalkBack in Practice with asset 01 and Listening
  MCQ; physical iPhone or iPad/Safari/VoiceOver in Diagnostic with asset 02
  and Listening short answer; BrowserStack Android/Firefox in Contest with
  asset 01 and Listening MCQ; and physical Windows/Edge/NVDA in Practice
  with asset 02 and Listening short answer. Check playback,
  pause/resume/replay, no autoplay, keyboard or touch, labels and focus,
  unavailable states, correct asset and question type, and null transcript
  before submission. Record a genuine free-tier payment blocker as
  `BLOCKED_FREE_TIER`.
- Reconcile the saved state, current session version, assigned roles and
  server-verified evidence before any finalization. Require eight effective
  PASS decisions, 19/19 VERIFIED delivery evidence, the current snapshot and
  distinct reviewers, with no unresolved blocked or needs-changes item. No
  operator substitutes a judgment or submits an invented outcome for either
  reviewer.

## Backup, migrations and rollback

No Production access, migration, backup, import, seed, publication or
deployment is established by this report. Before any separately authorized
release, identify the target and its migration state, verify a restorable
backup including the diagnostic-proof limitations above, and rehearse recovery
in isolation. The repository build generates Prisma Client and builds Next.js;
it is not evidence that migrations were deployed. Use the approved production
migration workflow only after backup and explicit authorization.

Preserve the last verified compatible deployment and configuration. Under
separate operational authorization, restore traffic to it and use a verified
fail-closed feature control; assess schema compatibility and validate core
routes and review data afterward. Do not reset, seed or delete user data as a
rollback shortcut. No backup restoration or rollback has been proven here.

The next release decision requires a separately authorized isolated Preview of
the exact final candidate, complete local and environment-specific checks,
content approvals, reconciled human evidence, a resolved or accepted security
and recovery posture, and passing checks for every in-scope mode.
