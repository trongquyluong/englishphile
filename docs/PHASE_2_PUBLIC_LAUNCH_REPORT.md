# Englishphile public-launch readiness

## Preview 7-mode completion & Production approval gate — 2026-12-04, candidate `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`

**Preview 7-mode readiness for `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`: PASS (all 7 modes verified on isolated Preview).**
**Production public-launch decision for `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`: NO-GO pending Production release gates below**
(zero application code changes since `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`;
this docs-only update records the final isolated Preview verification of
Diagnostic >=12 questions, real Cloudflare Writing AI grading, same-database
rollback reading, and the consolidated Production approval gate).

### Isolated Preview deployment & Neon branch validity

- **New Cloudflare-enabled Preview deployment (same clean SHA `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`, 582 files):**
  - Deployment ID: `dpl_6f6yXWATuBWYUK9dF7seEcLL5rVC` (`READY`, Preview target only)
  - URL: `https://englishphile-pr21b-preview-mt6zt72bvaztzy-mxkgrv3zj.vercel.app`
  - Project: `englishphile-pr21b-preview-mt6zt72bvaztzy` (`prj_BDoCwaz5vzl7aN4Se8uY5xvOX6q6`, strictly isolated from Production `englishphile`).
  - Verified env metadata (no secret values printed): `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (both Preview, Sensitive), `DATABASE_URL` and `DIRECT_URL` (Preview, Sensitive), `LISTENING_LEARNER_ENABLED` (Preview).
  - `/api/health`: `200 OK` (`database: "connected"`).
- **Neon temporary branches still within expiration at verification time (`2026-12-04 16:44–16:54 +07`):**
  - `preview-smoke-732c179`: expires `2026-12-05 12:44` Asia/Bangkok (~20h remaining).
  - `verify-recovery-732c179`: expires `2026-12-05 12:33` Asia/Bangkok (~19h40m remaining).

### Diagnostic E2E (>= 12 scored questions) — PASS

- Added isolated synthetic supplement pack `preview_smoke_diagnostic_12plus.json`
  (`cmx8sucq70001mb0257d45obc`: 3 `[PREVIEW-SMOKE]` problems / 10 scored
  non-Listening questions; QA 3/3 publishable, 0 critical errors) on temporary
  branch `preview-smoke-732c179`, bringing published non-Listening scored
  questions to `14 >= 12` (`MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS = 12`).
- Fresh isolated learner `smoke_dw_1869` (`smoke-dw-1869@example.invalid`) on
  `mxkgrv3zj`:
  - `/diagnostic` enabled `"Làm bài kiểm tra đầu vào"`.
  - Started attempt `cmx8sy37k0003ru02m5gidfpd` (`/diagnostic/start`) with
    **18 questions** (`10` Use of English, `4` Reading, `1` Writing, `3` Listening)
    and submitted all 18 answers.
  - `/diagnostic/result?attempt=cmx8sy37k0003ru02m5gidfpd` rendered estimated
    level `HSG`, weighted score `18.05/18.05` (`100%`, confidence `Trung bình`),
    full skill/topic breakdowns, post-submit Listening `"Xem transcript"` toggles,
    and zero leaked answer keys.
  - Reloading `/diagnostic/result?attempt=cmx8sy37k0003ru02m5gidfpd` persisted
    identically; `/dashboard` reflected `Level: HSG`, `18.05/18.05`, and 2 Gym
    recommendations.

### Real Cloudflare Writing AI Grade, Quota, Draft Recovery & Reopen — PASS

- On `mxkgrv3zj` (`/gym/writing/grader?prompt=machines-at-home`) as `smoke_dw_1869`:
  - Initial quota: `Còn 2/2 lượt chấm bài hôm nay`; unavailable banner absent;
    submit enabled.
  - Submitted 170-word essay (`150–200 từ`) with **1 real Cloudflare Workers AI call**
    (`POST /api/writing/grade` HTTP `200`, zero `INVALID_RESPONSE`):
    - Total score `28.5/30` (`Nội dung 8.5/9`, `Bố cục 8.5/9`, `Ngôn ngữ 8.5/9`,
      `Chính tả & trình bày 3/3`), plus `Nhận xét chung`, `Điểm mạnh`,
      `Cần ưu tiên sửa`, `Nhận xét theo trích dẫn`, `Gợi ý viết lại`, and
      `Bài luyện tiếp theo`.
    - Quota decremented immediately to `Còn 1/2 lượt chấm bài hôm nay`.
  - Reload persisted `1/2` quota, essay, and `28.5/30` review.
  - `/gym/writing` displayed `"Xem lại"` for `machines-at-home`, reopening the
    saved `28.5/30` review at `1/2` quota with zero extra AI calls.
  - **Draft recovery & `"Bỏ bản nháp"` (0 extra AI calls):** appended sentinel
    sentence, expired session via sign-out in a second tab, submitted -> HTTP `401`
    preserved the draft in `sessionStorage` (`"Bản nháp chưa được chấm đã được giữ trong phiên này."`,
    quota stayed `1/2`). After signing back in as `smoke_dw_1869` in the same tab,
    the draft sentinel restored and stale feedback cleared while the draft was
    active; clicking `"Bỏ bản nháp"` cleared the draft and restored the saved
    `28.5/30` server review with quota still `1/2`.

### Same-database rollback read verification — PASS (with snapshot boundary noted)

- **Important earlier finding on `qdaeeh59v` (`732c179`):** authenticated read
  testing proved `qdaeeh59v` was frozen to the pre-12:50 deployment-time env
  snapshot (old Neon branch & `LISTENING_LEARNER_ENABLED` unset; returned
  `NEXT_HTTP_ERROR_FALLBACK;404` for `preview-smoke-cd3ed68-mcq-b2` and
  `/gym/listening`). Therefore `qdaeeh59v` could not verify rollback on
  `preview-smoke-732c179`.
- **Verified same-database rollback read (`mxkgrv3zj` <-> `pvjhy2xl0`, both bound
  to `preview-smoke-732c179`):**
  - Signed in as `smoke_dw_1869` (created & graded on `mxkgrv3zj`) on previous
    deployment `pvjhy2xl0` (`dpl_FKmchmAzKib97ofDsvdgeGhG5ZcN`):
    - `/diagnostic/result?attempt=cmx8sy37k0003ru02m5gidfpd`: HTTP `200`, rendered
      `HSG`, `18.05/18.05`, and Listening `"Xem transcript"` toggle.
    - `/dashboard`: HTTP `200`, rendered `HSG` and `18.05/18.05`.
    - `/gym/writing/grader?prompt=machines-at-home`: HTTP `200`, rendered saved
      `28.5/30` review and `1/2` quota while failing closed on new AI grading
      (since `pvjhy2xl0` predates Cloudflare env).
  - Forward check: `smoke_rb_1473cb85` (submitted Gym MCQ on `pvjhy2xl0`) signed
    in on `mxkgrv3zj` -> `/problems/preview-smoke-cd3ed68-mcq-b2` HTTP `200`
    (`historyCount: 1`), `GET /api/submissions/:id` HTTP `200` (`2/2`, authored
    explanations intact).
  - Schema delta `732c179..cd3ed68 -- prisma/` remains empty (18 identical migrations).

### Proposed opening Contest & Collocations classification (ready for owner sign-off)

- **Collocations (`pack-002-collocation-and-vocabulary-mcq-002-set-01`):**
  Reclassify `skillType` from `MULTIPLE_CHOICE` -> `COLLOCATIONS` while keeping
  `questionType: "MCQ"`. Verified locally through `normalizeJsonText`,
  `enforceImportPublicationContract`, `toLearnerProblemDTO`, `QuestionRenderer`,
  and `checkQuestionAnswer`: `0` errors, `pubOk: true`, `20` radios, `5/5` right
  and `5/5` wrong scored accurately, `0` answer leaks, fills all `12/12` Use of
  English cards on `/gym/use-of-english` without reducing Diagnostic MCQ bank
  (XL001 provides 5 MCQ problems / 20 questions).
- **Opening Contest (5 problems / 20 auto-scored questions, 30 min, `PRACTICE_CONTEST`,
  `PUBLIC`, 100% from the 44 already-approved XL001 batch):**
  - Recommended Chuyên set: `xl001-mcq-chuyen-01`, `xl001-word-formation-chuyen-01`,
    `xl001-guided-cloze-chuyen-01`, `xl001-open-cloze-chuyen-01`, `xl001-reading-chuyen-01`
    (or matching B2 set `xl001-*-b2-01` for an easier entry contest).

### Remaining Production release approval gate (single consolidated checklist)

1. Confirm Production database backup (`npm run db:backup` / `db:export:portable` +
   Neon PITR restore verification, acknowledging `diagnostic-safety-proof`
   limitations across portable export/import if `SESSION_SECRET` changes) and
   verify Production 18-migration status (`npm run prisma:deploy`).
2. Confirm Production environment variables (`DATABASE_URL`, `DIRECT_URL`,
   `SESSION_SECRET`, `OWNER_EMAIL`, `LISTENING_LEARNER_ENABLED=1`,
   `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, Writing site daily cap) and
   rotate the Preview Automation Protection Bypass secret.
