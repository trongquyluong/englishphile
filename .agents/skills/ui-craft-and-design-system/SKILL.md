---
name: ui-craft-and-design-system
description: Apply the Englishphile design system to layout, responsive CSS and Tailwind, Vietnamese typography, semantic tokens, shadows, and flash-free light and dark themes. Use for changing or reviewing Englishphile pages, media, or components.
---

# UI craft and design system

Read the root AGENTS.md and inspect existing tokens, CSS/Tailwind setup, primitives, and any theme bootstrap before styling. Treat the token names shown here as semantic examples. Reuse the repository's equivalent name.

## Layout and optical alignment

| Rule | Do | Don't |
| --- | --- | --- |
| L01 Alignment axes | Place peer content on a shared grid or container edge. Inspect guides at 320, 390, 768, and 1440+ px. | Add a separate arbitrary left/top offset per peer. |
| L02 Optical alignment | Apply a documented ±1px translation to an asymmetric play glyph or curved edge when necessary. Keep the hit box fixed. | Shift the interactive box or use large visual nudges. |
| L03 Baseline | Use `align-items: baseline` or `items-baseline` for `9 phút đọc` and mixed-size `8.5/10`. | Center numbers and units vertically by default. |
| L04 Heading proximity | Use a larger block-start gap than block-end gap for section headings, e.g. 24/12px tokens. | Separate a heading from its following paragraph more than from the preceding section. |
| L05 Related spacing | Use a token near one small-text line height (16–20px) between closely related block elements. | Accumulate margins from both child and parent. |
| L06 Control padding | For buttons, tags, pills, and inputs, choose inline padding 1.5–2× block padding. Match focus and hit target separately. | Treat square padding as the default for labeled controls. |
| L07 Button label | Apply `whitespace-nowrap` and allow the button group to wrap. Size a standalone CTA so its label visually occupies about half its width where space allows. Check mobile at 320px. | Wrap a CTA label or truncate text to fit a fixed width. |
| L08 Landing CTA | Place the main hero action first and give it stronger contrast and a larger variant than secondary actions. | Style competing actions as equally prominent primaries. |
| L09 Concentric radii | Derive inner radius as `max(0px, calc(var(--outer-radius) - var(--inset)))`, e.g. 16px outer and 8px inset yields 8px. | Give nested padded surfaces identical radius out of habit. |
| L10 Highlight bleed | Pair an inline highlight's `padding-inline` with an equal negative `margin-inline` or use a pseudo-element, keeping text on the column axis. | Shift text away from the prose grid or cause viewport overflow. |
| L11 Hanging quotes | Use `hanging-punctuation: first last` as progressive enhancement on Wiki/example/feedback quotes. If needed, place the opening mark optically in the gutter without hiding it from assistive tech. | Indent the prose column only to make room for a quote mark. |
| L12 Viewport sizing | Use `min-height: 100svh` for full-screen shells, or `100dvh` for panels that must follow changing browser chrome. | Use `100vh` as the sole mobile fullscreen sizing rule. |
| L13 Overflow | Add `min-w-0` to shrinking children, size images responsively, and isolate wide tables/code in labeled local scroll containers. Use `overflow-x: clip` only for decorative bleed. Verify document width at 320–1440+ px. | Hide content or apply ancestor `overflow: hidden` that breaks sticky positioning. |
| L14 Safe areas | Add `env(safe-area-inset-bottom, 0px)` to docked bottom controls and reserve equivalent content space. Check iOS and Android viewports. | Let fixed navigation overlap the home indicator or the final action. |
| L15 Intrinsic sizing | Prefer Grid, Flexbox, `minmax()`, `clamp()`, and intrinsic sizing. | Measure ordinary layout in React effects or read/write layout on every resize frame. |

## Vietnamese and English typography

