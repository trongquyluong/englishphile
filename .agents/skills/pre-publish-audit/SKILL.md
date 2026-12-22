---
name: pre-publish-audit
description: Audit every Englishphile frontend, copy, or metadata change before handoff. Use to verify anti-slop rules, responsive CSS and tokens, Vietnamese text, forms, accessibility, motion, Web Vitals, and production SEO.
---

# Pre-publish audit

Run this audit before finishing every UI task. Use the repo's current commands, feature flags, and non-production fixtures. Record Pass, Fail, or Not applicable with a concrete reason. If a required check could not run, record it as Unverified and state the blocker. Fix in-scope failures and rerun affected checks.

## Visual and interaction gate

| Check | Do | Don't |
| --- | --- | --- |
| A01 Source and copy | Review the diff and rendered HTML against AGENTS.md's 20 visual, 34 English, and Vietnamese copy bans. Inspect data sources for stats and live indicators. Scan text with whole-word, case-insensitive matching and review templates manually. | Rely on screenshot taste alone or replace legitimate exam text to hide a scanner hit. |
| A02 Design tokens | Inspect changed JSX/CSS for raw design values. Confirm color, spacing, radius, shadow and font declarations resolve to approved tokens. Test each supported theme. | Approve arbitrary color/font utilities or duplicate tokens. |
| A03 Responsive and Vietnamese | Check 320, 390, 768, 1024 and 1440+ px and zoom/reflow where relevant. Verify dấu Việt, leading, tabular digits, numeric alignment, slashed zero, and ≥16px mobile inputs. Record document width and local scrolling for any table/code. | Keep the test desktop-only or hide overflow to make it pass. |
| A04 Geometry | Inspect `svh/dvh` shells, sticky and anchor behavior, bottom safe area, image dimensions/aspect ratios, and cold-load theme under supported stored/system preferences. Verify first paint or a filmstrip. | Infer no flash or no layout shift from the final screenshot. |
| A05 States and forms | Exercise loading, empty with CTA, sparse, dense, and error/offline with retry. Verify submit disabling and duplicate guard, validation on blur and clearing on change, Enter and Cmd/Ctrl+Enter behavior, draft recovery, and a reachable next step. | Leave documented states untested because the default fixture looks good. |
| A06 Motion | Inspect durations and easing. Verify <300ms for ordinary transitions, documented 300–450ms overlay exceptions, ease-out entry/exit, ease-in-out movement, no scale(0), fine-pointer hover, and reduced motion. Check rapid interruption and instant key actions. | Treat exception durations as defaults or claim 60fps without observing a trace. |
| A07 Flow regression | Test the affected learner path plus its nearest unchanged path. Exercise keyboard and touch, labels and focus, saved answers, timer boundaries/submission, audio, Wiki reveals, or rankings as applicable. Compare baseline with Preview for inherited issues. | Modify live learner data or guess that nearby paths still work. |

Minimal geometry assertions to adapt with the repo's browser tooling:

```ts
expect(await page.evaluate(() =>
  document.documentElement.scrollWidth <= document.documentElement.clientWidth
)).toBe(true);

await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
expect(await page.getByLabel("Đáp án").evaluate(el =>
  parseFloat(getComputedStyle(el).fontSize)
)).toBeGreaterThanOrEqual(16);
```

## Accessibility — WCAG 2.2 AA

- **Do** check visible, high-contrast `:focus-visible` across links, buttons, cards, and controls, including in sticky layouts. Verify Tab, Shift+Tab, Enter, Space and Esc. Overlay initial focus, focus trap, close with Esc and restore on close. **Don't** remove outlines without a replacement or let focus disappear behind sticky bars.
- **Do** measure text contrast ≥4.5:1 normally and ≥3:1 for large text (≥18pt regular or ≥14pt bold). Measure required UI boundaries and icons against adjacent colors at ≥3:1. Verify correctness feedback with text and icon. **Don't** equate color-only state or an automated pass with conformance.
- **Do** check semantic `header/nav/main/article/section/footer`, one H1, sequential headings, visible-on-focus “Chuyển đến nội dung chính”, useful image alt or decorative empty alt, accessible labels on icon-only controls, logical focus order, and `aria-live="polite"` for appropriate results/toasts. Check status output in a screen reader or accessibility tree. **Don't** use clickable divs in place of controls or announce every timer tick.
- **Do** run the repo's supported accessibility checks or inspect with an equivalent tool and complete manual keyboard/visual checks. **Don't** claim entire-site AA from a sampled route.