3. Approve opening content publication scope (44 approved problems, `COLLOCATIONS`
   `skillType` reclassification, and chosen 20-question opening Contest set).
4. Grant separate authorization to push/merge to `main`, deploy Production
   (`englishphile`), and publish the approved opening batch + Contest.

## Preview verification & verdict — 2026-12-04, candidate `cd3ed68e58b3c474b7f70f38d83cea54792a5e54`

**Decision for `cd3ed68e58b3c474b7f70f38d83cea54792a5e54` (7-mode public launch): NO-GO.**
This docs-only update records the isolated Preview verification of exact deployed
source `cd3ed68e58b3c474b7f70f38d83cea54792a5e54` (zero application code changes
since deployment). No Production project, Production database, merge, push, or
Production exam publication was touched.

### Deployment, database isolation & env audit

- **Preview project:** `englishphile-pr21b-preview-mt6zt72bvaztzy`
  (`prj_BDoCwaz5vzl7aN4Se8uY5xvOX6q6`, strictly separate from Production `englishphile`).
- **Deployment:** `dpl_FKmchmAzKib97ofDsvdgeGhG5ZcN` (`READY`, Preview target only),
  URL: `https://englishphile-pr21b-preview-mt6zt72bvaztzy-pvjhy2xl0.vercel.app`.
  Clean-source archive upload from `git archive cd3ed68e58b3c474b7f70f38d83cea54792a5e54`
  (582 deployed files; excluded `%D%/`, `walkthrough.md`, `.next-dev*.log`,
  `.env*`, `.vercel/`, `.local/`, `.superpowers/`, `docs/superpowers/`).
- **Database & branch confirmation:** Owner confirmed Neon password rotation and
  updated both Preview-only `DATABASE_URL` and `DIRECT_URL` to isolated branch
  `preview-smoke-732c179` (expiring `2026-12-05 12:44` Asia/Bangkok; recovery
  branch `verify-recovery-732c179` expiring `2026-12-05 12:33` Asia/Bangkok).
  Before any test write, `/api/health` returned `200 OK` (`database: "connected"`),
  and `/dashboard`, `/admin/problems`, and `/admin/content-packs` confirmed an
  empty Preview inventory (`0` problems, `0` content packs, `0` contests, `3` users,
  `0` diagnostic attempts).
