# Phase 2 PR18 — Error Identification blocker replacement

Status: `PENDING_HUMAN_SIGN_OFF`

## Scope and provenance

- Branch: `phase2/18-error-identification-blocker-replacement`
- Canonical base: `0f60c2416beb7946899ea8a5ebc22b0bc3527fc3`
- Exactly five replacement identities: `pilot-pack-001:25`,
  `content-pack-002:7`, `content-pack-002:9`, `content-pack-002:27`, and
  `content-pack-002:30`.
- Pilot inventory: 25 rows, 1 replacement, 24 retained.
- Pack 002 inventory: 30 rows, 4 replacements, 26 retained.
- Total: 55 rows, 5 replacements, 50 retained.

PR18 closes the five remaining Error Identification structural blockers left by
PR11A/PR11B. It changes only the two split content files, the focused content,
import, and audit tests, and the Phase 2 documentation listed in the handoff.
No Error Identification production contract, normalizer, scorer, DTO, renderer,
importer, QA, publication, Prisma, dependency, or lockfile implementation was
changed.

## Final replacement matrix

Option text is stored as non-empty strings. Reconstruction follows the existing
pack convention used by the reviewed rows: trim each option for sentence
assembly and join the four parts with one ASCII space. The renderer continues
to display the authored option text verbatim.

| Identity | Prompt | A | B | C | D | Correct part | Correction | Corrected sentence | Rule and ambiguity assessment |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `pilot-pack-001:25` | Each of the candidate must submit a portfolio before the interview. | Each of | the candidate | must submit | a portfolio before the interview. | B | `the candidates` | Each of the candidates must submit a portfolio before the interview. | `each of` selects individual members from a plural set; the noun phrase must be plural. One local number error, no dialect or register ambiguity. |
| `content-pack-002:7` | The committee consists of ten member from each department. | The committee consists | of ten | member | from each department. | C | `members` | The committee consists of ten members from each department. | A cardinal number greater than one requires a plural count noun. The correction is bounded and unique. |
| `content-pack-002:9` | He is a honest employee who always arrives on time. | He is | a honest | employee who always | arrives on time. | B | `an honest` | He is an honest employee who always arrives on time. | Article choice is determined by the vowel sound at the start of `honest`; there is no mandative, dialect, or register dispute. |
| `content-pack-002:27` | The equipment are stored in a locked cabinet. | The equipment | are stored | in a locked | cabinet. | B | `is stored` | The equipment is stored in a locked cabinet. | `equipment` is an uncountable mass noun with singular agreement in standard written English. The finite verb phrase is the only defective span. |
| `content-pack-002:30` | The manager is responsible of reviewing the final report before Friday. | The manager is | responsible | of reviewing | the final report before Friday. | C | `for reviewing` | The manager is responsible for reviewing the final report before Friday. | The adjective `responsible` takes `for` before a duty/activity. The correction is a fixed collocation, not a fuzzy synonym judgment. |

The five explanations are substantive and each is longer than 45 UTF-16 code
units. None is a no-error/trap item, relies on smart-apostrophe handling, or
requires a prescriptive-only mandative reading.

References for the non-trivial rules:

- [Cambridge Dictionary — each](https://dictionary.cambridge.org/grammar/british-grammar/each-every)
- [Cambridge Dictionary — equipment](https://dictionary.cambridge.org/dictionary/english/equipment)
- [Cambridge Dictionary — responsible](https://dictionary.cambridge.org/dictionary/english/responsible)
- [Merriam-Webster — a/an](https://www.merriam-webster.com/dictionary/a)

These references support the structural rule checks; they are not a substitute
for human linguistic, difficulty, calibration, accessibility, or publication
approval.

## Distribution and preservation

Replacement-only correct-part distribution: `A=0, B=3, C=2, D=0`.

Final 55-row Error Identification distribution: `A=4, B=32, C=16, D=3`.
This is an Error Identification-only metric and must not be confused with the
repository audit's global answer-position aggregate.

Every retained row is keyed by `pack + questionNumber`, never by question
number alone. The focused content test hard-codes SHA-256 values computed from
the complete canonical question objects at the stated base:

- pilot retained: 24/24 exact canonical hashes;
- Pack 002 retained: 26/26 exact canonical hashes;
- total retained: 50/50 exact canonical hashes.

The five replacement objects are excluded from the retained hash fixtures and
are asserted by their composite identities, complete options, answer, and
explanation values.

## Contract, scoring, DTO, renderer, import, QA, and publication evidence

- All 55 rows pass the existing `validateErrorIdentificationContract` export
  with `valid=true` and `importDisposition="valid"`.
- All rows expose canonical ordered A/B/C/D options and no legacy `errorPart`,
  `accepted`, or `display` answer fields.
- Scoring tests submit the correct part with each slash-delimited correction
  variant separately; wrong part, wrong correction, blank, `OK`, and malformed
  inputs fail closed.
- Learner DTO assertions inspect object keys and prohibited values structurally;
  they do not use substring matches that would flag benign prompt text.
- Admin preview retains the authorized answer/explanation shape, while learner
  DTOs remain answer-free.
- Renderer tests assert four native radios and HTML-escaped option text for all
  55 rows.
- The real JSON normalizer/import path retains all 55 rows and emits zero
  Error Identification option/answer structural warnings.
- Mocked persisted QA maps all rows with zero Error Identification contract
  errors. Existing publication validation tests remain the production gate for
  structurally valid content.
- Caller/test fixtures clone inputs where necessary; PR18 does not modify the
  production contract to address mutation behavior.

## Audit before and after

Historical post-PR17 baseline:

`rendererIncompatibleOptions=5`, `normalizerWarnings=6`,
`pronunciationWithoutValidTargetSpans=0`, `shortExplanations=410`,
`duplicatePromptGroups=3`, `hasInventoryErrors=false`.

Fresh PR18 result:

`rendererIncompatibleOptions=0`, `normalizerWarnings=0`,
`pronunciationWithoutValidTargetSpans=0`, `shortExplanations=409`,
`duplicatePromptGroups=3`, `hasInventoryErrors=false`.

The audit remains answer-safe: no renderer finding or raw audit row is allowed
to expose `selectedAnswer`, `correctPart`, `correctOptionId`, `correctOption`,
`correction`, `accepted`, `acceptedAnswers`, `display`, or raw `answer`.

Two fresh direct-JSON executions exited 0, each emitted 143,245 stdout bytes,
zero stderr bytes, and the byte-identical SHA-256
`85c4f3e19233306e72b77e44beab068efcff17d7df70ae463458349c659c88a2`.

## Checks and evidence boundaries

Focused suites cover the content, import, and audit tests. Full test,
typecheck, lint, `git diff --check`, strict JSON/duplicate-key/encoding/residue
checks, and two fresh direct-JSON audit runs are required before handoff.

Evidence is repository-local and dictionary-reference based. No real database,
provider, import, publication, migration, seed, deployment, GitHub, or PR
mutation is part of this checkpoint. `PENDING_HUMAN_SIGN_OFF` remains explicit:
structural validity does not claim final human linguistic review, difficulty,
calibration, accessibility, or publication approval.
