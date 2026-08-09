# Phase 2 PR20 Listening Pilot Vertical Slice — Design

**Date:** 2026-08-09

**Status:** Approved in conversation; awaiting repository commit and final user review

**Target repository path:** `docs/superpowers/specs/2026-08-09-phase2-pr20-listening-pilot-design.md`

## 1. Purpose

PR20 delivers the first bounded, legally sourced Listening content vertical slice for Englishphile. It must make Listening usable across practice, diagnostic, problem-backed contest, and standalone contest flows while preserving the fail-closed PR19 contract.

The PR contains two Listening problems and eight questions in a dedicated content pack. It also adds versioned local audio assets, repository rights evidence, after-submission transcript delivery, and an admin-reviewed canonical migration path for legacy standalone contest audio.

All new content remains `NEEDS_REVIEW`, `isDiagnosticEligible: false`, and `PENDING_HUMAN_SIGN_OFF`. Structural validity is not linguistic, difficulty, calibration, accessibility, or publication approval.

## 2. Approved Sources

PR20 uses two whole, unedited VOA Learning English programs:

1. **B2 Listening MCQ** — [How Do I Continue a Conversation in English?](https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html), published 2021-01-01, displayed duration 3:01.
2. **C1 Listening Short Answer** — [A Living Science Exhibit Grows at a Museum](https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html), published 2012-05-16, displayed duration 3:57.

VOA is the primary source because its Learning English reuse policy permits reuse with credit while excluding third-party material. The implementation must record and check:

- VOA reuse-policy URL: `https://learningenglish.voanews.com/p/6861.html`.
- VOA terms URL: `https://learningenglish.voanews.com/p/6021.html`.
- Article URL and exact direct MP3 URL.
- VOA author/editor/contributor credits.
- Absence of AP, Reuters, AFP, or another third-party restriction applying to the reused audio or transcript.

Images from the article pages are not reused.

## 3. Scope

### 3.1 Included

- Two exact-source MP3 files committed under `public/media/listening/phase2-listening-pilot-001/`.
- A repository rights-evidence registry for both assets.
- A dedicated pack `content-packs/phase2-listening-pilot-001` with two problems and eight questions.
- Four B2 `LISTENING_MCQ` questions.
- Four C1 `LISTENING_SHORT_ANSWER` questions.
- After-submission transcript disclosure in practice, diagnostic, problem-backed contest, and standalone contest flows.
- One shared safe playback component and one shared transcript review component.
- One server-only transcript authorization/projection boundary.
- Canonical `ContestSection.metadata.listening` validation and admin repair fields.
- Fail-closed treatment of legacy `ContestSection.audioUrl` and `ContestSection.transcript`.
- Tests, content audit reconciliation, and Phase 2 documentation.
- A dev-only MP3 metadata dependency if the repository does not already contain a reliable equivalent.

### 3.2 Excluded

- Prisma schema changes or migrations.
- Automatic database backfill.
- Real database inspection or mutation.
- Importing or publishing the new pack.
- Deploying or uploading media to an external provider.
- Hotlinking VOA media at runtime.
- Audio editing, clipping, compilation, or re-encoding.
- Autoplay, play-count limits, or client-side playback policing.
- Transcript disclosure during an attempt.
- Canonical answer, accepted-answer, raw-answer, explanation, or rights-evidence disclosure to learners.
- Canonical contest metadata columns in the Excel contest importer. Legacy columns remain repair hints only; a future PR may extend the spreadsheet format.
- Unrelated non-Listening refactors or content changes.
- Browser/screen-reader certification or publication approval.

## 4. Architecture

PR20 is one vertical-slice PR with bounded internal layers:

```text
VOA article + exact MP3
        |
        v
Deterministic acquisition gate
(policy, credit, third-party screen, MIME, bytes, duration,
 MP3 SHA-256, transcript SHA-256, full listen-check)
        |
        v
Repository artifacts
(two versioned MP3s, rights registry, dedicated content pack)
        |
        v
One canonical Listening contract
        |
        +--> Practice submission --> transcript review card
        +--> Diagnostic result  --> transcript review card
        +--> Contest result     --> transcript review card
             (problem-backed and standalone)
```