- **`LEGACY_NEON_*` audit:** Zero references to `LEGACY_NEON_*`, `POSTGRES_*`,
  `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`, `NEON_AUTH*`, or `NEON_PROJECT_ID`
  exist anywhere in `src/`, `scripts/`, `prisma/schema.prisma`, `vercel.json`, or
  `next.config.ts` (app uses only `DATABASE_URL` and `DIRECT_URL`). Per owner
  instruction, no `LEGACY_NEON_*` variables were bulk-deleted.
- **Operational note:** Passing `-d` to `vercel curl` triggered CLI debug output
  that printed the Preview project's Vercel Automation Protection Bypass token in
  a local task log (never repeated in chat or reports). Rotate the Preview
  Automation Protection Bypass secret in Vercel project settings.

### Content dry-run, duplicate detection & Collocations check

- **Approved 44-problem opening batch (`approved_44_opening_batch.json` — DRY-RUN ONLY,
  NOT committed or published):** Executed on live Preview `/admin/import`. Result:
  `1` valid file, `44` new problems, `168` new questions, `0` duplicates skipped
  (`Exact: 0`, `High: 0`, `Possible: 0`), `0` errors, `0` warnings.
- **Collocations candidate (`pack-002-collocation-and-vocabulary-mcq-002-set-01`):**
  Retained as `skillType: "MULTIPLE_CHOICE"` during dry-run per instruction.
  Renderer & scoring verified locally (`QuestionRenderer` renders 20 radio inputs
  across 5 questions; 5/5 correct answers score `true`, 5/5 wrong answers score
  `false`, zero `correctOptionId` leaks in HTML). Because `skillType` remains
  `MULTIPLE_CHOICE`, `/gym/use-of-english` counts it under `MULTIPLE_CHOICE` rather
  than `COLLOCATIONS` (`0 bài` under `COLLOCATIONS` until reclassified).
- **Isolated Preview smoke pack (`preview_smoke_isolated_test.json` — 6 synthetic
  `[PREVIEW-SMOKE]` problems / 9 questions on temporary branch `preview-smoke-732c179`
  only):** First import succeeded at default `NEEDS_REVIEW` (`cmx8lw4mz0001t702uwfoacf8`);
  second `/admin/import` dry-run detected and skipped all `6` duplicates
  (`Trùng bỏ qua: 6`, `0` errors, `6` slug-exists warnings). Content QA checked `6/6`
  publishable (`0` critical errors) and published them on the temporary Preview branch.

### Live Preview PostgreSQL retry & concurrency smoke (PASS)

- Exercised against live Preview `pvjhy2xl0` + Neon branch `preview-smoke-732c179`
  using a fresh authenticated learner session (`smoke_pg_7ec0a119`) on
  `/problems/preview-smoke-cd3ed68-mcq-b2`:
  - **Lost-response retry (`attemptA`):** POST 1 returned `200` (committed); exact
    retry POST 2 returned `200` with identical `submissionId`, score `2/2`, and
    both authored `Lời giải` explanations preserved.
  - **Conflict guard (`attemptA` mutated answers):** POST 3 returned `409`
    (`ATTEMPT_CONFLICT`).
  - **Concurrent race (`attemptB`, 2 simultaneous POSTs):** Both returned `200`
    with identical `submissionId` (single winner).
  - **Owned reopen (`GET /api/submissions/:id`):** Returned `200`,
    `Cache-Control: no-store`, score `2/2`, and both authored explanations.
  - **Database deduplication:** Problem history showed **exact count = 2** after
    5 total POSTs (`attemptA` + `attemptB` only).
- Because this real Preview PostgreSQL smoke passed, the 22 extended local
  PostgreSQL integration tests are formally eligible for deferral.

### Mode-by-mode Preview verification results (`cd3ed68e`)

| Mode / Area | Preview Result | Evidence & Remaining Gate |
| --- | --- | --- |
| Auth, Signup, Permissions & Isolation | **PASS (Preview)** | Learner-only `/auth/sign-up` preserves `?next=%2Fdiagnostic`; Learner denied on `/admin` & `/admin/wiki` (`/unauthorized`); missing-Origin `POST /api/submissions` -> `403`, same-origin unauth -> `401`; unauth `GET /api/submissions/:id` -> `401 no-store`; cross-user `GET /api/submissions/:id` (Learner 2 reading Learner 1) -> `404 no-store`; cross-user `?submission=` & contest result URLs leak zero data. |
| Diagnostic | **BLOCKED / PARTIAL** | Unauthenticated `/diagnostic` -> `/auth/sign-in?next=%2Fdiagnostic` -> `/auth/sign-up?next=%2Fdiagnostic` PASS; graceful fail-closed banner `"Bài kiểm tra đang được chuẩn bị"` verified when <12 scored questions (`MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS = 12`). Full start -> submit -> result -> reload E2E was NOT exercised on Preview because only 4 non-Listening scored smoke questions were published. |
| Gym / Use of English | **PASS (Preview smoke)** | MCQ (`2/2`) & Word Formation (`1/1`) submitted, authored `Lời giải` rendered, `Lịch sử nộp bài` -> `Xem kết quả` and Dashboard `?submission=` reopened saved results cleanly; live Neon retry/conflict/concurrency smoke PASS. Note: full 12-subtype bank & Collocations `skillType` reclassification remain content-release prerequisites. |
| Reading | **PASS (Preview smoke)** | `/gym/reading` -> `/problems/preview-smoke-cd3ed68-reading-b2` submitted `1/1` with authored `Lời giải` and persisted in history/dashboard. |
| Listening | **PASS (Preview smoke)** | `/gym/listening` HTTP `200` (`Luyện nghe Listening`, 2 problems); both same-origin MP3s served `200`/`206` (`audio/mpeg`, `Accept-Ranges: bytes`, exact sizes `2906532` & `950648`); no `autoplay`; zero transcript exposure before submit; MCQ (`2/2`) & Short Answer (`1/2`) scored with authored `Lời giải` and expandable VOA transcript after submit. |
| Contests | **PASS (with minor warning)** | Timed contest (`15 phút`, `cmx8lyuld0001p3028yxxiqh3`) started with ticking countdown (`Còn lại 14:52`), submitted `3/3`, result persisted on reload, leaderboard showed username only (zero email/PII). Non-blocking React `#418` hydration warning observed on `/start` due to `Date.now()` in `ContestSubmitBar` `useState` initializer. |
| Wiki | **PASS (Preview)** | Published article (`cach-lam-cloze-test-open-cloze-guided-cloze`) readable; unknown/draft slug renders `"Không tìm thấy trang này."` with zero draft leak (`src/app/wiki/[slug]/page.tsx` serves static published `wikiArticles` only; note Next.js App Router streams HTTP `200` soft-not-found on unknown slug). `/admin/wiki` is read-only placeholder and blocked for learners (`/unauthorized`). |
| Writing | **BLOCKED (GO Blocker)** | `/problems/preview-smoke-cd3ed68-writing-c1` saves neutral `Cần xem lại` (`0/0`) with self-review rubric; `/gym/writing/grader` fails closed cleanly (`"Tính năng chấm bài Writing chưa sẵn sàng. Vui lòng thử lại sau."`, submit disabled). **Real Cloudflare AI grading remains unverified** pending `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` on Preview. |
| Desktop / Mobile / Keyboard | **PASS (Preview)** | Desktop `1440×900` & mobile `375×812` checked across `/`, `/gym`, `/wiki`, `/auth/sign-in`, `/problems/...`, `/contests/...`: zero horizontal overflow (`maxRightEdge <= 360 <= 375`), `Menu chính` works, `Tab` focus traverses nav, tabs, and answer controls cleanly. |

