---
name: motion-engineering
description: Design and verify responsive motion for Englishphile buttons, overlays, tooltips, drag, flashcards, loaders, toasts, and result celebrations. Use for CSS or React transitions, hover or tap feedback, reduced-motion support, or visual performance reviews.
---

# Motion engineering

Read AGENTS.md. Apply motion only when it explains a state change, supports direct manipulation, or confirms a learner action. Keep input and semantic state independent of transition completion.

| Interaction | Target |
| --- | --- |
| Ordinary transitions | 150–220ms preferred, strictly under 300ms |
| Modal, drawer, toast | 300–450ms only when justified by travel distance or stacking |
| Entry and exit | Ease-out token, e.g. `cubic-bezier(0.22, 1, 0.36, 1)` or `cubic-bezier(0.16, 1, 0.3, 1)` |
| Already visible element moves or resizes | Ease-in-out token. Use transform for the visible interpolation |
| First tooltip / next tooltip in same group | About 300ms hover delay / 0ms, with no new entrance animation on the next |
| Short list stagger | 30–50ms per item, cap the full ordinary sequence below 300ms |
| Reduced motion | Instant state or brief opacity-only fade. No spatial movement, shimmer, or repeating feedback |

## 20 implementation rules

| # | Do | Don't |
| --- | --- | --- |
| M01 | Give enabled buttons `:active { transform: scale(.97) }` on the visual element where helpful. | Shrink the actual hit target or delay activation. |
| M02 | Enter a panel at scale .93–.97 with opacity 0. | Start a modal or popover at scale 0. |
| M03 | Group tooltips and share the warm state. Expose the description on keyboard focus. | Restart the hover delay/animation for every adjacent tooltip. |
| M04 | Derive `transform-origin` from the trigger and actual placement, including flips. | Scale all popovers from center. |
| M05 | Use the duration table. Document each overlay exception and verify it is dismissible during transition. | Run ordinary transitions for ≥300ms. |
| M06 | Apply keyboard answer, question, and search changes on the input event. | Animate or queue keypress feedback. |
| M07 | Keep frequent Gym switches, “Đã thuộc”, and repeated tab changes immediate. | Animate every repetition or rerender the entire screen. |
| M08 | Capture hover on a static parent and transform a child. | Move the hover hit box out from under the pointer. |
| M09 | Give 20–24px icon controls a 44×44px effective target, 48×48px on mobile. Use padding or non-overlapping `::after` hit expansion. | Overlap neighboring hit boxes or rely on the glyph area. |
| M10 | Use ease-out on enter and exit. | Use ease-in on interaction feedback. |
| M11 | Use ease-in-out for visible position, size, or tab-indicator changes, with FLIP/transform when interpolating. | Animate layout properties to fake a smooth move. |
| M12 | Gate hover-specific effects with `@media (hover: hover) and (pointer: fine)`. Keep keyboard focus and touch feedback separate. | Leave a sticky hover state on touch. |
| M13 | Use named easing tokens with the approved curves above. | Scatter generic default `ease` or one-off curves across components. |
| M14 | Optionally crossfade icons with a brief 2px blur on a tiny isolated glyph. Profile the fallback. | Blur the control or entire view. Use opacity alone if filter causes paint cost. |
| M15 | Stagger only short, noncritical groups with the cap above. | Delay visibility or input for long lists or primary content. |
| M16 | Reserve width and height for in-place label swaps such as “Nộp bài” → “Đang chấm…” → “Đã nộp”. | Change surrounding layout as state labels change. |
| M17 | Use a shallow curved path for a feature that genuinely moves a badge or dragged item between locations. | Add long or mandatory arcs to ordinary navigation. |
| M18 | Lift drag visuals at scale 1.02–1.04 and crossfade a precomputed elevation shadow. | Animate a live shadow or reflow the drop list every frame. |
| M19 | Roll a result, streak, or word count once using tabular digits and a single accessible final value. | Roll every timer tick or announce intermediate numbers. |
| M20 | Prefer interruptible CSS transitions of transform/opacity, plus clip-path only when the browser trace supports it. Aim for 60fps. Reject effects below 24fps or with avoidable long frames. Honor `prefers-reduced-motion` and test interruption. | Animate `width`, `height`, `top` or `left`, use rigid keyframes for reversible controls, or assume GPU compositing without checking. |

## Twenty opt-in transitions

Use only entries with a clear purpose on the changed surface. Each effect must keep the content and functionality accessible without motion.

| # | Do when appropriate | Don't |
| --- | --- | --- |
| H01 3D tilt | Tilt a Contest card slightly on fine-pointer movement. Keep its anchor fixed. | Tilt a live exam surface or on touch. |
| H02 Card-stack hover | Fan a flashcard deck preview using child transforms. | Hide card count or require hover to act. |
| H03 Avatar-group hover | Separate authorized Wiki author or learner avatars inside a fixed box. | Reveal names or avatars outside existing privacy rules. |
| H04 Number pop-in | Pop in a result number once from near full scale. | Delay final score text. |
| H05 Text-state swap | Crossfade Writing status text or an approved hero label in a fixed slot. | Move controls or defer the underlying state. |
| H06 Text reveal | Mask a decorative highlight briefly while keeping H1 and article content available. | Hide hero copy until scroll or JS. |
| H07 Shimmer text | Use a bounded shimmer on an actual Writing loading status with a static label. | Make shimmer the only feedback or use it on article text. |
| H08 Skeleton and reveal | Match exam/Wiki skeleton dimensions and spacing exactly to loaded layout. | Reveal into a different-sized placeholder. |
| H09 Organic shimmer | Move an eased pseudo-element over a real pending skeleton. | Use full-screen loops or show shimmers once data is ready. |
| H10 Toast open/close | Animate a bounded toast stack with transform/opacity and stable focus. | Shift page layout or ignore the user's reading time. |
| H11 Error shake | Optionally give a single small horizontal shake after invalid format or an empty submit, with a text error. | Shake for an incorrect answer repeatedly or only signal error via motion. |
| H12 Icon swap | Crossfade bookmark, copy/check, or flag icons in the same box. | Replace accessible action text or expand the control. |
| H13 Success check | Draw an SVG tick on confirmed save, with static text. | Signal success before persistence succeeds. |
| H14 Checkbox check | Give a small optional tick draw or bounce after native check state changes. | Delay selection or substitute a non-semantic checkbox. |
| H15 Like/save | Use a small pop and optional brief particles on confirmed vocabulary save. | Add persistent particles or reward a failed save. |
| H16 Learn-more hover | Slide a secondary link arrow or underline with a fine pointer. | Apply arrows to every control or hide focus feedback. |
| H17 Clear-input dissolve | Clear the actual value immediately, optionally dissolving only a decorative overlay. | Delay clearing or lose input focus. |
| H18 Dropdown morph | Anchor a THCS/THPT menu to its trigger and keep keyboard semantics. | Morph between unrelated layouts or change tab order. |
| H19 Gooey plus reveal | On a Gym quick-action control, use a low-cost visual reveal with a plain fallback. | Depend on blur for affordance or keep the reveal if profiling fails. |
| H20 Confetti | Run one short effect on a verified Contest completion or vocabulary milestone. | Block results, loop, trigger during exams, or run with reduced motion. |

## Test

Check exact computed duration/easing, repeated input, rapid close/reopen, coarse/fine pointer, reduced motion, and a representative mobile performance trace. Keep semantic success, focus, and keyboard response immediate. Use static/dissolve fallbacks when performance or eligibility is unclear.