The existing PR19 contract remains the source of truth. Mode-specific pages and APIs adapt to shared server/client helpers rather than reimplementing validation or disclosure rules.

## 5. Repository Artifacts

### 5.1 Media

```text
public/media/listening/phase2-listening-pilot-001/
├── continue-a-conversation-v1.mp3
└── living-science-exhibit-v1.mp3
```

The committed files must be exact downloaded VOA bytes. The implementation must download each file twice into an external temporary directory and require identical SHA-256 values before copying one verified file into the repository.

### 5.2 Content pack

```text
content-packs/phase2-listening-pilot-001/
├── manifest.json
├── 01-listening-mcq.json
├── 02-listening-short-answer.json
└── rights-evidence.json
```

The pack must follow the repository's existing manifest, file-ordering, identifier, slug, status, and UTF-8 conventions.

## 6. Canonical Listening Data

### 6.1 Question descriptors

Listening questions continue to use the PR19 descriptor at `question.metadata.listening`. Four questions sharing one asset must contain contract-equivalent descriptors. Their question prompts, answers, options, and explanations differ, but playback, transcript, attribution, rights, and failure behavior do not.

The implementation must reject an asset group if repeated descriptors disagree on transcript, transcript policy, attribution, rights evidence, MIME, byte length, duration, availability, or asset reference.

### 6.2 Standalone contest descriptors

Standalone Listening sections use the same descriptor at `ContestSection.metadata.listening`. Existing JSON metadata storage is sufficient, so PR20 adds no schema or migration.

Legacy `audioUrl` and `transcript` values:

- may remain visible to authorized admins as repair hints;
- do not satisfy canonical validation;
- are never automatically copied into `metadata.listening`;
- cannot make a section publishable;
- never become learner transcript evidence.

### 6.3 Rights evidence registry

`rights-evidence.json` is versioned and contains one record per asset. Every record has the following required fields and validation rules:

| Field | Rule |
|---|---|
| `id` | Unique stable internal ID such as `phase2-listening-pilot-001:voa-asset-01` |
| `sourcePageUrl` | Exact approved VOA article URL |
| `sourceAudioUrl` | Exact HTTPS MP3 URL used for both verified downloads |
| `reusePolicyUrl` | Exact VOA reuse-policy URL |
| `checkedAt` | ISO calendar date on which the rights and third-party screen was completed |
| `creditText` | Exact attribution shown to learners |
| `thirdPartyAssessment.status` | Exact bounded value `CLEAR` |
| `thirdPartyAssessment.notes` | Specific evidence that no AP/Reuters/AFP/other restriction applies to reused audio/text |
| `media.repositoryPath` | Versioned same-origin `/media/listening/...-vN.mp3` path |
| `media.mimeType` | Exact `audio/mpeg` |
| `media.byteLength` | Integer measured from committed bytes |
| `media.durationMs` | Integer measured by the repository media verifier |
| `media.sha256` | Lowercase 64-character SHA-256 of committed MP3 bytes |
| `transcript.source` | Exact bounded value `OFFICIAL_VOA` |
| `transcript.normalization` | Exact declared normalization contract from Section 7 |
| `transcript.sha256` | Lowercase 64-character SHA-256 of normalized transcript text |
| `transcript.listenCheck` | Exact bounded value `VERIFIED_FULL_AUDIO` |
| `transcript.discrepancies` | Ordered array; empty only when the full listen-check found none |

The concrete byte length, duration, hashes, source MP3 URL, credits, and assessment notes are derived from verified source bytes during implementation; the evidence file is not authored from page-display metadata alone.

`evidenceRef` stored in Listening metadata is the stable internal evidence ID, not a URL. Learner DTOs never expose the evidence registry.

## 7. Transcript Normalization and Verification

The official VOA transcript is authoritative. Permitted normalization is limited to:

- CRLF and CR to LF;
- removing trailing whitespace from lines;
- normalizing repeated blank lines;
- repository-standard final newline and JSON formatting.