### Migration, restore & rollback rehearsal (isolated Preview)

- **Migrations:** Zero Prisma schema/migration diff (`git diff 732c179..cd3ed68 -- prisma/` empty); all 18 versioned migrations match and all core Prisma tables operated cleanly on `preview-smoke-732c179`.
- **Isolated rollback rehearsal (PASS):** Prior compatible Preview deployment `dpl_8eoLH1zm19RZXuSeLjTSBxuVEVci` (`https://englishphile-pr21b-preview-mt6zt72bvaztzy-qdaeeh59v.vercel.app`) remained `READY` and passed `/api/health` (`200 OK`, `database: "connected"`) AFTER `cd3ed68e` wrote problems, contests, users, and submissions to `preview-smoke-732c179` — confirming zero-downtime schema-compatible rollback path between the two deployments.
- **Restore rehearsal (LIMITED):** Prior read-only inspection on point-in-time branch `verify-recovery-732c179` (expiring `2026-12-05 12:33` Asia/Bangkok) confirmed matching 18 migrations and row digests on the 7 Listening review tables. Full Production backup/restore rehearsal and `diagnostic-safety-proof` preservation across `db:export:portable` -> `db:import:portable` remain open before Production GO.

### Remaining blockers preventing 7-mode GO

1. **Writing AI grader (`CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN`)**: absent on Preview; real grading, quota decrement, draft recovery, and stored review reopen remain untested on `cd3ed68e`.
2. **Diagnostic full E2E on Preview**: requires >=12 published non-Listening scored questions (`MINIMUM_DIAGNOSTIC_SCORED_QUESTIONS = 12`) to rehearse start -> submit -> score -> reload on Preview.
3. **Production release prerequisites**: verified Production DB migration status (`npm run prisma:deploy` after backup), independently verified restorable Production backup (including `diagnostic-safety-proof` behavior), approved content publication plan (including Collocations `skillType` decision and contest set), and explicit owner approval for merge/push/Production deploy/exam publication.
4. **Minor non-blocking polish items noted**: rotate Preview Vercel Automation Protection Bypass secret (exposed once in local CLI debug log); fix React `#418` hydration warning in `ContestSubmitBar` (`Date.now()` in initial state); optionally check HTTP 404 vs streamed 200 status on unknown `/wiki/[slug]`.

## Follow-up — 2026-12-04, Gym explanations, reopening & Preview metadata audit

**Decision: NO-GO for the commit containing this update.** Determine the exact
candidate SHA with `git rev-parse HEAD`. This update completes the independent
local Gym explanation/reopen fixes, reconciles the owner-approved 44-problem
opening content batch, and records read-only Preview infrastructure metadata.
No Neon connection, Preview deployment, import, publication, or Production
change was executed while awaiting Neon credential rotation and Preview
environment updates.

### Independent local fixes completed

- **Authored Gym explanations without canonical-answer exposure:** `QuestionResultDTO`
  and `toQuestionResult` (`src/lib/dto/submission.ts`) now project a normalized,
  bounded (<= 4,000 chars) authored `explanation` from `Question.explanation`
  only after submission for `PUBLISHED` problem/questions. Both
  `POST /api/submissions` (including idempotent `replay()`) and
  `POST /api/practice/random` pass `question.explanation`, while retaining fixed
  generic correctness `feedback` at rest and never returning `correctAnswer`,
  raw `answer`, or `checkQuestionAnswer().feedback`. `SubmissionResult` renders
  a dedicated Vietnamese `Lời giải` block when an authored explanation is
  present and omits it when absent.
