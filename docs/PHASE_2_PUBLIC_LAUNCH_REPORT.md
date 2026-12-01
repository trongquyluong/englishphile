# Englishphile public-launch readiness

Status: **BLOCKED — not a release decision**. This report records local
evidence and outstanding gates, not Production inspection, publication
approval, accessibility certification, or authorization for PR22.

## Candidate scope

- Intended learner journeys are signup, diagnostic, Gym practice, progress,
  Contests, and Wiki. Repository routes and checks exist, but the currently
  deployed content inventory and end-to-end public journeys have not been
  verified in this assessment. No mode is declared ready to publish here.
- Unapproved packs must remain unpublished. The repository audit establishes
  structural properties, not human approval or current database state.
- Listening pilot content remains outside the public-release candidate while
  its independent human review, delivery evidence, and separate publication
  gates remain incomplete. The existing Preview session must be preserved.

## Listening separation blocker

The internal Listening review flag is not a learner-delivery kill switch.
Gym and the problem bank expose Listening entry points; diagnostic selection
can use published Listening, including fallback candidates; and contests can
contain both linked problems and standalone Listening sections. Existing
contests and static media require separate consideration. Publication status
alone is therefore not sufficient evidence that every learner route, API,
resume path, contest format, and direct media URL is disabled. Before a
Listening-disabled public release, implement or demonstrate a unified,
fail-closed boundary and test it end-to-end against approved launch scope.
Actual Production content, configuration, and exposure were not inspected.

The most recent direct, read-only Preview reconciliation recorded in the
[PR21B ledger](superpowers/2026-08-24-phase2-pr21b-listening-human-review-ledger.md)
showed the existing session as `IN_REVIEW`, a current eight-question snapshot,
and delivery coverage `0/19` at that observation.
The assigned Content reviewer’s results were not visible from the Delivery
reviewer’s role-filtered view. BrowserStack was previously reported
`BLOCKED_FREE_TIER`; its saved state has not been verified. Human reviewers
must submit their own real results and server-verified evidence; no PASS is
inferred from these notes.

## Local evidence and remaining gates

- Repository content audit: 3 packs, 19 split files, 103 problems, 503
  questions; zero manifest mismatches or inventory errors. These counts are
  repository-only and do not show approved or published database inventory.
- Focused Listening player, transcript, contract, evidence policy/service and
  upload-route tests: 252/252 passed with synthetic loopback database settings
  and provider credentials removed. These tests do not establish real-device
  playback, accessibility certification, or a human review outcome.
- The complete suite subsequently passed 2,279 tests with 22 database tests
  skipped, using a restricted synthetic environment. A prior accidentally
  started suite inherited the process environment and was immediately
  interrupted; no database or provider request was intended, but incidental
  access during that brief interval cannot be ruled out from the evidence.
- Scoped lint (`src scripts`) and typecheck using the isolated verification
  configuration passed. The normal root configuration also traverses an
  unrelated untracked duplicate directory and produces errors there; no files
  in that directory were changed for this assessment. The standard
  `npm run build` compiled but failed typechecking that duplicate directory;
  the isolated production Next.js build in the artifact test passed.
- Production-scope dependency audit returned non-zero with critical and high
  advisory findings, including direct Next.js and other dependencies. One run
  reported 19 advisory summary entries: one critical, 13 high and five
  moderate. These figures are time-sensitive and package/advisory counts have
  different meanings. The installed Next.js version falls within the affected
  ranges of [the `next/og` advisory](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j)
  and [the typed-array cache advisory](https://github.com/advisories/GHSA-673q-mjm6-r5xr).
  The recommended direct Next.js update in that audit was 16.4.6; other direct
  and transitive packages have separate findings and upgrade constraints.
  Triage, update, and re-audit the actual release candidate before public
  launch; do not infer deployed exploitability from the audit alone. A
  dependency implementation/review attempt was interrupted by the agent
  usage limit; no dependency change or successful remediation is claimed.
- A local diagnostic fix aligns the entry check and server guard with usable
  published-content fallback, a minimum of 12 distinct required scored
  questions, and type-correct controls. Focused synthetic tests and independent
  review passed; full candidate checks and real browser/database verification
  remain open. This local fix is not deployed.
- Generic objective scoring had fail-open cases for malformed stored keys and
  empty responses. Local corrections reject empty normalized answers and
  non-scalar option IDs; the first correction passed independent review. A
  follow-up correction rejects non-scalar exact answers; independent review
  passed for both. Neither is deployed. Values already converted to strings at import
  require separate content validation because scoring cannot recover their
  original types.
- Verify signup, authentication, diagnostic, practice submission, progress,
  contest, Wiki, admin access boundaries, keyboard operation, and mobile layout
  in a separately authorized representative environment. Review approved
  content, accessibility, legal/support pages, and current provider/free-tier
  configuration with accountable humans.
- Complete all eight content decisions, 19/19 delivery codes and
  server-verified evidence before a passing Listening finalization. If a
  required device or free-tier cloud cell is unavailable, record the real
  blocker and do not force completion. After the gates pass, reconcile the
  registry export/hash, retention dry-run, and Preview fail-closed teardown.

## Consolidated human review checklist

- The assigned Content reviewer signs in and reviews each of the eight
  existing snapshot questions for audio/transcript agreement, clarity,
  answer and accepted variants, distractors, explanation, dialect,
  naturalness, ambiguity, and learner suitability. Submit the actual
  decision and its own minimized evidence through the normal workflow.
- The assigned Delivery reviewer completes the required combinations:
  physical Android/Chrome/TalkBack with Practice and Listening MCQ;
  physical iPhone or iPad/Safari/VoiceOver with Diagnostic and Listening
  short answer; BrowserStack Android/Firefox with Contest and Listening
  MCQ; physical Windows/Edge/NVDA with Practice and Listening short answer.
  Check playback, pause/resume/replay, no autoplay, operation and focus,
  accessible labels, unavailable states, correct assets and question types,
  and a null transcript before submission. Use the required representative
  catalog and record actual failures or blocks, including a payment prompt
  as `BLOCKED_FREE_TIER`.
- For each submission, redact personal data, upload matching evidence and
  wait for server-side `VERIFIED` status; use the current session version
  and the normal UI's fresh idempotency key. Reconcile eight latest effective
  decisions and all 19 delivery requirements before finalization. No chat
  report or callback alone substitutes for a saved decision and verified
  evidence.

## Migration, backup, and rollback planning

No schema migration, backup, import, seed, publication, or Production change
was executed as part of this assessment. Before a separately authorized
release, identify pending migrations and reviewed data changes, confirm the
correct isolated target, and obtain a verified restorable backup and recovery
plan. The repository's `build` script generates Prisma Client and builds
Next.js; migration deployment is a separate command, not an implicit proof of
an applied migration.

For rollback, preserve the last verified deployment and its compatible
configuration. Under separate operational authorization, revert application
traffic to that deployment and disable the affected feature using a verified
fail-closed control. Assess database compatibility before any rollback; do not
reset, seed, or delete user data as a rollback shortcut. Validate core routes
and review data after recovery. No rollback has been performed or tested here.
