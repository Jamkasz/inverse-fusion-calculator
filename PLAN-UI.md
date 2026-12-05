# Inverse Fusion Calculator — UI Alignment and Colour Plan (Tasks 33–37)

Continues `PLAN-UX.md` as **Phase 11**. Everything in `PLAN.md` and `PLAN-UX.md` "Global Constraints" and "How the tasks are sliced" still applies; this file only lists what changes.

**Mockup (the agreed look):** https://claude.ai/artifact/5sPQS6H59duwhChPnykKjT#artboard-Main — direction A, with the heading font and outlined tags chosen in review. The mockup is dark only and static; where it differs from the rules below, the rules win.

## Review findings this plan answers

| # | Finding (deployed site, Kohryu build, 1280×900) | Task |
|---|---|---|
| 1 | The page is one 46rem column about 4,150px tall; the plan sits at the bottom, out of sight while the moveset is edited. | 33 |
| 2 | In a skill row the origin badge shares a line with the name field, so the field starts at a different x on every row; the source select changes width per row. | 34 |
| 3 | Chips are filled pills in one row and outlines in another; type colour is hard to read. | 35 |
| 4 | Three heading treatments compete (red slanted block, white-on-black bar, plain bold label). The display face reads as generic condensed, not as the game. | 36 |
| 5 | Step checkboxes are larger than the text and sit above their numbers; the resistance table is left-packed with unequal cells; red appears twice on the whole page. | 37 |

## Product decisions (settled in review)