- **Reopening owned saved practice results:** Added server-only
  `getLearnerSubmissionResult` (`src/lib/learner-submission-review.ts`) and
  `GET /api/submissions/[id]` (`Cache-Control: no-store`), strictly scoped to
  `userId` with no cross-user/admin bypass, enforcing the Listening availability
  boundary, returning published-only authored explanations plus post-submit
  Listening transcripts. `src/app/api/submissions/route.ts` retains no `GET`
  export. `ProblemClient` adds a `Xem kết quả` action on each item in
  `Lịch sử nộp bài` to reopen owned saved results in `Lời giải`, `/problems/[slug]`
  supports `?submission=<id>` preloading for owned submissions, and `/dashboard`
  recent submissions now link directly to `/problems/[slug]?submission=<id>`.
  `GymListeningPage` heading/copy now reflects published Listening availability
  when problems exist.
- **Idempotent submission evidence:** Reuses the passing local PostgreSQL 17
  retry/concurrency evidence from `732c1797d2ab265ce5354e0604f3685ae4d48c22`.
  Preview verification with a real authenticated learner session and
  response-loss retry remains open until post-rotation Preview deployment.

### Owner-approved opening content batch reconciliation (44 problems, 168 questions)

- **35 XL001 problems** (1 per category × level from `englishphile-bank-xl-001.zip`,
  archive total 35 files / 735 problems / 2,625 questions, 0 normalizer errors/warnings):
  125 questions across Reading, Writing, Multiple Choice, Guided Cloze, Open
  Cloze, Word Formation, and Sentence Transformation at B2, C1, C2, CHUYEN, and
  HSG. **0 missing answers, 0 missing explanations, 0 short explanations (<45 chars),
  0 publication contract errors.**
- **6 additional repository problems** (1 each for Pronunciation, Error
  Identification, Trios, Phrasal Verbs, Transitions, Grammar Focus from
  `pilot-pack-001` and `content-pack-002`): 30 questions, all classified
  `CHUYEN`. **0 missing answers, 0 missing explanations, 0 publication contract
  errors**; 20/30 questions have short explanations (<45 chars).
- **1 Collocations candidate** (`content-packs/content-pack-002/03-collocation-mcq-pack-002.json`,
  `pack-002-collocation-and-vocabulary-mcq-002-set-01`): 5 questions (`CHUYEN`),
  0 missing answers, 0 missing explanations, 0 publication contract errors (2/5
  short explanations). Note: currently classified as `skillType: "MULTIPLE_CHOICE"`
  rather than `COLLOCATIONS`.
- **2 Listening pilot problems** (`content-packs/phase2-listening-pilot-001/01-listening-mcq.json`
  B2 and `02-listening-short-answer.json` C1): 8 questions, 0 missing answers,
  0 missing explanations, 0 short explanations, 0 publication contract errors.
  `scripts/verify-listening-media.ts` passed (`verified=2; status=PASS`),
  confirming both MP3 assets and transcript hashes match `rights-evidence.json`.
  The owner's approval of audio rights and waiver of additional reviewer
  evidence remain recorded unchanged; stored review workflow state was not
  altered.
- Combined 44-problem opening batch has **0 duplicate slugs** and **0 fatal
  normalizer/publication errors**. Repository audit (`npm run audit:content-packs`)
  remains clean (3 packs, 19 split files, 103 problems, 503 questions, `HỢP LỆ`).
  Coverage gaps remain outside the 7 XL001 skills (the 6 additional Use of
  English skills and Collocations candidate only cover `CHUYEN`; Listening covers
  B2/C1; no verified contest set or calibrated diagnostic set is included yet).
  Preview `/admin/import` dry-run and database duplicate check remain pending.

### Read-only Preview metadata and security blockers

- Verified via read-only Vercel CLI metadata (no secret values printed or
  pulled): isolated Preview project is `englishphile-pr21b-preview-mt6zt72bvaztzy`
  (separate from Production `englishphile`). Note: local `.vercel/repo.json`
  points to Production `englishphile`, so Preview deploys MUST run from a clean
  staging directory explicitly linked to `englishphile-pr21b-preview-mt6zt72bvaztzy`
  and excluding `%D%/`, `walkthrough.md`, `.next-dev*.log`, `.env*`, `.vercel/`,
  `.local/`, and `docs/superpowers/`.
- Latest existing Preview deployment
  `https://englishphile-pr21b-preview-mt6zt72bvaztzy-qdaeeh59v.vercel.app` is
  pre-fix and pre-rotation; it does not cover this candidate SHA.
- **Database credential & `DIRECT_URL` mismatch blocker:** Neon role password
  rotation by the owner is still required before any Preview DB connection or
  deployment. In `englishphile-pr21b-preview-mt6zt72bvaztzy`, `DATABASE_URL`
  was updated ~22m before inspection, **but `DIRECT_URL` is still 101d old**
  (still pointing to the old Neon branch/credential). Both `DATABASE_URL` and
  `DIRECT_URL` (Preview-only, Sensitive) must be updated to the rotated
  credential on the isolated branch, and the 18 `LEGACY_NEON_*` Preview
  variables should be removed after rotation.
- **Neon branch expirations:** `preview-smoke-732c179` expires `2026-12-05 12:44`
  and `verify-recovery-732c179` expires `2026-12-05 12:33` Asia/Bangkok (~23h
  remaining at inspection time).
- **Writing blocker:** `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` are
  absent from `englishphile-pr21b-preview-mt6zt72bvaztzy`; real Writing grader
  verification on Preview remains blocked until configured by the owner.
- **Local verification (this candidate):** `npx prisma validate` (synthetic
  loopback URLs) PASS; `npm run lint` PASS; `npm run typecheck` PASS;
  `npx vitest run --maxWorkers=2` PASS (176 files passed, 2 skipped; 2,585 tests
  passed, 23 skipped); `scripts/verify-listening-media.ts` PASS; `npm run audit:content-packs`
  PASS; `npm audit --omit=dev` unchanged (`0 critical, 3 high, 6 moderate`);
  `npm run build` with synthetic unreachable loopback DB PASS (compilation only);
  18 versioned Prisma migrations verified on disk (no new schema/migration added).

