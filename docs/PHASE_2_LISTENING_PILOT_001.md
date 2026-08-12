# Phase 2 Listening Pilot 001 — measured evidence record

Status: repository-local candidate content; `NEEDS_REVIEW` and
`PENDING_HUMAN_SIGN_OFF`. This is not a publication decision.

## Scope and evidence boundary

The pilot adds two complete VOA MP3 assets, two importer-selected split files,
two problems, and eight questions. The evidence below is from repository files
and recorded local verification. It does **not** establish a real database row,
an executed import, publication, deployed playback/range delivery, browser or
screen-reader certification, calibration, or final human approval.

| Asset | Official page | Official audio URL | Local MP3 | Measured bytes / duration | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| Conversation Strategies | [VOA page](https://learningenglish.voanews.com/a/how-do-i-continue-a-conversation-in-english/5240355.html) | `https://voa-audio.voanews.eu/vle/2020/01/10/40adeb50-c35d-4eeb-b3c7-cf994ff904e3_hq.mp3?download=1` | `public/media/listening/phase2-listening-pilot-001/continue-a-conversation-v1.mp3` | 2,906,532 / 181,629 ms | `2f358c36f0f11c8ab362af3a704ed28ba250a090c499b580e78f419edbfaba09` |
| Living Science Exhibit | [VOA page](https://learningenglish.voanews.com/a/science-museum-los-angeles/666856.html) | `https://av.voanews.com/Videoroot/Archive/media/VOA_LearningEnglish/85/107/se-ed-outdoor-laboratory-17may12.Mp3?download=1` | `public/media/listening/phase2-listening-pilot-001/living-science-exhibit-v1.mp3` | 950,648 / 236,513 ms | `6f8db4e76e44de31f4f899ed78332abf37cf9c3cd12f9bd802f42865837ffa3c` |

The registry records the same VOA reuse-policy URL
`https://learningenglish.voanews.com/p/6861.html` and terms URL
`https://learningenglish.voanews.com/p/6021.html` for both assets, checked on
`2026-08-09`. Learner credits are exactly:

- “Nguồn: VOA Learning English. Jill Robbins viết bài; Ashley Thompson biên tập.”
- “Nguồn: VOA Learning English. Mike O'Sullivan và Jerilyn Watson đóng góp; Bob Doughty dẫn đọc.”

For each asset the recorded third-party assessment is `CLEAR`: the official
article and approved MP3 name only those VOA Learning English contributors; no
third-party byline, agency attribution, or reuse restriction was observed in
those source materials. This is a recorded source-material assessment, not
legal advice or a final rights/publication approval.

## Transcript and full-listen record

Both official VOA transcripts use
`CRLF_TO_LF_TRIM_LINE_ENDS_COLLAPSE_BLANK_LINES_FINAL_LF` normalization. The
registry records `VERIFIED_FULL_AUDIO` and an empty ordered discrepancy array
for each asset:

| Asset | Normalized transcript | Lines / UTF-8 bytes | SHA-256 | Full-listen discrepancies |
| --- | --- | ---: | --- | --- |
| Conversation Strategies | `evidence/transcripts/continue-a-conversation-v1.transcript.txt` | 44 / 2,100 | `71468f5ef772110455d3210dbbd66ad1fad49d9572ac50c5ad5f39024bbd013d` | none recorded |
| Living Science Exhibit | `evidence/transcripts/living-science-exhibit-v1.transcript.txt` | 35 / 2,966 | `12dc1da1223bf17fb5ca8d9e5be7940f263bc8c5a27cbc56330e4d1f4614e061` | none recorded |

## 2/8 question matrix and answer boundary

`01-listening-mcq.json` is one B2 `LISTENING_MCQ` problem with four ordered
A–D questions; its recorded keys are A (main purpose), B (early follow-up
detail), C (later yes/no expansion), and D (slow/clear-speech inference).
`02-listening-short-answer.json` is one C1 `LISTENING_SHORT_ANSWER` problem:
parking lot (2 accepted variants), changed habitat/permanent water (5),
contact with nature (3), and participation (5). The variants are bounded
source-supported formulations for the requested information, are distinct
under the deterministic scorer normalization, and were checked through that
scorer. They are not a calibration or semantic-ambiguity approval. B2
distractor rationales are review metadata and are not learner DTO data.

All raw pilot problems and questions declare `reviewStatus:
"PENDING_HUMAN_SIGN_OFF"`; normal import targets remain `NEEDS_REVIEW`. The
pack deliberately omits `isDiagnosticEligible`; the persisted default remains
`false`. No task performed an import or changed a database row.

## Implemented lifecycle boundaries

One canonical `metadata.listening` descriptor and the shared player serve four
learner modes: Gym/problem practice, diagnostic attempt/result, problem-backed
contest, and standalone contest section. Ready playback is native, labelled,
non-autoplay, and uses the same safe presentation. Missing/malformed/archived
or runtime-failed media fails closed and suppresses answer controls.

Transcript text is hidden during an attempt. It can be projected only after a
persisted successful practice submission, an owned finalized diagnostic result,
or an owned finalized contest result; the server-only loader rechecks recorded
IDs, ownership, lifecycle state, published problem/question state, descriptor
validity, and exact-asset agreement. It returns only part label, language tag,
and transcript. This is implementation/test evidence, not a deployed-browser
claim.

Standalone contest sections use canonical `ContestSection.metadata.listening`.
Legacy `ContestSection.audioUrl` and `transcript` remain admin repair hints,
are not learner evidence, and cannot satisfy publication. A standalone
Listening section is publishable only with a complete canonical descriptor and
canonical `LISTENING_MCQ`/`LISTENING_SHORT_ANSWER` questions; the locked
publication transaction revalidates this. There is no automatic legacy
backfill. Question `type` is the canonical section discriminator; mismatched
skill labels do not bypass Listening validation or learner playback/transcript
review. The legacy problem editor cannot activate a contest that retains
standalone sections, and section/question mutations are limited to `DRAFT`;
the locked canonical publisher remains the only standalone activation path.

## Post-PR20 repository-local checkpoint

This is the first post-PR20 audit checkpoint, measured after the pilot pack
and reconciliation tests—not a replacement for historical PR18/PR19 values.
Two direct JSON audit captures were byte-identical: 143,677 UTF-8 bytes and
SHA-256 `f3bdc8396d0687d8044fcdeaa382d125d0c9e813c2e3dfe5cb085e1b672d7831`.
They reported 3 packs, 19 selected split files, 103 problems, 503 questions,
4 `LISTENING_MCQ`, 4 `LISTENING_SHORT_ANSWER`, zero renderer-incompatible
options, normalizer warnings, invalid Pronunciation target spans, Listening
contract issues, manifest mismatches, malformed inputs, and inventory errors;
the observed heuristic counts were 409 short explanations and 3 duplicate
prompt groups. The local media verifier reported `verified=2; status=PASS`.

No final audit of a real database, deployed asset delivery, browser playback,
screen reader, human linguistic review, accessibility certification,
calibration, or publication approval was performed or is claimed.
