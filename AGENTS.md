# AGENTS.md

Instructions for future Codex agents working on Englishphile:

- Keep all UI text in Vietnamese.
- Keep code, database fields, TypeScript types, enums, and file names in English.
- Treat `DAY` in uploaded file names as source metadata only.
- Do not use old coding-practice comparison wording in UI, README, AGENTS, metadata, dashboards, or product descriptions.
- Englishphile is a personalized English practice platform centered on diagnostic testing, ability-based recommendations, independent practice, and progress tracking.
- Preserve the practice structure: Gym mode, skill, topic, difficulty, problem status, problem bank, submissions.
- Main student navigation is Trang chủ, Gym, Contests, Wiki, and Về Englishphile.
- Gym contains Reading, Writing, Listening, and Use of English.
- Use of English contains Pronunciation, Multiple Choice, Open Cloze, Guided Cloze, Word Formation, Sentence Transformation, Error Identification, Trios / Gapped Sentences, Collocations, Phrasal Verbs, Transitions, and Grammar Focus.
- Wiki is the renamed theory area. Keep `/theory` as a redirect if needed.
- Contests are for old exam practice and occasional timed English contests, not classroom homework.
- Contest builders must use `PUBLISHED` problems by default and server-validate that selected contest problems are published.
- Contest leaderboards must not expose user email.
- Student self-practice and diagnostic recommendations are primary.
- Classroom and assignment application features are decommissioned. Do not expose or restore them without an explicit product-policy change.
- Do not create public teacher signup. Public signup must create normal learner accounts only.
- Public signup must never expose role choices. Supported user roles are `STUDENT` and `ADMIN`.
- Owner/admin access requires a stored `ADMIN` role provisioned by a trusted operator.
- Treat `OWNER_EMAIL` as optional deployment and account-protection metadata. Public signup creates learners only.
- Admin/owner route protection is mandatory for `/admin`, `/admin/*`, and admin API routes.
- Protect admin APIs as well as admin pages; return or redirect with friendly no-access behavior and never leak admin data to learners.
- Normal learners must not see admin navigation or admin data. Use friendly no-access UI for unauthorized admin access.
- Do not expose teacher, classroom, assignment, join-code, or manual-grading concepts in the application UI.
- Site-owner/admin wording should use admin, quản trị, or người điều hành in visible UI.
- Avoid unnecessary chip/tag sections that make the UI look AI-generated. Topic tags should be subtle metadata or deliberate filters, never large empty chip-only cards.
- Keep student-facing UI polished, calm, academic, spacious, and human-designed.
- Keep Gym as the core practice hub. Diagnostic and recommendations should feed Gym practice.
- Diagnostic must use `PUBLISHED` content only.
- Diagnostic should prefer `isDiagnosticEligible` problems but fall back safely to published content when the bank is incomplete.
- Listening diagnostic content is optional/future-ready; exclude Listening from auto-score when no published listening content exists.
- Diagnostic scoring must stay deterministic and explainable. Do not add AI scoring unless explicitly requested.
- Keep difficulty weighting and confidence rules visible in result/admin UX when relevant.
- Recommendations must be deterministic, explainable, and based on wrong answers, diagnostic weak skills/topics, current level, challenge items, and sparse Reading/Writing data.
- Do not reset user data, imported content packs, or local diagnostic/admin data accidentally. Do not run seed unless the user explicitly accepts the reset.
- Do not run `npm run prisma:seed` casually on populated beta/local databases.
- Never run seed on populated data unless explicitly asked and the reset risk is acknowledged.
- Always backup before migrations, large imports, or data-shaping scripts when a database may contain real/local imported data.
- Use `npm run db:backup`, `npm run db:stats`, and `npm run db:export` for beta data safety workflows.
- Do not expose `passwordHash` in exports, logs, UI, support pages, or debugging output.
- Production migrations should use `npm run prisma:deploy`; do not use migrate-dev against production data.
- Preserve `/api/health`, `/status`, `/privacy`, `/terms`, `/contact`, and `/admin/beta-checklist` as beta readiness surfaces.
- Do not reorganize the product around “Day 1, Day 2”.
- Preserve modular question renderers under `src/components/questions/`.
- Preserve importer validation under `src/lib/import/`.
- Do not bypass dry-run validation or admin review paths.
- Do not add OCR/PDF/DOCX extraction unless explicitly requested.
- Keep JSON/CSV import formats backward-compatible.
- Keep importer errors and UI copy in Vietnamese.
- Preserve the `ContentStatus` lifecycle: `DRAFT`, `NEEDS_REVIEW`, `PUBLISHED`, `ARCHIVED`.
- Imported content should default to `NEEDS_REVIEW` unless an admin explicitly chooses to publish during import.
- Do not expose draft, needs-review, or archived content to students through `/problems`, random practice, dashboard recommendations, or public problem detail pages.
- Do not confuse `ContentStatus` with `UserProblemStatus`; one is editorial lifecycle, the other is learner progress.
- Always validate JSON fields before saving question edits.
- Do not bypass publish validation rules. Problems cannot publish without questions, and objective questions need valid answer/options data.
- Classroom, assignment, join-code, teacher-dashboard, assignment-submission, and manual-grading application surfaces are retired. Do not restore them without an explicit product-policy change.
- Preserve retained classroom/assignment tables and historical rows until a separately approved data-retention migration.
- Only `PUBLISHED` problems can be assigned by default.
- Keep `AssignmentSubmission` separate from single-problem `Submission` unless a future refactor intentionally changes the data model.
- Assignment completion should continue to create normal `Submission`/`SubmissionAnswer` records so wrong-question review and progress tracking keep working.
- Do not break existing wrong-question, problem-solving, import, review, or content lifecycle flows while changing classroom features.
- Preserve analytics permission boundaries: students see only their own independent-practice analytics.
- Do not expose one student’s analytics or submissions to another student.
- Do not count needs-review writing or non-exact sentence transformation answers as correct/incorrect; the manual-grading application surface is retired.
- Keep recommendation logic deterministic unless the user explicitly asks for AI recommendations.
- Release official answers for Gym, random practice, and contest questions only after the learner's own attempt is finalized. Taking payloads must omit official answers and explanations. Use authoritative grading snapshots for saved reviews and keep keys unavailable when the graded revision cannot be established.
- Student recommendations must use `PUBLISHED` problems only.
- Treat retained `ManualGrade` rows as historical data; no active application surface may create or update them.
- Preserve the content pack workflow under `/admin/content-packs`, `/admin/content-qa`, and `/admin/import`.
- Do not bypass content QA for bulk publish. QA `ERROR` items must not be bulk-published.
- Do not expose content pack pages, QA reports, import batches, or other admin-only pack data to students.
- Imported content pack problems should default to `NEEDS_REVIEW` unless an admin explicitly chooses immediate publish.
- Upload-first import is preferred. Do not rely on manual paste import as the main workflow; keep paste import as advanced/debug.
- Imported content must go through duplicate detection.
- Exact and high-similarity duplicate questions should be skipped.
- Possible duplicates should be imported as `NEEDS_REVIEW`, flagged for manual review, and blocked from bulk publish by QA.
- PDF/OCR/AI extraction is not part of Phase 6 unless the user explicitly requests it.
- Keep generated or imported content traceable to `SourceCollection`, `ImportBatch`, and `ContentPack`.
- Prefer split content-pack files such as `01-...` through `10-...` over `00-all-in-one` when both are present.
- Do not paste large copyrighted worksheet content into seed data, examples, or templates.
- Use original sample questions unless cleaned/importable content is explicitly provided.
- Keep Prisma models future-friendly for JSON/CSV/PDF/DOCX import workflows.
- Run `npm run lint`, `npm run typecheck`, and `npm run build` before final response.
- When reporting work, explain files changed and commands run.