## Follow-up — 2026-12-04, isolated Preview preparation

**Decision: NO-GO for the commit containing this update.** The previously
verified deployment used source `732c1797d2ab265ce5354e0604f3685ae4d48c22`;
this report-only follow-up changes the commit SHA and has not been deployed or
rehearsed on an isolated Preview. Later statements here supersede older
observations below where they differ.

- The owner approved the proposed 35 XL001 problems, the named repository
  candidates and the two Listening recordings for the proposed web use. This
  is owner approval of that selection, not evidence that importer duplicate
  checks or content QA passed. No content was imported or published. The
  selection still lacks complete type-by-level coverage, a verified contest
  set and diagnostic calibration; the collocations candidate is currently
  classified as multiple choice.
- The original Preview's Neon `main` branch was labeled Production by the
  provider, and the separate release database identity could not be compared.
  Read-only inspection found zero problems and contests, and 18 completed
  migrations. No importer dry-run or write smoke was run there. The owner then
  authorized a separate child branch `preview-smoke-732c179`, expiring
  2026-12-05 12:44 Asia/Bangkok. Preview-only connection variables were set to
  that branch and Listening's opt-in flag was set for Preview; no deployment
  using these settings has been verified. The Neon integration's original
  variables were renamed with the `LEGACY_NEON` prefix for the Preview project.
- A Neon database connection credential was inadvertently exposed in a tool
  output while saving the Preview secret. Treat it as compromised, rotate it
  in Neon and update all affected connections before using or releasing the
  candidate. This requires owner action; do not repeat the credential in logs,
  reports or chat. No Production deployment or migration was performed.
- A second temporary point-in-time branch, `verify-recovery-732c179`, expires
  2026-12-05 12:33 Asia/Bangkok. Read-only counts and row digests of the seven
  Listening review tables matched the source, as did the 18 finished migration
  records and empty problem/contest counts. This checks a limited restore of
  the Preview-connected Neon project, not production backup recovery, a full
  database comparison or application rollback.
- Listening returned 404 because its runtime opt-in was absent. Both pilot
  recordings played in the private review desk, not the learner player.
  Writing lacks the Cloudflare account ID and API token for its configured
  grader; the owner does not currently have test credentials. Real feedback,
  saved-result reopening and learner audio/transcript behavior remain untested.
- Before release, complete a fresh deployment from the final SHA after the
  credential rotation, prove its database binding, run Preview import dry-run
  and PostgreSQL retry smoke, and rehearse all seven journeys. Also verify the
  release database migration status, an independently restorable backup and
  schema-compatible rollback. The local synthetic retry test and the older
  Preview evidence do not substitute for these checks.

## Release work update — 2026-12-04, submission recovery

**Decision: NO-GO for the commit containing this update.** Determine that
commit's SHA with `git rev-parse HEAD`; this text cannot embed its own commit
hash. It is a candidate, not evidence that a deployment from that commit was
tested. The separately modified Listening ledger remains outside the commit.

### Practice submission and recovery

- A single-problem attempt now carries a random client-generated attempt ID.
  The browser retains the frozen request in session storage for that learner
  and question-set version until a result is confirmed. The server scopes a
  deterministic submission ID to the authenticated user and attempt, stores a
  keyed fingerprint of the request, and replays the saved result on retry.
  Conflicting payloads using the same ID receive 409. The unique primary key
  arbitrates concurrent writes; retryable database conflicts are bounded.
  No schema change or migration was added.
- A new disposable PostgreSQL 17 cluster on loopback received the repository's
  18 migrations. With synthetic users and published questions, the actual route
  was exercised with a committed response discarded, then retried; it returned
  the original result with exactly one submission. Two simultaneous requests
  for a fresh attempt both returned that result and increased the submission
  and progress-attempt counts only once. Authentication, origin and rate
  limiting were mocked for that route test. The server was stopped afterward.
  This is local synthetic evidence, not a Preview smoke or a browser test.
- Older clients that omit the optional attempt ID retain the old non-idempotent
  behavior. Storage is limited to the same browser tab and question-set version;
  if session storage is unavailable, submission is held rather than sent without
  a recoverable ID. Rotating the authentication secret makes an existing request
  fingerprint fail closed. These boundaries and the cross-version recovery path
  require further release validation.
- The actual result DTO and component currently show generic per-question
  correctness feedback, not the promised authored explanations or answer
  details. The history list also does not itself reopen a full practice result.
  These remain learner-facing release blockers.

### Content and Listening

- The locally supplied XL001 archive contains 35 JSON files, 735 problems and
  2,625 questions. It has seven categories: Reading, Writing, Multiple Choice,
  Guided Cloze, Open Cloze, Word Formation and Sentence Transformation. Each
  category contains 21 problems at each of B2, C1, C2, CHUYEN and HSG. Its
  problem records do not specify editorial status. These counts are not a
  database inventory, duplicate check, rights review or publishing approval.
  It does not provide Listening or every public Use of English type.
- The owner's confirmation of two completed Listening reviews and waiver of
  additional evidence remains in force. Learner runtime access is controlled
  by `LISTENING_LEARNER_ENABLED` plus published-content checks, rather than the
  review session's finalization status. The existing internal review workflow
  still enforces its recorded finalization gates; no reviewer decision or PASS
  was fabricated and its history was not changed. Rights, approved published
  inventory and actual playback on the candidate remain to be established.
- Reading discovery and history remain conservatively restricted when
  Listening is disabled for historical records whose safety cannot be verified;
  affected learners can miss otherwise safe history and recommendations.

### Dependencies and operational gates

