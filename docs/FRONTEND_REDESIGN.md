# Englishphile frontend redesign

## Direction

A study desk for learners preparing for Chuyên Anh and HSG. Navy ink and warm paper carry the library illustration into the interface. Public and reading pages use a serif heading with a readable text measure. Catalogs use aligned rows. Workspaces place passage, question, clock, and actions where a learner needs them. Admin uses the same colors and controls at a denser scale.

| Learner task | Structures compared | Selected structure |
| --- | --- | --- |
| Find a practice set | Filter bar + cards, persistent filter rail + table, level-first index + filters + rows | Level first, then filters alongside rows on wide screens. Titles come first and score and actions align across rows. |
| Work through a timed paper | Full-page scroll, fixed question carousel, passage and questions with persistent clock | Keep the exam's existing scroll or split mode. Make the clock and final actions persistent and use one column where space is limited. |
| Read Wiki on a phone | Search-first chapter list, full-width article with badges, article with expandable contents | Full text in reading order, native contents and answer disclosures, local table scrolling. A side contents column appears only when it fits. |

### Ten structural alternatives for major components

Each column is one component study. Alternatives were assessed for first action, scan order, and behavior at 320 px. The selected option is in bold.

| | Home hero | Contest entry | Vocabulary flashcard | Results |
| --- | --- | --- | --- | --- |
| 1 | Full-bleed illustrated cover | Image grid | Rotating cube | Full-width score |
| 2 | Centered title, art below | Table only | Two faces at once | Circular gauge |
| 3 | Art left, call to action right | Calendar | Prompt over toolbar | Ranking first |
| 4 | Split with inset art | Accordion of papers | Full-screen face | Vertical score cards |
| 5 | Full-bleed art with text overlay | Most recent paper first | Three-column sides | Rubric first |
| 6 | Compact masthead and full-width art | **Ruled list with title, duration and action** | **Single reading face with stable controls** | **Score and attempt context above answer review** |
| 7 | **Editorial title and framed figure; worked example next** | Split with filter sidebar | Cue sidebar + face | Feedback above score |
| 8 | Illustration as a small logo | Tabs for exam type | Stack preview above face | Timeline first |
| 9 | Worked example as primary hero | Compact split by level | Term and example row | Paired chart and score |
| 10 | Art in oversize side rail | Single featured exam with archive below | Word list and active item | Summary sidebar + questions |

## Evidence

The baseline is upstream commit `f0be7ad`, fast-forwarded in the attached worktree from `aac0131`. Existing local modifications in the original checkout were left in place. Route coverage and verification results follow after implementation.

## Screen coverage

The inventory includes the App Router pages and their shared layouts. Dynamic IDs are shown as parameters. The retired classroom and assignment application has no learner page. Its retained API and tables have the same behavior.

| Family | Routes | Visible changes and coverage |
| --- | --- | --- |
| Public | `/`, `/about`, `/contact`, `/status`, `/privacy`, `/terms`, `/unauthorized`, global 404 and error | Library hero, published Wiki example and aligned skill links. New support index, status rows, legal reading measure and contents, shared recovery page. About keeps the founder portrait and timeline established in the current template. |
| Authentication | `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email` | Shared form composition, readable labels and error states. Sign-in retains native submission and token-bearing pages keep their no-referrer policy. |
| Gym catalogs | `/gym`, `/gym/reading`, `/gym/listening`, `/gym/writing`, `/gym/use-of-english`, `/skills`, `/problems` | Skill index and recommendation sidebar. Level links, filter rail, count, ruled results and aligned score/actions at desktop, stacked controls on small screens. Existing catalog metadata and filters are reused. |
| Gym work and review | `/problems/[slug]`, `/problems/[slug]?submission=…`, `/practice/random`, `/practice/adaptive`, `/gym/writing/grader`, `/gym/writing/history` | Focus toolbar, question navigation, reading passage geometry, audio control groups, aligned score and individual answers, saved Writing rows and forms. Existing exercise renderers, draft keys and submission APIs stay in use. |
| Contests | `/contests`, `/contests/[id]`, `/contests/[id]/start`, `/contests/[id]/result`, `/contests/[id]/leaderboard`, `/contests/[id]/mock`, `/contests/[id]/mock/review/[attempt]` | Ruled paper index with time and score, separate start area, steady timer with warning text, reusable action bar, rebalanced reading desk and results. Score and review use the existing public learner projection. |
| Vocabulary | `/vocabulary`, `/gym/vocabulary`, guided study, custom picker, flashcards, matching, recall, and results | Rebalanced study and options, search and selection rail, a stable flashcard surface, localized progress and compact secondary modes. The local progress store and catalog are reused. |
| Wiki | `/wiki` with category and search, `/wiki/[slug]`, `/theory` compatibility redirect | Topic rail, scoped results with counts, narrower article column, keyboard-visible contents and scrollable tables, native answer disclosure and relevant Gym links. |
| Learner account | `/dashboard`, `/profile`, `/recommendations`, `/wrong-questions`, `/analytics`, `/analytics/skills/[skillType]`, `/notifications` | New page hierarchy, profile form, aligned progress statistics and personal lists. Wrong questions retain the existing per-question text and retry actions. |
| Diagnostic | `/diagnostic`, `/diagnostic/start`, `/diagnostic/result`, `/diagnostic/v2`, `/diagnostic/v2/[skill]` | Structured choices and empty state, quieter attempt with final actions in reach, stable score hierarchy. V2 retains the pilot gate, prompts, recording and listening behavior. |
| Admin operations | `/admin`, `/admin/analytics`, `/admin/notifications`, `/admin/beta-checklist`, `/admin/wiki` | Accessible workspace navigation, operational ledger and clear language, compact metric blocks, filters and notices. Wiki retains its existing administrative role. |
| Admin content | `/admin/problems`, `/admin/problems/[id]`, `/admin/problems/[id]/edit`, `/admin/problems/[id]/preview`, `/admin/review`, `/admin/import`, `/admin/content-packs`, `/admin/content-packs/[id]`, `/admin/content-qa`, `/admin/sources`, `/admin/sources/[id]`, `/admin/topics`, `/admin/topics/[id]` | Ruled lists, filter and form groups, clearer queue and import hierarchy. Preview inherits the exercise view and preserves its read-only controls. |
| Admin exams and assessments | `/admin/contests`, `/admin/contests/new`, `/admin/contests/[id]`, `/admin/contests/[id]/edit`, `/admin/contests-builder`, `/admin/contests-builder/new`, `/admin/contests-builder/import`, `/admin/contests-builder/[id]/edit`, `/admin/diagnostic`, `/admin/diagnostic-v2`, `/admin/diagnostic-v2/[id]`, `/admin/diagnostic-v2/listening`, `/admin/listening-review`, `/admin/listening-review/[sessionId]` | Shared labelling and workspace navigation, scan-friendly controls and forms. Pilot and reviewer views retain their role and feature guards and existing specialized editors. |
| Compatibility redirects | `/reading`, `/listening`, `/writing`, `/use-of-english`, `/gym/vocabulary`, `/theory` | Existing destinations and redirects. The destination routes carry the redesigned templates. |

The test matrix and screenshots will be linked below once Preview checks finish.