The implementation must not silently change wording, meaningful punctuation, speaker attribution, or grammatical forms. A human full-audio listen-check compares the entire committed MP3 against the normalized official transcript.

Every discrepancy is recorded. A discrepancy affecting a question, answer, accepted variant, inference, or speaker purpose blocks that asset/question until resolved. The implementation does not "correct" VOA without an explicit evidence record.

## 8. Content Blueprint

### 8.1 B2 Listening MCQ

The first problem contains four options A-D for every question:

1. Main idea.
2. Factual detail from an early section.
3. Factual detail from a later section.
4. Simple inference.

Distractors must be plausible from the audio context but wrong in one identifiable detail. Each question must have one uniquely defensible key. Questions must be answerable from audio alone and must not require the transcript or outside knowledge.

### 8.2 C1 Listening Short Answer

The second problem contains:

1. Precise factual detail.
2. A second precise detail from a different portion.
3. Paraphrase recognition.
4. Inference or speaker purpose.

Each answer has one to eight bounded, unique accepted variants using the existing scorer normalization. Accepted variants must not be expanded until nearly any semantically related answer passes. If a response cannot be scored reliably with a small explicit set, the question is replaced rather than weakened.

### 8.3 Editorial status

Both problems remain:

- `NEEDS_REVIEW`;
- `isDiagnosticEligible: false`;
- `PENDING_HUMAN_SIGN_OFF`.

Keys are determined linguistically, not moved to manufacture answer-position balance. Explanations must be substantive and refer only to evidence available in the audio.

## 9. Learner and Review DTO Boundaries

### 9.1 During an attempt

The existing learner-safe Listening presentation remains unchanged in principle. It exposes only playback and safe question data. `transcript` remains `null` before submission.

Initial HTML, API JSON, and hydration payloads must not contain transcript text, canonical answers, accepted variants, explanations, raw metadata, rights evidence, provider details, or credentials.

### 9.2 After submission

PR20 introduces a separate bounded projection:

```ts
type ListeningTranscriptReviewDTO = {
  partLabel: string | null;
  languageTag: string;
  transcript: string;
};
```

It deliberately excludes:

- question/problem IDs not required by the UI;
- `assetRef` and `evidenceRef`;
- correct options;
- accepted-answer variants;
- raw answers;
- explanations;
- rights details;
- user/provider data.

The server groups repeated validated descriptors by exact `assetRef` before projection, so each asset transcript appears once. Conflicting descriptors for the same asset fail closed as a group.

## 10. Authorization and Transcript Lifecycle

A server-only helper owns transcript disclosure. It is not importable by client components.

The helper:

1. verifies the authenticated owner;
2. verifies successful submission persistence or completed-attempt state;
3. loads only the relevant Listening descriptors;
4. validates each descriptor using the canonical contract;
5. groups consistent descriptors by exact `assetRef`;
6. returns the bounded review DTOs in deterministic problem/section order;
7. returns no transcript for unauthorized, incomplete, invalid, archived, or inconsistent state.

### 10.1 Practice

The practice/submission endpoint returns a transcript review DTO only after the learner answer has been successfully saved. A failed database write, rejected origin, invalid question, unauthenticated request, or non-Listening question returns no transcript.

Fetching a practice question never becomes a transcript endpoint. A refresh may recover a transcript only through a persisted, owned submission review path.

### 10.2 Diagnostic

The diagnostic start page never receives transcript text. The result page can project transcripts only when the diagnostic attempt belongs to the current user, is complete, and records the relevant Listening question IDs.

### 10.3 Contest

The contest start page never receives transcript text. The result page can project transcripts only for an owned, completed attempt.

Both problem-backed Listening and standalone Listening sections use the same authorization and review projection. Section/question repetition must not duplicate a transcript card.

## 11. Shared UI Components

### 11.1 `ListeningMediaPlayer`

The playback component consumes a safe validated presentation and provides:

- native `<audio controls>`;
- `preload="metadata"`;
- no autoplay;
- accessible Vietnamese labeling and linked description;
- source-error handling that removes the player and associated answer controls;
- a fixed generic unavailable state with no raw error details.