## Deployment (Vercel + Neon)

- Always read `handoff.md` before starting major work.
- Do not run seed on populated/local/production data.
- For deployment, prefer Vercel Hobby + Neon Free unless the user chooses otherwise.
- Keep production database on PostgreSQL (Neon). Do not use SQLite for deployed production.
- Use `DIRECT_URL` (Neon non-pooled) for migrations. `DATABASE_URL` (pooled) is for app runtime.
- Set `DATABASE_URL` and `DIRECT_URL` in Vercel environment variables.
- Production migration: `npm run prisma:deploy` (triggered by Vercel build via `npm run build`).
- Do not use `prisma migrate dev` against production data.
- Run `npm run db:export:portable` before migrating to Neon, then `npm run db:import:portable`.
- Do not export `passwordHash` in any export.
- Preserve all imported/uploaded content — content packs must be portable.
- Vercel Hobby is for non-commercial / personal beta only.
- See README "Deploy miễn phí với Vercel + Neon" for step-by-step instructions.

<!-- englishphile-frontend:start -->
## Product and language

- **Do** build for Vietnamese THCS/THPT students and advanced self-learners preparing for Chuyên Anh and HSG. Use “Engcrease your English” only where the brand calls for it. Keep product copy specific, academic, approachable, and occasionally playful. Keep exam flows focused.
- **Do** preserve current routes, feature flags, visibility, access, grading, and deadlines. Treat the current repo and owner decisions as the source of truth for enabled features. Use this blueprint to guide the affected frontend. Apply feature-specific patterns only where the capability is enabled and in scope. **Don't** restore a retired exercise type or move features between catalogs based on examples below.
- **Do** keep registration/sign-in, the four Gym skills, and featured Wiki articles discoverable on the landing page. Surface THCS/THPT sample papers and B1–C2 vocabulary when available. Keep Gym organized around Use of English, Reading, Listening, and Writing. Keep Word Formation, Cloze, and Sentence Transformation in Use of English. Reuse supported formats such as reading inference, audio gap-fill/MCQ, letters, essays, and feedback. Keep timed Contests and authorized review, Wiki methods with reading time and worked examples, and any enabled vocabulary modes discoverable.
- **Do** design for mobile vocabulary, Wiki, and quick practice, and for desktop/laptop 60–150 minute Contests, Reading, and Writing. Preserve the learning objective across viewports. Keep purposeful brand moments, such as the existing library illustration, within their approved scope.
- **Do** write interface labels in natural Vietnamese, with English product names, question text, quotations, and teaching terms where useful. Keep code, keys, types, enums, and filenames in English. **Don't** translate established exercise names mechanically. Prefer “Nộp bài”, “Xem lời giải chi tiết”, “Lưu vào sổ từ”, and “Ôn từ vựng B1–C2 bằng thẻ lật, ghép nghĩa và đặt câu”.

