---
name: edtech-ux-and-psychology
description: Design Englishphile learner flows, responsive forms and error states, ethical progress and rewards, keyboard controls, and task-specific Gym, Contests, B1–C2 vocabulary, and Wiki experiences. Use when changing learner-facing interaction, state, engagement, or data display.
---

# EdTech UX and product psychology

Use AGENTS.md and the UI, motion, and audit rules relevant to the change. Reuse the current component state model and authoritative server data. Apply patterns to the feature being changed. Preserve existing product flags, entitlements, and exam rules.

## Ten interaction rules

| # | Do | Don't |
| --- | --- | --- |
| U01 Submit | Immediately disable/guard duplicate sign-in, sign-up, exam and Writing submits. Show pending copy and re-enable after recoverable failure. For writes reuse server idempotency where available. Test rapid click plus Enter. | Depend on a spinner alone or create duplicate attempts. |
| U02 Hit areas | Wrap native radio/checkbox rows in labels or connect `htmlFor`. Give each row its own internal padding and full click surface. | Put unclickable gaps between a control and label or nest interactive controls in a label. |
| U03 Theme | If themes are supported, verify pre-paint behavior for new surfaces, including stored and system preference where available. | Initialize theme only after React hydration. |
| U04 Media | Reserve exact image/cover space with `width`/`height` or `aspect-ratio`. Expect zero image-induced shift. | Mount unsized media. |
| U05 Submit keys | Use native Enter in single-line forms/Word Formation. Use Cmd/Ctrl+Enter to submit Writing. Preserve plain Enter in textarea and Vietnamese IME composition. | Bind global Enter that overrides text entry or browser shortcuts. |
| U06 Anchor offset | Apply `scroll-margin-top` using sticky nav height plus 16–24px on Wiki anchors. Verify every TOC link. | Let the sticky header obscure the heading. |
| U07 Validation | Validate on blur or submit, then clear a corrected error as the value becomes valid on change. | Show errors on the first uncommitted keystroke. |
| U08 Actionable errors | Show cause and corrective action in Vietnamese with icon, color, text, `aria-invalid`, and associated help. Use “Nhập một từ, ví dụ ‘environmental’.” for the relevant format. | Rely on red or “Có lỗi xảy ra” alone. |
| U09 Toasts | Pause dismiss time on hover/focus and when `document.hidden`. Resume the remaining time. Announce useful status politely. | Count down while the toast cannot be read or announce every tick. |
| U10 Sharing | Provide 1200×630 OG images for home, Wiki, and Contest detail via existing metadata. Verify crops for Facebook, Zalo, Messenger, and Discord, and ensure image URLs are accessible publicly. | Use broken/protected image URLs or put private data in previews. |

## Full states and recovery

- **Do** place destructive actions away from Save, style as secondary/danger, and require specific confirmation for Delete account, abandon attempt, or delete deck. **Don't** put destructive controls beside the primary Save action or label confirmation “OK”.
- **Do** use visible persistent labels above inputs, with placeholder examples such as “vd: environment → environmental”. **Don't** substitute placeholder text for a label.
- **Do** name intent and object, e.g. “Bắt đầu làm đề” where a start action exists, “Xem lời giải chi tiết”, “Lưu vào sổ từ”, or “Nộp bài trước khi hết giờ”. **Don't** use “Tiếp tục”, “Gửi”, or “OK” without sufficient context or invent urgency.
- **Do** build and verify all five states where they apply. **Don't** ship with only a populated happy path.
  1. **Empty** — short explanation and a next-step CTA, e.g. “Bạn chưa lưu từ nào.” and “Ôn từ vựng B1–C2”.
  2. **Loading** — geometry-matched skeleton and truthful pending state.
  3. **Sparse** — sensible alignment with one or two items.
  4. **Dense** — long username, 900-word Reading, 100 questions, and no uncontrolled overflow.
  5. **Error/offline** — actionable retry and recoverable draft. Distinguish “Đã lưu trên máy này” from server confirmation.
- **Do** offer a reachable next step on a 404, after an exam, and at the end of Wiki content. **Don't** leave a terminal page without navigation.

## Twenty ethical EdTech patterns

Use the applicable patterns when explicitly working on their product surface. Validate against real fixtures or backend state. Keep learner choice, privacy, and honest labels primary.