Problem-backed Listening and standalone contest Listening use this shared component. PR20 must not preserve two independent playback contracts.

### 11.2 `ListeningTranscriptCard`

The review component consumes only `ListeningTranscriptReviewDTO` and uses semantic `<details>` and `<summary>`:

- summary label: `Xem transcript`;
- collapsed by default;
- transcript rendered as escaped text, never raw HTML;
- unique stable DOM IDs where descriptions require them;
- one card per validated asset.

The component does not decide whether a learner is authorized. Rendering it is only possible after the server projection succeeds.

## 12. Contest Admin Migration

The authorized contest editor gains a canonical Listening group for:

- asset reference;
- availability;
- MIME type;
- byte length;
- duration;
- transcript text;
- transcript language tag;
- transcript availability policy;
- attribution;
- rights classification;
- evidence reference;
- optional part label;
- unavailable behavior.

Incomplete DRAFT data may be saved for continued repair. All publication paths reject missing, legacy-only, malformed, unavailable, archived, or accessor/inherited canonical data.

Admin pages may display legacy `audioUrl` and `transcript` as bounded repair context under existing authorization. They must never automatically derive canonical evidence or publication readiness from those values.

No real database rows are inspected or migrated in PR20.

## 13. Import Behavior

The existing Listening import normalization remains bounded and non-mutating. The new content pack must normalize without structural warnings and remain `NEEDS_REVIEW`.

Legacy contest spreadsheet fields such as `audio_url` and `transcript_admin_only` remain warnings/repair data. They do not populate canonical `metadata.listening` and cannot satisfy publication validation.

PR20 does not add a new canonical contest spreadsheet schema. That is intentionally separated because it requires a versioned external authoring contract and dedicated compatibility review.

## 14. Error Handling

| Failure | Required behavior |
|---|---|
| VOA policy or third-party status is unclear | Exclude the asset; do not proceed |
| Two downloads produce different hashes | Stop and investigate; do not choose one arbitrarily |
| MIME, bytes, duration, or hash does not match | Media verification fails |
| Transcript differs materially from audio | Block the affected asset/questions |
| Listening descriptor is invalid | Fixed unavailable UI plus blocking QA/publication error |
| Runtime audio source fails | Remove player and answer controls |
| Submission persistence fails | Do not return transcript |
| Attempt is incomplete or foreign-owned | Do not return transcript or confirm its existence |
| Same asset has conflicting descriptors | Fail closed for the complete group |
| Standalone contest has legacy fields only | Require admin repair; block publication |
| Build-time database read reaches synthetic unreachable URL | Fail closed with fixed generic logging; never use real credentials |

Production logs and audit JSON must not serialize transcript text, answers, accepted variants, raw malformed metadata, rights evidence, credentials, provider data, or unnecessary user identifiers.

## 15. Verification Strategy

### 15.1 Media verification

Use `music-metadata` as a direct dev dependency. If it is already a direct dependency at the canonical base, reuse the installed version rather than adding a duplicate declaration. Tests/helpers read the committed MP3 bytes and verify:

- SHA-256;
- byte length;
- MP3 format/codec;
- duration against the descriptor within a documented small tolerance;
- versioned path;
- transcript hash;
- unique and correctly referenced evidence IDs.

Production runtime code must not import the metadata parser.

### 15.2 Real-content tests

Tests load the real pack and real assets, not reconstructed fixtures. They assert:

- exactly two problems and eight questions;
- four MCQs and four short-answer questions;
- one consistent asset per problem;
- valid contracts and bounded answer shapes;
- exact A-D option ordering for MCQ;
- unique accepted variants after normalization;
- substantive prompts/explanations;
- required editorial statuses;
- learner non-disclosure;
- no caller mutation.

### 15.3 Transcript disclosure matrix

Tests use actual public production exports with injected persistence clients where supported:

- practice before submission, failed write, successful write, and foreign-user cases;
- diagnostic incomplete, foreign-owned, completed-owned, and duplicate-asset cases;
- problem-backed and standalone contest equivalents;
- malformed, archived, unavailable, inherited, accessor-backed, and throwing-getter data;
- conflicting descriptors for one asset;
- complete serialized-response non-disclosure.

### 15.4 UI and accessibility

Component tests verify:

- native controls and no autoplay;
- metadata preload;
- default-collapsed transcript cards;
- accessible Vietnamese labels;
- unique IDs;
- escaped transcript rendering;
- disabled and previous-answer states;
- fixed unavailable status;
- removal of answer controls after runtime source failure;
- absence of transcript in initial markup/payload.

No screen-reader certification is claimed without human testing.

### 15.5 Contest migration

Tests verify:

- incomplete DRAFT repair state can be saved;
- every publish path rejects incomplete canonical data;
- legacy-only data remains unpublishable;
- canonical admin repair is accepted structurally;
- no automatic backfill or unrelated row mutation;
- non-Listening contest behavior is unchanged.

## 16. Audit Reconciliation

Expected inventory arithmetic after adding the dedicated pack:

- packs: 2 to 3;
- problems: 101 to 103;
- questions: 495 to 503;
- Listening problems/questions: 0/0 to 2/8;
- renderer-incompatible options: remains 0;
- normalizer warnings: remains 0;
- invalid Pronunciation spans: remains 0;
- inventory errors: remains false.

The implementation must not predict `shortExplanations`, duplicate groups, serialized bytes, or SHA-256. It records those values only after two fresh direct JSON audits are byte-identical.

## 17. Completion Gate

PR20 is implementation-complete only when all of the following are true:

1. Source rights and third-party checks are documented for both assets.
2. Two independent downloads per asset are hash-identical.
3. Committed MP3 bytes, MIME, size, duration, and hashes match evidence and descriptors.
4. Full-audio transcript listen-check is complete with discrepancies recorded.
5. The 2-problem/8-question pack passes all structural and content tests.
6. Practice, diagnostic, problem-backed contest, and standalone contest disclosure matrices pass.
7. Focused tests pass.
8. Full Vitest passes with no new `.skip` or `.only`.
9. Typecheck, lint, and `git diff --check` pass.
10. Production build passes using deliberately unreachable synthetic database URLs and blank provider credentials.
11. A built static server returns both media files with correct content type and supports bounded range responses (`200`/`206`).
12. Two fresh direct JSON audits are byte-identical and reconcile inventory counts.
13. No debug residue, broad `any`, lint suppression, TypeScript suppression, malformed encoding, BOM, NUL, trailing whitespace, or missing final newline is introduced.
14. No real database/provider is accessed or mutated.
15. Nothing is imported, published, deployed, staged, committed, pushed, or sent to GitHub without separate authorization.
16. Protected `walkthrough.md` is never read, edited, hashed, deleted, or staged.

## 18. Expected Review Boundaries

The PR can claim:

- repository-level provenance and media-byte evidence;
- deterministic structural validation;
- safe DTO and authorization behavior under tests;
- local static media delivery and range support;
- full-audio human listen-check recorded by the implementer;
- content remaining pending human sign-off.

The PR cannot claim:

- real database or production content totals;
- successful import/publication;
- deployed browser playback;
- screen-reader certification;
- final B2/C1 calibration;
- final linguistic, accessibility, or publication approval.

## 19. Implementation Sequencing Inside the Single PR

Although PR20 is one PR, implementation proceeds in recoverable checkpoints:

1. Verify and freeze source/evidence requirements.
2. Add media verification tests, then exact local assets and rights registry.
3. Add real-pack contract tests, then author the 2/8 pack.
4. Add transcript authorization/projection tests, then shared server helper.
5. Add transcript card/player tests, then shared UI components.
6. Wire practice and diagnostic.
7. Wire problem-backed and standalone contest.
8. Add admin repair validation/UI and legacy fail-closed tests.
9. Reconcile import, QA, publication, audit, documentation, build, and static media delivery.

Each checkpoint preserves an empty index and avoids unrelated worktree mutations until the explicit finishing authorization.
