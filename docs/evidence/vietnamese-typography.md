# Vietnamese typography audit

Baseline was `f26d31c` on `main`. The deployed application changes were verified at `2715524` in Windows Chrome 158. The production baseline was read-only. The Preview used isolated accounts and data, with synthetic entries carrying the three exact Contest title strings. [Tested Vercel Preview](https://englishphile-7mjsnyj40-trongquyluongs-projects.vercel.app)

## What Chrome rendered

| Check | Production | Preview |
| --- | --- | --- |
| Title source | NFC, with normal spaces in “[HSG] Quốc gia Tiếng Anh 2011”, 2008 and 2007 | Identical title strings |
| Computed heading style | 600 weight, 24 px size and 33 px line height on desktop. 20 px size and 27.5 px line height on mobile. Normal tracking. | Same weight, sizes, line heights and tracking |
| Actual rendered family | Windows Georgia Bold only. Chrome reported two glyphs for each isolated `ố` or `ế` in both NFC and NFD. | Englishphile Serif Semibold only. Chrome reported one glyph for each character in both normalization forms. |
| Font coverage and shaping | Georgia's cmap lacks U+1ED1 and U+1EBF. HarfBuzz output was the circumflex vowel followed by `acutecomb` with a 1024-unit advance in a 2048-unit em. That is 12 px of additional advance at 24 px. | The adapted Source Serif 4 font maps both characters directly. The checked 110 Vietnamese code points cover U+1EA0–U+1EF9, the additional Vietnamese letters and their combining marks. All checked combining marks have zero advance. |
| Fallback when the webfont is blocked | Georgia supplied both glyphs in the affected titles. | Windows Times New Roman supplied the full heading, including `ố` and `ế`. |

The spacing acute in Windows Georgia made the three titles look as though they contained extra spaces. The fix sets the serif token once in the root layout. It uses a 72,720-byte local WOFF2, weight 400–700, with the optical size pinned at 20 and a metric-adjusted Times New Roman fallback. Lexend continues to provide most UI text, including buttons, links and table cells. Font provenance and licensing are in the [font directory](../../src/app/fonts/README.md).

## Visual evidence

The heading comparisons preserve the full title and show enlarged pixel crops of `Quốc` and `Tiếng` in both themes. The specimen contains “Quốc gia Tiếng Anh”, “Nguyễn”, “hưởng”, “quyền”, “luyện đề”, “ệ ậ ộ” and the isolated NFC and NFD forms of `ố` and `ế`.

![Desktop headings with 3× accent crops](vietnamese-typography/contests-1440.webp)

![Mobile headings with 3× accent crops](vietnamese-typography/contests-390.webp)

![Vietnamese specimen in light and dark themes](vietnamese-typography/vietnamese-specimens.webp)

## Browser coverage

The main Preview matrix visited 27 URLs at 320, 390, 768, 1024 and 1440 CSS px in light and dark themes. A separate route sweep visited 65 URLs at 390 px in dark mode. Coverage includes public, learner and admin templates. Review and result URLs with owned attempts were checked separately at 390 and 1440 px in both themes.

| Surface | What was checked |
| --- | --- |
| Home and public pages | Hero, links, public prose, legal heading and body, status, 404 |
| Contests | THPT catalog and all three specimen titles, contest detail, ranked list, mock result and objective review, timed Contest result with an owned attempt |
| Gym and practice | Catalogs and filters, Reading passage, Listening practice, objective exercise review with an owned submission, Writing catalog and saved Writing |
| Vocabulary | Catalog and controls, started a study session and flipped a card |
| Wiki | Index and search, heading, prose, table cells and links, a native contents disclosure with JavaScript disabled |
| Auth | Sign-in, sign-up, password reset and email verification templates, labels and focus |
| Learner | Dashboard, profile, recommendations, diagnostics, activity, notifications and incorrect questions |
| Admin | Navigation, index and detail lists, tables and forms for active content, packs, imports and contests. An ordinary learner was redirected to `/unauthorized`. |

## Pre-publish audit

| Gate | Result |
| --- | --- |
| Source and text | Pass. The UTF-8 scan covered 796 tracked text files in application source, checked-in content packs, vocabulary assets, Prisma and scripts. It checked for split specimen words, detached combining marks, non-NFC lines, control and replacement characters, and mojibake. Fixed 28 verified defects in nine admin templates, including separators, placeholders, `câu` and `Nhiều nguồn`. The rescan found no further matches. Production database checks were limited to publicly rendered content. |
| Tokens, themes and legibility | Pass. Checked the shared serif through Tailwind and direct CSS, inspected actual Chrome fonts and screenshots, and checked for cut-off or detached tone marks. |
| Geometry and performance | Pass for the typography change. Contest catalog lab CLS peaked at 0.00027 on the matrix. A separate 600 ms font-delay run and a blocked-font run recorded zero CLS and zero horizontal overflow. Listening showed variable hydration shifts in the full matrix (up to 0.131). Repeated Preview and Georgia-control runs at 320, 390 and 768 px showed the same shift sources. The admin problem editor overflowed by 62 px at 320 px with either serif. A few early runs on admin pack detail and diagnostics also showed transient overflow. Neither font reproduced those in the targeted reruns. |
| Focus and accessibility | Pass on sampled public screens. axe found no violations in 16 checks at 390 px, and the skip link received visible keyboard focus. Existing 14 px fields in Vocabulary and some admin forms remain outside this font fix. |
| States and adjacent paths | Checked catalog, exercise, review, result, native Wiki interaction, Vocabulary study, blocked-font fallback and learner access. The Preview fixture disables Diagnostic V2 and Listening Review admin workflows at `/admin/diagnostic-v2`, `/admin/diagnostic-v2/listening` and `/admin/listening-review`. These routes returned their expected 404 gate, so their active states were not visually tested. |
| Motion and search metadata | No motion or metadata code was changed. Vercel Preview was used for the rendered checks. No field Core Web Vitals claim was made. |
| Commands | `npm run lint`, `npm run typecheck`, `npm run build` and the Git diff whitespace check passed. The isolated-build artifact test passed in the full Vitest run. Three tests in two existing files timed out in a parallel suite run (2,790 passed, 41 skipped). The two files passed all 35 tests when run with one worker. |