| # | Do | Don't |
| --- | --- | --- |
| P01 Reciprocity | Offer full public Wiki and one free sample exam before registration when entitlements allow. | Gate a promised free sample after the student starts. |
| P02 Curiosity gap | Pose a genuine question and answer it in the content, e.g. “Khi nào Word Formation cần tiền tố phủ định?” | Use the blueprint's illustrative “80%” without verified evidence. |
| P03 Social proof | Use dated, well-defined approved activity counts drawn from authorized data. | Publish fabricated, selectively misleading, or identifying metrics. |
| P04 Framing | Calculate positive remaining progress such as “Còn 3 câu để hoàn thành mục tiêu hôm nay”. | Misrepresent progress or shame the learner. |
| P05 Endowed progress | Show earned progress immediately after the first actual answer. | Seed fake completion. |
| P06 Commitment and consistency | Offer editable voluntary 10–20 minute goals. | Preselect consent or block learning behind a pledge. |
| P07 Loading the trigger | Link Wiki to the matching available Gym set. Use “Luyện ngay 10 câu dạng này” only if that count is true. | Route to a dead end or log an unearned start. |
| P08 Fresh start | Reset period-specific weekly/monthly boards on the actual schedule and show verified countdowns. Retain personal history. | Reset historical work or show phantom deadlines. |
| P09 Identity-based habits | Reinforce the Englishphile learner identity through completed practice and optional progress cues. | Attach social worth or fixed ability labels to scores. |
| P10 Variable reward | Offer optional challenge questions or earned badge surprises. | Randomize access to required learning or optimize for compulsion. |
| P11 Loss aversion | Explain how streaks work and let students control reminders. Use factual loss phrasing. | Threaten, shame, or hide recovery options. |
| P12 Sunk cost | Show useful history of words mastered and papers solved. | Lock students in or imply past effort obliges further use or payment. |
| P13 IKEA effect | Let learners build editable word lists and private error notes within existing features. | Make personal work public by default. |
| P14 Tamagotchi effect | If enabled, advance the approved study companion based on earned activity, with an opt-out. | Penalize inactivity or simulate neglect to pressure students. |
| P15 Status | Show B1→B2→C1→C2 levels or earned ranks with transparent criteria. | Award misleading credentials or expose private names. |
| P16 Social currency | Offer a consent-based share card with approved public information and no private answers or identifiers. | Auto-post or reveal a student's identity, data, or result without choice. |
| P17 FOMO | Show verified weekly or scheduled Contest windows and the time zone. | Use a resetting timer or fabricate an event. |
| P18 Scarcity | State genuine time or capacity limits from the server. | Create artificial seat counts or expiry labels. |
| P19 Price anchoring | If paid plans are introduced, display genuine current/comparison prices, billing period, and full terms. | Invent crossed-out prices or hide mandatory fees. |
| P20 Decoy effect | If plan compare is introduced, present materially distinct standard and advanced tiers with aligned attributes. | Create a dominated fake plan or preselect a paid option to manipulate choice. |

## Surface acceptance checks

- **Gym:** Use focus mode with irrelevant navigation hidden while keeping exit, timer, and submit reachable. Support 1–4 for MCQ, Enter for check/next where applicable, and Cmd/Ctrl+Enter for Writing. Ignore shortcuts in typing fields, dialogs, compositions, or conflicting modifier key contexts unless explicitly scoped to that field. For Listening, provide an accessible player with ±5s seek, 0.75×, 1×, and 1.25× speeds, visible progress, and Space play/pause when player owns the context. Clamp seeks to duration and preserve exercise/contest restrictions. Indicate correct/incorrect with color, tick/X, text and short explanation. **Don't** hijack Space globally or rely solely on red/green.
- **Contests:** Keep the timer sticky, use tabular numerals, and switch to a labeled calm warning below 5 minutes. Where the Question Palette exists, show unanswered, answered and flagged using text/icon as well as color, allowing “answered + flagged”. Where draft recovery is supported, persist incremental drafts using the existing backend or allowed local storage, keyed to user and attempt. Verify reload, offline/reconnect and expiry, retaining server authority and clearing local remnants at the proper boundary. After authorized submission, show learner answer, correct answer and explanation together on desktop, in clear sequence on small screens. **Don't** flash the timer, restart deadlines, expose the key before review, or retain someone else's draft.
- **Vocabulary B1–C2:** Support Space flip and Left/Right for “Chưa thuộc”/“Đã thuộc” in flashcard scope, with labeled controls and optional sourced pronunciation audio. Use examples in the Chuyên Anh context. Support matching and use in a new sentence within the session, with keyboard/touch and feedback. **Don't** hide state exclusively via 3D rendering, autoplay audio, or discard progress on a mode change.
- **Wiki:** Use a 65–72ch reading column when room allows, sticky TOC with visible/accessible current-section state and anchor offset, semantic examples and common traps, and collapsible mini-exercise explanations that work without JS. End with a direct link to the matching published Gym practice and state its availability accurately. **Don't** use a JS-only answer reveal or fabricate a practice pack.