- Layout: build on the left, plan on the right (mockup A).
- Tags: outlined, squared corners, coloured text on a transparent fill (mockup B's style).
- Display face: Bangers (SIL OFL 1.1) replaces Anton. Body text stays on the system stack.
- A second accent (yellow) marks inheritance: the counter and inherited/owned rows.

## Global constraints (changes only)

- **Two layout breakpoints, not one.** `40rem` (phone, Task 31) stays as it is. A new `(min-width: 64rem)` block holds the split view and the one-line skill grid. Below 64rem the page lays out exactly as today. `tests/ui/responsive.test.ts` is rewritten to assert exactly these two.
- Colour literals still live only in the two token blocks; every new token is defined in both schemes; the mockup's dark values are a starting point and the light values are chosen to pass the same contrast test.
- No component logic, engine, validation or URL-state change in any task. Every existing test id and accessible name is kept.
- `Picker` stays the skill-name control. The mockup draws the name as plain text for brevity; do not replace the picker.
- Each task ends with the manual check: local preview at 1280×900, 1024×768 and 375×812, light and dark, with the eight-skill Kohryu build used in the review (three inherited skills, one of them owned).

---

## Phase 11 — Alignment and colour

### - [x] Task 33: Build and plan side by side

**Visible result:** on a laptop the moveset is on the left and the plan stays in view on the right while it is edited. The title, tagline and settings share one header. On a narrow window nothing changes.

**Files:** modify `src/ui/App.tsx`, `src/index.css`, `tests/ui/responsive.test.ts`.

**Behaviour:**
- `App.tsx` wraps its existing children in three semantic containers and one layout-only `.app-body` grid wrapper, adding no logic: `.app-header` (h1, description), `.app-build` (`SettingsPanel`, `TargetPicker`, `PersonaSummary`, `BuildForm`), `.app-plan` (the `solve-panel` section and `RecipeList`); `.app-body` holds `.app-build` and `.app-plan`, so `FusionCheck`, the footer and `SolveBar` stay in normal flow, full width, and the solve bar keeps its sticky-bottom behaviour. `PlanList` stays inside `.app-plan` and `BuildForm` inside `.app-build`.
- At `min-width: 64rem`: `.app` max-width becomes `75rem`; `.app-build` and `.app-plan` sit in a grid `minmax(0, 1fr) 24rem` with one gap token; `.app-plan` is `position: sticky; top: var(--space-4)` with `max-height` of the viewport less the solve bar and `overflow-y: auto`, so a long plan scrolls inside its column.
- With no persona selected `.app-plan` is empty and the grid collapses to one column (`:has()` or a class on `.app`; pick whichever needs no new state).
- `SolveBar` is unchanged at every width. (It is redundant beside a visible plan; removing it at wide widths is a separate decision, see Open items.)

**Tests:** the CSS contains exactly two layout breakpoints, `40rem` and `64rem`; `App` renders `BuildForm` inside `.app-build` and `PlanList` inside `.app-plan`; every existing `App`-level and component test passes unedited.

### - [x] Task 34: Skill rows on one grid

**Visible result:** every skill row has its name, type, cost, level, source and remove button in the same columns, under one header line. Inherited and owned rows are tinted so the five inherit slots can be counted at a glance.

**Files:** modify `src/ui/SkillRow.tsx`, `src/ui/BuildForm.tsx`, `src/index.css`, `tests/ui/BuildForm.test.tsx`.

**Behaviour:**
- At `min-width: 64rem` `.skill-heading` becomes one grid row: `[picker + Browse: minmax(0, 1fr)] [element 5.5rem] [cost 3.5rem] [level 3.5rem] [source 13rem] [remove 2.75rem]`. Use `display: contents` on `.skill-heading-main` and `.skill-heading-meta` so the two existing wrappers feed one grid without a markup rewrite; reorder with `order`/`grid-column` only.
- The origin badge leaves the name line: in `SkillRow.tsx` it moves next to `.skill-effect` (badge, then effect text, on the second line under the picker). This is the only markup move. A cell with nothing to show (passive cost, no learn level) stays empty; it does not collapse.
- The source select is `width: 100%` of its column at this width, so it no longer sizes to its longest option.
- `BuildForm` renders one header line above the list at this width (`Skill`, `Type`, `Cost`, `Learns`, `Source`), `aria-hidden`, since every control already has its own accessible name.
- Rows whose source kind is `persona` or `held` get a background from a new `--color-inherit-surface` token; the counter in the moveset heading uses `--color-inherit-text`. Both tokens in both schemes.
- Below 64rem the two-line row from Task 28b and the phone stack from Task 31 are untouched. This is why 28b's finding (one line does not fit at 46rem) no longer blocks a one-line row: it is only used where the column is at least 48rem wide.

**Tests:** every existing `BuildForm` test passes; the origin badge is still inside its `skill-row` and still carries the right text per source kind; a persona-sourced row has the inherited class and an innate row does not; the header line is present and `aria-hidden`. Manual check: the left edge of all eight name fields and all eight source selects line up at 1280 and 1024; no clipped skill name.

### - [x] Task 35: One tag style

**Visible result:** every tag on the page — skill type, origin, level, cost, the origin badges in the plan summary — is the same shape: squared corners, a thin coloured outline and coloured text. Type colour is readable at a glance in light and dark.

**Files:** modify `src/index.css`, `tests/ui/theme.test.ts`.

**Behaviour:**
- One rule set (`.tag`, or the existing chip selectors grouped) defines shape: `border: 1px solid currentColor`, transparent background, `--radius`, one font size and weight, fixed block padding. Element, origin and affinity classes only set `color` from their existing tokens.
- Remove the pill radius and filled backgrounds from skill element, cost, level and origin chips. Delete rules this makes dead; the file should get shorter.
- Where an existing element or origin token fails 4.5:1 as text on `--color-surface-raised` or `--color-inherit-surface` in either scheme, change the token value, not the rule.

**Tests:** `theme.test.ts` gains the pairs "each element token on raised surface", "each origin token on raised surface" and "each on the inherit surface", in both schemes; the no-literal and both-schemes assertions pass unedited. No component test changes.

### - [ ] Task 36: A display face closer to the game, and one heading style

**Visible result:** headings use a chunky slanted comic face that reads as the game's menus, and there is one heading treatment per level instead of three.

**Files:** modify `src/index.css`, `index.html`, `NOTICE`, `public/fonts/OFL.txt`, `tests/ui/theme.test.ts`; create `public/fonts/bangers.woff2`; delete `public/fonts/anton.woff2`.

**Behaviour:**
- Bangers (Vernon Adams, SIL OFL 1.1) replaces Anton in `--font-display`, the `@font-face`, the preload in `index.html` and the credit in `NOTICE`. Confirm the licence text shipped with the download matches `OFL.txt` before committing. The game's own typeface is not used.
- Heading levels: `h1` keeps the red slanted block. `h2` (Moveset, Plan, Ways to fuse) is plain display-face text on the surface, no bar. `h3` and field labels use the small uppercase muted label style from the mockup. The white-on-black bar is removed everywhere, including the `Settings`, `Show as a tree` and `Fusion check` summaries, which become ordinary buttons/summaries on the raised surface.
- Bangers is wider and slanted where Anton was narrow: re-check `--display-size`, letter spacing and the `skew` on `h1` so the title fits one line at 375px.

**Tests:** the theme test's font assertions name `bangers.woff2` and `NOTICE` names Bangers; `anton.woff2` is gone and nothing references it (`grep` in the test); every UI test passes unedited. Manual check for the product owner: say whether Bangers is right in the deployed page; Bowlby One and Dela Gothic One are the fallbacks tried in the mockup.

### - [ ] Task 37: Target card and plan card

**Visible result:** the target persona is a card with its name large and its ten resistances as an even strip across the full width. The plan opens with a red header stating fusions and cost, and each step's checkbox sits on the same line as its text.

**Files:** modify `src/index.css`; modify `src/ui/PlanList.tsx`, `src/ui/PlanSteps.tsx`, `src/ui/ResistChart.tsx`, `src/ui/PersonaSummary.tsx` only where a wrapper or class name is needed.

**Behaviour:**
- **Resistance strip:** `ResistChart` cells are a grid of ten equal columns spanning the card (two rows of five under 40rem, as today); label above value; neutral cells muted; a cell changed by the moveset keeps its marker and gets `--color-inherit-surface`. The "was Weak — Absorb Nuke" note sits directly under the strip, full width.
- **Target card:** persona name in the display face at the largest heading size; arcana, base level and inheritance type on one muted line; the persona picker's Browse reads as the card's action. No data change.
- **Plan header:** the selected plan's `N fusions · about ¥X` is a block on `--color-accent` with `--color-on-accent` text at the top of the plan column; plan tabs sit above it unchanged.
- **Steps:** checkbox 1.25rem, in a flex row with the step text, aligned to the first text line; the visible `1.` numbering stays (list marker or counter) and the label keeps the 44px hit area through padding. A ticked step is still struck through.
- **You need:** persona links keep `↗` and their accessible text; entries are one per line with no bullet indent beyond the card padding.

**Tests:** every existing `PlanList`, `PlanSteps`, `PlanSummary`, `ResistChart`/`PersonaSummary` test passes unedited (class names may be added, structure asserted by tests is not changed); the accent/on-accent pair is in the contrast test for both schemes. Manual check: at 1280 the strip's ten cells are equal width and the plan header is visible without scrolling; at 375 the strip is two rows of five and nothing overflows.

---

## Order and dependencies

33 first (it creates the width 34 needs), then 34, 35, 36, 37. 35 and 36 touch only the stylesheet and do not depend on each other; 37 assumes 35's tags and 36's headings.

## Open items for the product owner (none blocks implementation)

1. Whether the bottom solve bar should disappear at wide widths now that the plan is always in view. Left unchanged here.
2. Whether Settings should become a header button opening a dialog, as drawn in the mockup. Left as the existing collapsed panel here.
3. Whether Bangers is the right face once deployed (Task 36 manual check).