## Performance — Core Web Vitals

| Metric | Project budget at p75 | Verify |
| --- | --- | --- |
| LCP | <2.5s | Measure mobile and desktop where data exists. Use `fetchpriority="high"`/preload for the actual hero LCP candidate, preload only the primary font when needed, and set `font-display: swap`. Keep the LCP image eager and avoid double preload. |
| INP | <200ms | Use real-user data when available. Trace typing, next question, and answer selection. Control re-renders and main-thread work. |
| CLS | <0.1 | Reserve media and banner space. Match skeleton geometry to loaded geometry. Check initial load and interaction shifts. |

- **Do** use WebP/AVIF where suitable, responsive `srcset` and `sizes`, and lazy loading for offscreen images. Compare CSS/JS/bundle weight and trace expensive client effects. **Don't** ship oversized assets, lazy-load the LCP candidate, or insert banners that push content down after load.
- **Do** distinguish measured field p75 from Lighthouse/browser lab observations and report URLs, conditions, and evidence. **Don't** present TBT as measured INP or infer field performance from a single lab run.

## SEO and share cards

- **Do** verify indexable route-specific title and short description in deployed HTML (e.g. “Cách làm Word Formation – Wiki | Englishphile”). Check the absolute canonical against the approved production origin configured by `NEXT_PUBLIC_APP_URL`, verify the expected robots policy, and check for exactly one canonical sitemap entry where a sitemap is supported. Keep draft/private/attempt/filter pages out of the index according to existing policy. **Don't** put Preview URLs, private IDs, or duplicate filter views in public metadata and sitemap.
- **Do** verify `og:title`, `og:description`, `og:image`, `og:url`, `og:type`, and Twitter `summary_large_image`. Use public 1200×630 page-appropriate cards for home, Wiki, and Contest pages. Check HTTP 200, content type, and crop. **Don't** ship an inaccessible Preview-only card.
- **Do** use accurate JSON-LD `EducationalOrganization` at organization/site scope, `Article` for Wiki, and `FAQPage` for an actual FAQ with visible matching questions and answers where appropriate. Retain BreadcrumbList where already supported. Validate structured data. **Don't** add FAQs to win rich results, claim eligibility from markup alone, or invent dates/credentials.

## Engineering evidence

Run `npm run lint`, `npm run typecheck`, `npm run build`, `git diff --check`, and relevant existing tests when available. Record the tested commit, routes, widths/themes, state and accessibility results, motion and SEO observations, and unavailable checks. Keep nonproduction data isolated and preserve production data and permissions.

## Reference stack

Use references for comparison against the implementation, preserving Englishphile's tokens, licensed assets, and content. Read only those relevant to the affected surface.

| Reference | Apply to the audit |
| --- | --- |
| [Arcotype](https://arcoty.pe/) | Compare hierarchy, measures and typographic rhythm. |
| [ScreensDesign](https://screensdesign.com/) | Compare realistic mobile/web navigation and flows. |
| [Iconly](https://iconly.design/) | Compare stroke consistency and semantic icon choice. Reuse the installed set when sufficient. |
| [Bencho](https://bencho.dev/) | Compare interaction details and component states. |
| [Collect UI](https://collectui.com/) | Review auth, profile and empty-state examples. |
| [MotionSites](https://motionsites.ai/) | Compare purposeful motion and uninterrupted interaction. |
| [Inspora](https://inspora.design/) | Compare layout and visual direction. |
| [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) | Cross-check production interface behavior. |
| [Emil Kowalski](https://emilkowal.ski/) and [Easings](https://easings.co/) | Compare easing, timing, and motion response. |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) and [Web Vitals](https://web.dev/articles/vitals) | Verify accessibility and performance definitions. |
| [Google FAQ structured data](https://developers.google.com/search/docs/appearance/structured-data/faqpage) | Verify matching visible content and search eligibility limits. |