## Load the modules

Invoke the applicable skills by name when available, or read their linked `SKILL.md` files directly. Run the pre-publish audit before handing off each frontend change.

| Changed scope | Read before editing |
| --- | --- |
| Layout, tokens, typography, themes, media | [UI craft and design system](.agents/skills/ui-craft-and-design-system/SKILL.md) |
| Animation, feedback transitions, hover, drag | [Motion engineering](.agents/skills/motion-engineering/SKILL.md) |
| Forms, product flow, learner states, Gym, Contests, vocabulary, Wiki | [EdTech UX and psychology](.agents/skills/edtech-ux-and-psychology/SKILL.md) |
| Every UI task, including a copy-only or metadata-only change | [Pre-publish audit](.agents/skills/pre-publish-audit/SKILL.md) |

## Five-step workflow

1. **Do** read the anti-slop rules below and the relevant modules before generating HTML, CSS, or TSX. **Don't** defer those constraints until styling review.
2. **Do** inspect the existing tokens, Tailwind configuration if present (including CSS-first theme definitions), `src/app/globals.css`, reusable primitives, affected route, real content, and relevant user flows. **Don't** use Lorem Ipsum, invented figures, or placeholder marketing copy in shipped surfaces.
3. **Do** choose a familiar pattern that matches the task, such as a passage/question split view, simple flashcards, or an editorial Wiki article. **Don't** invent a navigation or interaction model without a specific learner need.
4. **Do** wireframe the hierarchy, actions, responsive order, and loading/empty/sparse/dense/error states before adding color, shadows, or motion. For a small patch, annotate the existing structure and affected states. **Don't** let decoration decide the information architecture.
5. **Do** sketch ten compact structural variations for a new or substantially redesigned hero, exam card, flashcard, or result summary. Select one against hierarchy, readability, and action clarity. **Don't** ship the first pattern by default or implement all ten. Run the audit on the chosen result.