- **T01 Do** retain the approved font or choose a verified Vietnamese-capable Be Vietnam Pro, Inter, Plus Jakarta Sans, or Source Serif 4 for long reading. Verify the loaded subset and test `Tiếng Việt · quyền riêng tư · luyện đề · hệ số · điểm cộng` with English academic text. **Don't** approve clipped/colliding tone marks on `ệ ậ ộ` or fallback glyphs with shifting metrics.
- **T02 Do** keep reading copy at weight 400. Check computed weights for all text below 16px. **Don't** use 100–300 weights below 16px.
- **T03 Do** apply display line height 1.15–1.25 and tracking near −0.02em, and long-form line height 1.6–1.75. Check two-line accented titles. **Don't** apply 1.05 display leading without a specific approved exception.
- **T04 Do** left-align paragraphs exceeding 2–3 lines. Limit Reading and Wiki measures to 60–72ch, with Wiki at 65–72ch when the viewport allows. **Don't** center long copy or enforce a fixed minimum width on mobile.
- **T05 Do** use sentence case in Vietnamese headings, buttons, and contents links, preserving proper nouns and standard acronyms. **Don't** mass-apply Title Case or decorative ALL CAPS.
- **T06 Do** right-align scoreboard, ranking, timer, and question-count numbers. Set `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`). Use `slashed-zero` for exam codes, code, and monospace grammar/technical notation, and confirm the loaded font supports it. Combine variants when needed. **Don't** allow digits to reflow as seconds tick or confuse `0` with `O`.
- **T07 Do** use curly quotes, `…`, a nonbreaking space between number and unit (`9&nbsp;phút`, `60&nbsp;câu`), `text-wrap: balance` on headings, and `text-wrap: pretty` on prose as progressive enhancements. **Don't** use straight punctuation for authored display copy or break a numerical unit across lines.
- **T08 Do** check computed `font-size >= 16px` for mobile `input`, `textarea`, and `select`. **Don't** let responsive utilities reduce them below 16px or disable zoom to hide iOS focus behavior.

## Tokens, color, and surfaces

- **C01 Do** use semantic CSS variables or token-mapped utilities for color, spacing, radii, shadows, and type (e.g. `--bg-surface`, `--text-primary`, `--border-subtle`, `--accent-primary`). Add approved tokens centrally when absent. **Don't** repeat literal colors, fonts, or ad hoc design values in components.
- **C02 Do** keep each 50–950 scale on one hue or document intentional OKLCH hue drift. Tint neutrals toward Slate/Cool Gray or the approved brand hue. **Don't** scatter dead grays like `#666`/`#999` or mix unrelated hues inside one scale.
- **C03 Do** pair tinted surfaces with a contrast-tested darker foreground of the same hue in light theme and an appropriate paired dark-theme foreground. **Don't** drop pure black or generic gray text on colored labels.
- **C04 Do** use a token combining 2–3 shadow layers when elevation is needed, with a contact layer and softer falloff. Tint shadows on colored surfaces by hue. **Don't** use a single heavy blur or a muddy black overlay such as `rgba(0,0,0,.25)` as a substitute.
- **C05 Do** use multi-stop eased gradients or OKLCH interpolation with a fallback when a gradient has a purpose. **Don't** add a harsh two-stop linear default with a muddy middle.
- **C06 Do** fade an overlapping stack on its wrapper with `opacity` and `isolation: isolate`. **Don't** fade each overlapping child and expose double-opacity edges.
- **C07 Do** lower dark-mode chroma, use a tinted near-black surface and off-white foreground, and recheck contrast for muted states. **Don't** default to `#000000` backgrounds and `#FFFFFF` long-form text.
- **C08 Do** for a supported theme switch, resolve stored preference or `prefers-color-scheme` in a small synchronous head bootstrap and set the class or `data-theme` before first paint. Handle unavailable storage and align hydration with that state. Reuse the repo's CSP-compatible bootstrap when present. **Don't** change initial theme only in `useEffect` or weaken CSP for another bootstrap.

## Quick verification

Check tokens and computed CSS, accented text, sticky and safe-area behavior, first-paint theme with a cold reload, and document width at 320/390/768/1024/1440+ px in each supported theme. Use the pre-publish audit before handoff.