- Updated `baseline-browser-mapping` within Next's declared compatible range
  from 2.10.42 to 2.11.42. The subsequent production-scope audit reported zero
  critical, three high and six moderate dependency-graph entries. The high
  Prisma/config/deepmerge chain concerns recursive input; Prisma loads it in
  configuration and earlier function traces did not include it, but that does
  not prove deployed non-exposure. The remaining moderate glob/minimatch chain
  is present through ExcelJS in the admin contest-import function trace; the
  applicable input path and compatible remediation still need review. These
  graph entries are not a count of independent vulnerabilities.
- The isolated Vercel project and prior READY Preview were identified read-only;
  the prior deployment came from CLI upload without provider-attested Git SHA.
  An existing tester-admin session on that older deployment displayed no entries
  in both the content-pack list and the unfiltered problem-management list.
  This UI observation is not an independently verified database inventory and
  does not establish the state of the new candidate.
  Its database isolation for the new tests has not been established. No new
  Preview write, content import, publication, Production change, or production
  migration is evidenced here. A Preview dry-run and database duplicate/count
  reconciliation, seven-mode desktop/mobile/keyboard journeys, migration status
  at the release target, restorable backup and schema-compatible rollback remain
  required. The 22 extended PostgreSQL tests remain skipped; they may be deferred
  only after the requested Preview PostgreSQL smoke passes.
- Local `npm run lint` and `npm run typecheck` passed. The full suite with two
  workers passed 2,573 tests and skipped 23: the 22 extended database tests and
  the new opt-in submission PostgreSQL test, which separately passed on the
  disposable real PostgreSQL cluster described above. One earlier full run
  while build and database setup were concurrent failed two dependency tests
  due to 3-second/5-second timeouts; those tests passed 4/4 in isolation and
  in the later full run without that concurrent workload. `npm run build`
  passed with deliberately unreachable synthetic database settings and logged
  the expected database failure during page generation; this is compilation
  evidence only. The exact candidate still needs isolated Preview verification.

## Release work update — 2026-12-04

**Full release: NO-GO.** This update records partial fixes, not an exact-Preview
or Production release decision. The candidate is the commit containing this
update; determine its SHA with `git rev-parse HEAD` rather than embedding a
self-referential hash here. The working ledger contains the owner's unchanged
decision and is not part of this candidate.

- Sign-in and learner signup retain a validated internal destination,
  including Diagnostic attempt links; unsafe and ambiguous destinations fall
  back to `/dashboard`. Authentication failures and the sign-in/signup links
  preserve the destination. Practice and contest deep links retain their
  query parameters. Tests cover sign-in, signup, fallback, errors and
  normalization-based external redirect attempts. Local browser checks saw
  Diagnostic → sign-in → signup retain `/diagnostic` at 375×812 and 1440×900;
  a synthetic learner also signed in against the disposable local database.
  Preview authentication and persistence remain unverified.
- Both Listening settings now use bounded problem pages, with a stable order
  and status filters applied before pagination. The importer explicitly stores
  absent metadata as SQL NULL for future questions. A disposable loopback
  PostgreSQL database with all 18 versioned migrations verified that SQL NULL
  and JSON null both pass the shared availability boundary, while a metadata
  object containing audio and an ordinary note object remain excluded. The
  actual importer stored absent metadata as SQL NULL and preserved an object.
  This is local synthetic evidence, not Preview evidence. Existing non-null
  metadata objects, aggregate Reading history and recommendations remain
  conservatively unavailable when Listening is disabled; complete learner
  journeys have not been verified.
- On that disposable database, a 103-problem synthetic Reading bank reached
  its second catalog page and browser Back restored the filtered URL. A learner
  selected an answer, reloaded, signed in, submitted and saw a saved 1/1
  result. A separate expired-session attempt returned 401, retained the answer
  in the same browser tab, allowed sign-in and then saved one 1/1 submission;
  the local database showed one row for each exercised problem. The history
  tab now includes a just-saved result. A 403 caused by a missing local trusted
  origin produced no write; retry succeeded after configuring the local origin.
  This does not establish idempotency after an ambiguous successful response,
  or the corresponding Preview behavior.
- XL 001: the local structural normalizer and manifest reconciliation found
  35 files, 735 problems and 2,625 questions, with matching file hashes,
  counts and type/level mappings and no normalizer issues. This is not a
  Preview dry-run, database duplicate check, rights review, or content approval.
  No file was imported; there are no batch IDs. Approved and published
  database counts remain unknown.
- The owner confirms the assigned Listening reviewers completed their checks
  and waives additional evidence submission. Runtime delivery is independently
  controlled by `LISTENING_LEARNER_ENABLED` and published-content checks;
  finalizing the internal session still requires its existing eight effective
  PASS decisions, 19 VERIFIED delivery requirements, distinct reviewers and a
  current snapshot. The documented controlled-pilot release process also
  requires completed review and separate publication authority. No result was
  fabricated or marked PASS.
- The three high npm-audit graph entries are Prisma → `@prisma/config` →
  `deepmerge-ts` 7.1.5. The advisory concerns recursive object graphs; the
  inspected Prisma package invokes it in configuration loading, and the prior
  local server-function traces contained neither package. This limits the
  observed request-path evidence; it does not establish deployed exposure or
  eliminate the build-time dependency. No incompatible forced override was
  applied. Final candidate traces and operational triage remain necessary.

Diagnostic, Gym / Use of English, Reading, Listening, Writing, Contests and
Wiki each remain **NO-GO**: approved content availability and the requested
exact-candidate journeys have not been demonstrated. An authorized isolated
Preview, bounded real-PostgreSQL smoke, content dry-runs, migration status,
restorable backup and rollback rehearsal remain outstanding. Cosmetic
redesign, themes, animation and other nice-to-have work remain deferred.

## Release work update — 2026-12-03

**Decision: NO-GO for the requested single public release.** The checkout
started at `65de47767cd4b64ef819e3a6199f30272afcf312`; subsequent local changes
are uncommitted and therefore do not have a candidate commit SHA. The earlier
Preview is not evidence for those changes. No Production deployment or import
was performed.