## 20 visual anti-patterns

| # | Do | Don't |
| --- | --- | --- |
| V01 | Reserve arrows for directional links or next-step actions. | Append an arrow to every button or the default primary action. |
| V02 | Use a sentence or a structured list. | String together slogan fragments as “Nhanh · Gọn · Hiệu quả”. |
| V03 | Use an eyebrow only for actual classification, such as a Wiki category. | Put small uppercase labels above every section title. |
| V04 | Use the approved surface token. | Add generic cream (`#FAF8F5`) as a component color outside the palette. |
| V05 | Use consistent heading typography and hierarchy. | Italicize a single heading word for decoration. |
| V06 | Use a consistent functional icon set, such as the repo's clock, book, headphones, and pen icons. | Add sparkle icons or ✨ as generic feature markers. |
| V07 | Separate groups with space, type, or dividers. Reserve card shells for independent items. | Box every section or nest cosmetic card shells. |
| V08 | Describe the actual UI behavior. | Use “quiet” in authored interface copy. |
| V09 | Number steps, questions, or ordered entries. | Prefix unrelated sections with decorative “01 / 02 / 03”. |
| V10 | Derive a live indicator from authoritative event state and label it in words. | Pulse a green dot for decorative or fabricated activity. |
| V11 | Use legible contrast and approved, purposeful imagery or geometry. | Place blurry glow layers behind the hero. |
| V12 | Reuse an approved Vietnamese-capable font. | Introduce Instrument Serif. |
| V13 | Use the design-system callout or blockquote accent in Wiki when it carries meaning. | Give ordinary cards thick colored left borders. |
| V14 | Show a real question, flashcard, or exam excerpt where a product preview helps. | Default to three generic icon/title/description marketing cards. |
| V15 | Show an above-H1 badge only for essential verified exam or release context. | Add floating generic badges above headings. |
| V16 | State the evidence or mechanism, e.g. “Chấm điểm theo thang đề Sở GD&ĐT” when verified. | Use “real” as promotional filler. |
| V17 | Use an authorized, defined database metric or omit the statistic. | Invent user counts, pass rates, percentages, or results. |
| V18 | Use natural, action-oriented sentences. Short functional labels are allowed. | Write clipped two-word marketing sentences, such as “Học nhanh. Thi chắc.” |
| V19 | Render core content visibly in the initial HTML and first paint. | Start every section hidden and depend on scrolling or JS to reveal it. |
| V20 | Keep reading surfaces untextured and legible. | Add decorative noise, grain, or dithering without a product purpose. |

## 34 English copy bans and Vietnamese equivalents

**Do** scan new authored UI, marketing, SEO, and Wiki copy case-insensitively after normalizing spaces and apostrophes. Use word boundaries for single words and review the `X`/`Y` templates manually. Treat preserved exercise text, source quotations, and literal technical terms as content to preserve, and log a hit outside authored interface/editorial prose separately. **Don't** rewrite approved questions to satisfy a copy scanner.

1. This matters
2. Dependable
3. Quietly
4. Genuinely
5. Steady
6. Practical
7. Why X matters
8. Thoughtful
9. Meaningful
10. Well beyond
11. Clearer
12. Builds trust
13. Modest
14. Reflects
15. Broader
16. Polished
17. Crowded
18. Manageable
19. Signals
20. At its core
21. Often called
22. No single
23. The result is
24. Looking ahead
25. Together, these
26. What comes next
27. In plain terms
28. A real difference
29. The good news is
30. Just as important
31. Rather than simply
32. Especially valuable
33. Adds another layer
34. More than X, it's Y

**Don't** use the following Vietnamese templates or their close marketing paraphrases. **Do** name the available task, the result, or the next action instead.

- “Không chỉ là X, mà còn là Y”
- “Hành trình chinh phục…”
- “Mở khóa tiềm năng…”
- “Nâng tầm kỹ năng…”
- “Trải nghiệm học tập đột phá / toàn diện”
- “Tất cả trong một” / “All-in-one”
- “Được thiết kế tỉ mỉ / tinh tế”
- “Trong thế giới ngày nay…”
- “Một cách dễ dàng và hiệu quả”
<!-- englishphile-frontend:end -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