The Reading hub now links to the Reading bank when Listening is enabled. With
Listening disabled, the bank offers a bounded next page while retaining its
filters and a route back to the first page. These changes do not resolve the
conservative metadata exclusion or the wholesale suppression of historical
learner data described below. The Listening-enabled bank still loads an
unbounded catalog and needs bounded pagination. Focused synthetic tests pass; real database and
browser verification of the changed paths remains outstanding.

The owner confirms the assigned Listening reviewers already tested and waives
additional evidence submission. This is an owner decision, not a claim that
the saved workflow has 8/8 PASS decisions or 19/19 VERIFIED evidence. The last
recorded role-limited observation remains `IN_REVIEW` and `0/19` delivery
coverage. The existing workflow still enforces its own finalization gates;
the waiver does not change stored states or bypass those gates. Earlier text
below describing requests for reviewers to submit missing evidence is
historical and superseded by this decision.

The supplied starter file passed local JSON normalization with zero issues,
five unique slugs, five problems and 20 questions: Reading B2 and C2 (four
each), Multiple Choice B2 and C2 (four each), and Word Formation C1 (four).
The file asserts original content; independent rights, editorial, level and
database duplicate reviews have not been completed. It has not been imported
or published. Local normalization is not the `/admin/import` Preview dry-run.

An initial local browser check at 320 CSS px reached the home page, the
diagnostic sign-in redirect and learner-only signup fields. The copy used an
intentionally unreachable database, so no learner activity or persistence was
tested. Accessibility, screen reader, performance, all mode journeys and
exact-candidate Preview checks remain open. The repository-only pack audit
reported 3 packs, 19 selected files, 103 problems and 503 questions; those
figures are not current database counts or approvals.

Observed first-use friction: from `/`, an unauthenticated learner selects
“Làm bài kiểm tra đầu vào” and is redirected from `/diagnostic` to
`/auth/sign-in` without a return destination. The sign-in action routes to
`/dashboard`, so the learner must find Diagnostic again after authentication.
The sign-in screen offers registration; a complete sign-in/recovery journey
was not exercised because the local test copy has no database.

The current production-scope dependency audit reports 0 critical, 3 high and
7 moderate entries. The three high entries trace through Prisma configuration
to `deepmerge-ts`; npm proposes a Prisma major upgrade. Applicability and a
safe remedy remain unresolved. The historical report below remains evidence
for its stated baseline, not proof for the current local changes.

The clean-source export passed lint and typecheck with synthetic, unreachable
database configuration. Focused Reading and catalog regression tests passed
(8 tests). The full suite with Git history reported 2,551 passing, 22 skipped
and one 5-second timeout in the Prisma configuration compatibility test. That
test file passed all four tests in isolation. A full rerun with two workers
passed 2,552 tests with 22 skipped; the default-concurrency timeout remains
recorded, and the skipped database tests are not PostgreSQL smoke evidence.
The clean-export `npm run build` exited successfully; it logged a database
operation failure against the deliberately unreachable synthetic database.
It does not prove real database readiness or deployment migrations.

Release blockers include the incomplete Reading and history boundaries,
unverified end-to-end mode journeys and accessibility, the unapproved
content inventory, the unresolved dependency and diagnostic-proof recovery
risks, and the absence of a verified exact-candidate isolated Preview with a
real PostgreSQL smoke test, backup, migration and rollback rehearsal. The
Listening workflow prerequisite is separately visible above. Cosmetic
redesign, animation, extra themes, custom widgets, social features,
gamification and advanced dashboards remain deferred.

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

The owner requires all listed modes in one public release. `NO-GO` means
additional fixes or verification are required before release. No mode is currently declared READY,
and disabling a mode does not satisfy this launch scope.

| Mode or journey | Decision | Evidence and open gate |
| --- | --- | --- |
| Signup, sign-in, learner/admin permissions | NO-GO | Browser entry works locally, but sign-in drops the requested destination and full session and authorization verification remains open. |
| Diagnostic | NO-GO | Published fallback and scoring have local tests; complete scoring, persistence, result review and interrupted-attempt recovery remain unverified. |
| Gym and Use of English practice | NO-GO | Full learner journeys, content approval and real database concurrency remain open for all twelve question types. |
| Reading | NO-GO | Pagination and a bank link address two cutoffs; metadata exclusions and lost history remain, and the actual learner journey is unverified. |
| Writing | NO-GO | The configured grader and saved feedback require an approved prompt and end-to-end verification. |
| Listening | NO-GO | The owner confirms testing and waives extra evidence; the workflow prerequisite remains unmet in the last observed saved state. Exact-candidate playback and end-to-end verification are open. |
| Contests | NO-GO | Start, submit, scoring, permissions, results and leaderboard need exact-candidate real-database verification; some historical results are unavailable with Listening disabled. |
| Wiki | NO-GO | Discovery, published visibility, navigation and mobile/keyboard behavior need exact-candidate verification. |
| Progress, history, analytics and recommendations | NO-GO | Listening-disabled guards suppress history, analytics, wrong-answer review, recommendations and some Gym progress. |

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
The owner confirms testing was completed and waives additional evidence
submission. Finalization currently requires eight of eight effective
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

## Listening workflow prerequisite

The owner confirms the assigned reviewers already tested and waives further
evidence submission. The workflow's finalization rules still require eight
effective PASS decisions, 19/19 VERIFIED delivery evidence, a current snapshot,
distinct reviewers and no unresolved blocked or needs-changes item. The
waiver has not altered these rules or the saved decisions. Do not infer or
enter outcomes on behalf of reviewers. If the owner wants finalization without
those records, the workflow policy and implementation must first be changed
through a separately authorized decision.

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
