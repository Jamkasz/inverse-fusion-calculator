# Inverse Fusion Calculator — UX and UI Plan (Tasks 20–32)

> **For agentic workers:** implement one task at a time, in order. Before a task, read "Product Definition", "Game Rules (additions)", "Global Constraints", "Shared Types", "How the tasks are sliced" and the task itself. `PLAN.md` (Tasks 1–19) remains the source of truth for everything this document does not change; read its "Game Rules" and "Global Constraints" too. Every task follows the same cycle — write the listed failing tests, run them and see them fail, implement, run and see them pass, commit. Tick the checkbox when done. Every task is a vertical slice: it must leave the deployed app working end to end and deliver the task's "Visible result".

**Goal:** make the planner self-contained and pleasant to use: the visitor can browse every persona, skill and trait without leaving the page, sees what the finished persona resists, gets a plan that is easy to follow next to the console, and the app has a visual identity.

**Architecture:** unchanged. Fully client-side; the engine stays pure. This plan adds one generated data field (resistances), one small pure engine module (`affinity.ts`), one shared picker component used by every name input, and a CSS token layer. The solver is not touched.

**Tech stack:** unchanged — TypeScript (strict), Vite, React, Vitest. No new runtime dependencies.

**Spec:** this document. It comes from a UX review of the deployed app (2026-11-29) merged with the product owner's own list.

**Task map (13 numbered slices plus Task 28b):**

| Phase | Tasks (each one ends with a working, deployed app) |
|---|---|
| 6 — Settings and finding a persona | 20 Settings out of the way · 21 Forgiving persona search · 22 Persona browser |
| 7 — Skill and trait library | 23 Skill library · 24 Trait library |
| 8 — The persona card | 25 Resistances of the target · 26 Resistances of the build |
| 9 — Building and reading the plan | 27 Compact moveset · 28 Solve without scrolling · 28b Form breathing room · 29 A plan you can follow |
| 10 — Identity and reach | 30 Visual identity · 31 Phone layout · 32 Copy link and link previews |

---

## Review findings this plan answers

Each finding names the task that fixes it. Line references are to the code at commit `e4b7338` (task 19).

| # | Finding | Task |
|---|---|---|
| F1 | Thirteen DLC checkboxes sit above the Persona field and push it below the fold at 1024×768; there is no tick-all | 20 |
| F2 | Depth, treasure demons and player level do not say what they change | 20 |
| F3 | Typing `sat` shows "No such persona": the prefix check is a case-sensitive `startsWith` and selection needs the exact full name (`TargetPicker.tsx:22-25`) | 21 |
| F4 | The visitor must know every persona by name | 21, 22 |
| F5 | The visitor must know every skill by name; the datalist shows no element or effect | 23 |
| F6 | The trait select is 59 alphabetical options with no description until one is chosen | 24 |
| F7 | The persona card shows only arcana and base level; resistances and inheritance type are missing | 25, 26 |
| F8 | Eight skill cards of about 110px each sit between the top of the form and Solve | 27, 28 |
| F9 | The source select is a flat list; "no route" entries look selectable | 27 |
| F10 | Any edit clears the plan; the visitor scrolls down and presses Solve again | 28 |
| F11 | The plan is shown twice (steps and tree); "Obtain X." repeats once per partner | 29 |
| F12 | Costs are unformatted and inconsistent: `~¥682901` (`PlanList.tsx:15`) and `Approx. cost 450205` (`RecipeList.tsx:59`) | 29 |
| F13 | Persona links in the plan leave the app in the same tab (`PlanSteps.tsx:11`) | 29 |
| F14 | No visual identity; every chip is the same grey | 30 |
| F15 | `index.css` has no layout breakpoints; Remove is 30px tall and checkboxes 13px | 31 |
| F16 | No Copy link button; the hash is about 1.2k characters of percent-encoded JSON | 32 |
| F17 | No favicon, description or Open Graph tags, so shared links preview blank | 32 |

---

## Product Definition

**Changes to inputs**
1. **Settings** are collapsed by default behind a one-line summary. The DLC list has "Tick all" and "Untick all". Each setting has one line of help.
2. **Every name input is a search box with a Browse button.** This covers the target persona, each skill, the trait, the "already has it" persona and the two Fusion check personas. Typing matches any part of the name, ignoring case and accents. Browse opens a library:
   - **Personas** grouped by arcana and sorted by level, with a filter "learns skill …".
   - **Skills** grouped by element (passives in sub-groups), each with cost, effect and whether this target can have it and how.
   - **Traits** with effect, the personas that own each one and how far the nearest is from the target.
3. **The moveset** is one compact block per skill; each row is marked by where the skill comes from (innate, inherited, card, already owned).

**Changes to output**
1. **Persona card:** arcana, base level, inheritance type and a ten-element resistance chart. The chart reflects the moveset: a `Repel Elec` row turns the Electric cell to Repel, and changed cells are marked.
2. **Solving:** the plan refreshes on its own after an edit; the previous plan stays visible, dimmed, until the new one arrives. Solve, its status and the inherited counter stay on screen while scrolling.
3. **Plan:** a summary of the finished persona, a "You need" list of starting personas, checkable steps, and the tree folded away. Costs are formatted the same way everywhere.
4. **Sharing:** a Copy link button and a shorter link; old links keep working.

**Out of scope** (do not build): stats, saved or named builds, accounts, a persona detail page, persisting ticked steps across reloads, explaining how to acquire starting personas, ailment resistances (`Null Fear` and the like change no chart cell), animation beyond hover and focus transitions, a manual theme switch (the app keeps following the system setting), any game artwork, logo or font.

---

## Game Rules (additions)

Same markers as `PLAN.md`: **[REF]** taken verbatim from the reference, **[CONFIRMED]**, **[CONSERVATIVE]**, **[OPEN]**.

**Resistances**
- **[REF]** Every persona has `elems`, ten codes in the order `physical, gun, fire, ice, electric, wind, psychic, nuclear, bless, curse` (`vendor/reference/src/DataUtil.ts`, `addElementProperties`). Codes: `wk` weak, `-` neutral, `rs` resist, `nu` null, `rp` repel, `ab` absorb. The reference ranks them `wk 0, - 1, rs 2, nu 3, rp 4, ab 5`.
- **[REF]** 36 skills change a cell: `Resist|Null|Repel|Absorb` × `Phys, Fire, Ice, Elec, Wind, Psy, Nuke, Bless, Curse` (verified in `game-data.json`; there is no Gun variant). They are identified by exact name, not by parsing `effect`.
- **[REF]** No trait changes a cell (checked: the five traits whose effect mentions weakness or nullifying — `Crisis Control`, `Immunity`, `Relentless`, `Veil of Midnight`, `Veil of Sunrise` — alter damage or ailments, not the chart).
- **[CONSERVATIVE]** When a skill and the persona's own value disagree, the higher rank is shown. A skill therefore covers a weakness, and never lowers a stronger natural value. See "Open Items" 1.
- Skill names use `Elec`, `Psy`, `Nuke`; the inheritance chart uses `electric`, `psy`, `nuclear`; `elems` uses `electric`, `psychic`, `nuclear`. One mapping table, in `src/engine/affinity.ts`, owns all three spellings.

**Skill categories (presentation only, no rule)**
- Skill elements in the data: `phys, gun, fire, ice, electric, wind, psy, nuclear, bless, curse, almighty, ailment, healing, support, passive` (15). The 188 passives are split by name pattern into: *Affinity* (the 36 above), *Ailment guard* (`Resist|Null` + an ailment name), *Evasion* (`Dodge|Evade` …), *Boost* (… `Boost|Amp`), *Other*. Every passive belongs to exactly one group.

---

## Global Constraints

Everything in `PLAN.md` "Global Constraints" still applies. In addition:

- No new runtime dependencies. Dialogs are the native `<dialog>` element; search inputs follow the WAI-ARIA combobox pattern, hand-written once.
- **One** picker component (`src/ui/Picker.tsx`) and **one** library dialog (`src/ui/Library.tsx`) serve personas, skills and traits. Do not write a second of either.
- `src/engine/affinity.ts` is pure, like the rest of `src/engine`.
- Colours, spacing and fonts are CSS custom properties defined once in `src/index.css` (from Task 30); no colour literal appears outside the token block after that task.
- Text contrast is at least 4.5:1 in both light and dark; every interactive control has a visible focus ring; nothing depends on colour alone (resistance cells and origin badges carry text).
- The restyle is *inspired by* the game's look (red, black and white, slanted shapes, heavy condensed headings). It uses no asset, logo, typeface or screenshot from the game. Any font added is open-licensed, self-hosted under `public/fonts/` with its licence file, and credited in `NOTICE`.
- An existing test that asserts a *mechanism* this plan replaces (for example the presence of a `<datalist>`) is rewritten for the new mechanism. An assertion about *behaviour* (what the visitor can select, what `onChange` receives, what a message says) is never deleted or weakened.
- Commit after every task with message `task N: <title>`.

## File Structure (additions)

```
tools/build-data.mjs           # Task 25: also emits Persona.resists
src/
  data/types.ts                # Task 25: Affinity, Persona.resists
  data/format.ts               # Task 29: formatYen
  engine/affinity.ts           # Tasks 25–26: element table, effectiveResists
  ui/search.ts                 # Task 21: normalise, matchNames
  ui/Picker.tsx                # Task 21: search input with suggestions (+ Browse from Task 22)
  ui/Library.tsx               # Task 22: the dialog shell (groups, search, rows)
  ui/PersonaLibrary.tsx        # Task 22
  ui/SkillLibrary.tsx          # Task 23
  ui/skillCategories.ts        # Task 23
  ui/TraitLibrary.tsx          # Task 24
  ui/ResistChart.tsx           # Task 25
  ui/SolveBar.tsx              # Task 28
  ui/PlanSummary.tsx           # Task 29
  ui/CopyLink.tsx              # Task 32
public/fonts/                  # Task 30
public/favicon.svg, og.png     # Task 32
```

## Shared Types (defined in the task named)

```ts
// src/data/types.ts (Task 25)
type Affinity = 'wk' | '-' | 'rs' | 'nu' | 'rp' | 'ab';
type Persona = { /* existing fields */ resists: Affinity[] };   // length 10, reference order

// src/engine/affinity.ts (Task 25; effectiveResists in Task 26)
const ELEMENTS: { key: string; label: string; skillWord: string | null }[];
   // 10 entries in reference order; skillWord is 'Phys' | 'Fire' | … | null for gun
const AFFINITY_RANK: Record<Affinity, number>;                  // wk 0, - 1, rs 2, nu 3, rp 4, ab 5
type ResistCell = { element: string; value: Affinity; from: string | null };  // from = skill that set it
effectiveResists(persona: Persona, skillNames: string[]): ResistCell[];

// src/ui/search.ts (Task 21)
normalise(text: string): string;                                // lower case, accents stripped, trimmed
matchNames<T extends { name: string }>(items: T[], query: string, limit?: number): T[];
   // names starting with the query first, then names containing it; original order within each

// src/ui/Picker.tsx (Task 21; onBrowse from Task 22)
type PickerItem = { name: string; detail?: string; disabled?: boolean };
type PickerProps = { label: string; items: PickerItem[]; value: string;
  onChange: (text: string) => void;       // every keystroke, as today
  onPick: (name: string) => void;         // a suggestion or library row was chosen
  onBrowse?: () => void; placeholder?: string; emptyText?: string };

// src/ui/skillCategories.ts (Task 23)
type SkillGroup = { id: string; label: string; skills: Skill[] };
groupSkills(skills: Skill[]): SkillGroup[];
type Availability = 'innate' | 'card' | 'inherit' | 'owned-only' | 'blocked';
availability(data, target: string, skill: string): { kind: Availability; reason: string | null };
```

---

## How the tasks are sliced

Every task is a **vertical slice**: when it is finished, the deployed web app works end to end and shows something new to the visitor. No task builds a component that nothing uses yet: `Picker` arrives with the target field that uses it (Task 21), `Library` with the persona browser (Task 22), the resistance data with the chart that shows it (Task 25), the tokens with the restyle that needs them (Task 30).

Rules for every task:
- Finish with `npm test` and `npm run build` green, and state in the task report what a visitor to the site can now do ("Visible result").
- UI tests use Vitest + `@testing-library/react` + `jsdom`, as before. If `jsdom` lacks `HTMLDialogElement.showModal`, stub `showModal` and `close` once in `tests/setup.ts`.
- Every new control is reachable and usable from the keyboard, and the task's tests include one keyboard path.
- Tasks 20–29 keep the current plain look; do not restyle ahead of Task 30. Give new elements class names and minimal layout only.
- `tests/golden.test.ts` and every solver test stay green and unedited throughout; this plan gives no reason to touch them.

---

## Phase 6 — Settings and finding a persona

### - [x] Task 20: Settings out of the way, with tick-all and help

**Visible result:** the page opens with the Persona field in view. Settings is a single collapsed line ("Settings — No DLC · depth 4 · any level") that expands to the panel, which now has "Tick all" / "Untick all" for DLC and a line of help under each option.

**Files:** modify `src/ui/Settings.tsx`, `src/index.css`, `tests/ui/Settings.test.tsx`.

**Behaviour:**
- The panel is a native `<details>` with the heading in its `<summary>`, closed by default. Open or closed is remembered in `localStorage` under its own key (not inside `Settings`, so shared links are unaffected); when storage is unavailable it is simply closed.
- Summary text: `No DLC` / `N of 13 DLC` / `All DLC`, then `depth N`, then `any level` or `Lv N`, then `treasure demons` only when allowed.
- "Tick all" sets `ownedDlc` to every name in `dlcGroups`; "Untick all" sets it to `[]`. Each is disabled when it would change nothing.
- Help lines: depth — "The most fusions in a row a plan may use. Higher finds more builds and takes longer."; treasure demons — "Off by default: their results depend on the other persona's current level, which the planner cannot see."; player level — "Leave empty to ignore. When set, no plan fuses a persona above this level."

**Tests:** the panel is closed on first render and the Persona field is usable without expanding it; "Tick all" yields all 25 DLC names and makes every group checkbox checked; "Untick all" yields `[]`; each button is disabled in its no-op state; the summary reads `No DLC · depth 4 · any level` for `DEFAULT_SETTINGS` and `3 of 13 DLC · depth 5 · Lv 40 · treasure demons` for a matching fixture; each help line is associated with its control through `aria-describedby`.

### - [x] Task 21: Find a persona without knowing its exact name

**Visible result:** typing `sat` or `ARSENE` in any persona field lists matching personas with arcana and level; arrow keys and Enter choose one. "No such persona" appears only when nothing matches.

**Files:** create `src/ui/search.ts`, `src/ui/Picker.tsx`, `tests/search.test.ts`, `tests/ui/Picker.test.tsx`; modify `src/ui/TargetPicker.tsx`, `src/ui/FusionCheck.tsx`, `src/ui/SkillRow.tsx` (the "already has it" persona input only), `src/index.css`, the tests of those three components.

**Produces:** `normalise`, `matchNames`, `Picker` (see Shared Types). `Picker` renders a labelled `<input role="combobox">` and, while it has focus and text, a `listbox` of at most 8 suggestions, each showing `name` and `detail`.

**Behaviour:**
- Matching ignores case and accents (`arsene` finds `Arsène`); names that start with the query come before names that contain it.
- Arrow keys move the active suggestion, Enter picks it (the first one if none is active), Escape closes the list, a click picks. Picking fills the input with the exact name.
- Typing the exact name still selects it without picking, as today, now ignoring case and accents.
- For personas `detail` is `Arcana · Lv N`.
- The three persona inputs listed above switch from `<datalist>` to `Picker`. Skill and trait inputs are not touched in this task.

**Tests:**
- `normalise('  Arsène ') === 'arsene'`; `matchNames` puts `Satan` and `Satanael` before `Isis` for `sa`; an empty query returns `[]`; `limit` is honoured.
- typing `sat` in the target field lists `Satan` and shows no error; typing `zzz` shows "No such persona"; ArrowDown then Enter selects the first suggestion and `onSelect` receives that persona; typing `agathion` in lower case selects `Agathion`; Escape closes the list and keeps the text.
- the combobox exposes `aria-expanded`, `aria-controls` and `aria-activedescendant` correctly through one open–move–pick sequence.
- Fusion check still resolves Barong + Rangda to Shiva when both are picked from suggestions.

### - [x] Task 22: Browse personas by arcana

**Visible result:** a "Browse" button beside every persona field opens a library of all personas grouped by arcana, each with level and inheritance type, searchable, and filterable to "learns skill …". Choosing one fills the field.

**Files:** create `src/ui/Library.tsx`, `src/ui/PersonaLibrary.tsx`, `tests/ui/PersonaLibrary.test.tsx`; modify `src/ui/Picker.tsx`, `src/ui/TargetPicker.tsx`, `src/ui/FusionCheck.tsx`, `src/ui/SkillRow.tsx`, `src/index.css`.

**Produces:** `Library` — a `<dialog>` shell with a title, a search input, a list of group names on one side (a `<select>` when narrow, Task 31), and the rows of the chosen group. Props: `groups: {id, label, count}[]`, the active group, the search text, the rows to render (as children) and `onClose`. With search text, rows from every group are shown under their group headings. `PersonaLibrary` supplies the persona groups and rows; it uses `personasByArcana` from `src/data/load.ts`.

**Behaviour:**
- Groups are the arcana in the order they first appear in the data, each with its count; an "All" group comes first.
- A row shows name, `Lv N`, `Inherits: <type>`, and tags `DLC`, `Advanced fusion`, `Treasure demon` where they apply. Unowned DLC personas are not listed (they are not in the filtered data).
- "Learns skill" is a `Picker` over skill names inside the dialog; when set, only personas that natively learn it are shown, each with the learn level (`base` or `Lv N`).
- Choosing a row calls `onPick` and closes the dialog; Escape and the close button close it without change; focus returns to the Browse button.
- In `SkillRow`'s "already has it" input the library opens without the skill filter.

**Tests:** the dialog lists 207 personas across the arcana groups with no DLC owned, and every group count equals the number of rows shown for it; searching `jack` shows exactly the personas `matchNames` returns for `jack` over the filtered data, each under its arcana heading; setting "learns skill" to `Zio` shows only personas whose `skills.Zio` is defined, with `Agathion` labelled `Lv 7`; choosing a row selects that persona as target and closes the dialog; Escape closes it and leaves the target unchanged; focus returns to Browse.

---

## Phase 7 — Skill and trait library

### - [x] Task 23: Browse and search skills

**Visible result:** each skill field searches by any part of the name and shows element, cost and effect in its suggestions. Its Browse button opens the skill library: element groups, effect text, and for the current target a tag saying how it can have the skill — or why it cannot.

**Files:** create `src/ui/skillCategories.ts`, `src/ui/SkillLibrary.tsx`, `tests/skillCategories.test.ts`, `tests/ui/SkillLibrary.test.tsx`; modify `src/ui/SkillRow.tsx`, `src/ui/BuildForm.tsx` (remove the shared skill `<datalist>`), `src/index.css`, `tests/ui/BuildForm.test.tsx`.

**Produces:** `groupSkills`, `availability` (see Shared Types).
- `groupSkills` returns the 14 non-passive elements in the order of "Game Rules (additions)", then the five passive sub-groups. Skills keep their data order inside a group.
- `availability` is derived only from existing engine functions: `innate` if the target learns it; else `card` if `sourceOptions` offers a card; else `inherit` if `sourceOptions` offers a persona; else `owned-only` if `canInherit` is true and the skill is not unique (only the "already has it" source can supply it); else `blocked` with `sourceUnavailableReason` as `reason`. When several apply the first in that order is reported and the row lists the others as secondary tags.

**Behaviour:**
- The set of skills offered is exactly today's (`datalistOptions` in `BuildForm.tsx`: every non-unique skill plus the target's own).
- Suggestion `detail`: `Element · cost` (`formatCost`, omitted for passives). The library row adds the `effect` text verbatim and the availability tag: `Innate (Lv 89)`, `Skill card`, `Inherit — nearest source 2 fusions` (the minimum of `reachFor` over its persona sources), `Only from a persona you own`, or the blocked reason.
- Blocked skills are listed, dimmed, and cannot be chosen. Skills already in the moveset are marked "In moveset" and cannot be chosen again.
- Choosing a skill behaves exactly like typing its name today (`handleSkillChange`, including the default source).
- "Add skill" opens the library directly for the new row.

**Tests:**
- every skill belongs to exactly one group; group sizes sum to the number of skills; the Affinity group has exactly the 36 names of "Game Rules (additions)"; no group is empty.
- `availability` returns `innate` for `Yoshitsune` + `Hassou Tobi`; `blocked` with the unique-skill reason for `Agathion` + `Hassou Tobi`; `card` for a skill the target cannot inherit but that has a card (same example as Task 7's test); `inherit` for the `DIRECT` fixture.
- UI: typing `mast` suggests `Arms Master`; the library's Electric group lists `Zio` with its effect text exactly as in `game-data.json`; a blocked skill's row is disabled and shows its reason; choosing `Arms Master` for a `Yoshitsune` row yields the same `Build` in `onChange` as typing it did before this task; a skill already in another row cannot be chosen; "Add skill" opens the library and choosing fills the new row.

### - [x] Task 24: Browse traits

**Visible result:** the trait field becomes a search box with a library: every trait with its effect, the personas that own it, and how many fusions the nearest owner is from the target.

**Files:** create `src/ui/TraitLibrary.tsx`, `tests/ui/TraitLibrary.test.tsx`; modify `src/ui/TraitPicker.tsx`, `src/index.css`, `tests/ui/TraitPicker.test.tsx`.

**Behaviour:**
- The first entry is always "Keep own (<trait>)", with the own trait's effect.
- The traits offered are exactly those `TraitPicker` offers today. A row shows the effect verbatim and its owners sorted by `traitReach` distance to the target, nearest first (`Futsunushi · 1 fusion`), unreachable ones last as `· no route`.
- Choosing a trait selects its nearest reachable owner as the source; the existing source select beside the field still lets the visitor change it. A trait with no reachable owner can be chosen and shows the existing validation message.
- There is one group ("All traits"); the library's group list is hidden when there is only one.

**Tests:** the entry count equals the number of options the old select offered for the same target; choosing a trait yields `{name, from}` with `from` the nearest owner by `traitReach`; "Keep own" yields `null`; searching `blood` narrows to the Bloodline traits; a trait whose owners are all unreachable is labelled `no route`; every existing `TraitPicker` behaviour test passes with the new control.

---

## Phase 8 — The persona card

### - [x] Task 25: See what the target resists

**Visible result:** the persona card shows arcana, base level, inheritance type and a ten-cell chart (Phys, Gun, Fire, Ice, Elec, Wind, Psy, Nuke, Bless, Curse) with Weak, Resist, Null, Repel or Absorb in each non-neutral cell.

**Files:** modify `tools/build-data.mjs`, `src/data/game-data.json` (regenerated, committed), `src/data/types.ts`, `src/ui/PersonaSummary.tsx`, `src/index.css`, `tests/data.test.ts`, `tests/ui/PersonaSummary.test.tsx`; create `src/engine/affinity.ts`, `src/ui/ResistChart.tsx`, `tests/affinity.test.ts`.

**Produces:** `Affinity`, `Persona.resists`, `ELEMENTS`, `AFFINITY_RANK` (see Shared Types). `ResistChart` takes `cells: ResistCell[]`; in this task the card passes the persona's own values with `from: null`.

**Approach:** `build-data.mjs` copies `elems` to `resists` and fails loudly if a persona has no `elems`, a length other than 10, or a code outside the six. Run `node tools/build-data.mjs` against the already-vendored files (no re-fetch; the pin does not change). `ResistChart` is a `<table>` with element names as column headers; each cell holds the word, never colour alone; neutral cells show `—` with the accessible name "Neutral". Also fix the stray separator in the meta line (`Tower ·   Base level 87`).

**Tests:**
- every persona has `resists` of length 10 with only valid codes; `ELEMENTS` has 10 entries and only `gun` has `skillWord: null`.
- three personas' `resists` equal their `elems` in `vendor/reference/data/PersonaDataRoyal.js`, read by the test (first, last, and `Yoshitsune`).
- UI: `Yoshitsune`'s card shows its inheritance type and a chart whose cells match its data; a persona with a weakness shows the word "Weak" in that column; a rare persona (no `inherits`) shows `Almighty` (`RARE_INHERIT_TYPE`).
- `tests/golden.test.ts` passes unchanged after regenerating the data.

### - [x] Task 26: See what the finished build resists

**Visible result:** putting `Repel Elec` in the moveset turns the Electric cell to "Repel" and marks it as changed, with the skill named; removing the skill restores the natural value.

**Files:** modify `src/engine/affinity.ts`, `src/ui/App.tsx`, `src/ui/PersonaSummary.tsx`, `src/ui/ResistChart.tsx`, `src/index.css`; extend `tests/affinity.test.ts`, `tests/ui/PersonaSummary.test.tsx`.

**Produces:** `effectiveResists(persona, skillNames)` (see Shared Types). For each element with a `skillWord`, the candidates are the persona's own value and one value per moveset skill named `<Resist|Null|Repel|Absorb> <skillWord>`; the highest `AFFINITY_RANK` wins. `from` is the winning skill's name, or `null` when the persona's own value wins or ties.

**Behaviour:** `App` passes the current build's skill names to the card (it already holds `build`). A changed cell shows the new word, a "changed" mark that is not colour alone, and "was Weak — Repel Elec" as its title and accessible description. The chart uses every row of the moveset regardless of source, since it describes the finished persona.

**Tests:**
- no skills → the persona's own values, all `from: null`.
- a persona weak to Electric with `Repel Elec` → `{value: 'rp', from: 'Repel Elec'}`.
- a persona that naturally absorbs an element with `Resist <that element>` → still `ab`, `from: null`.
- two skills on one element (`Resist Fire`, `Null Fire`) → `nu` from `Null Fire`.
- `Null Fear` and `Dodge Elec` change nothing; the Gun cell never has a `from`.
- every one of the 36 affinity skills changes exactly one cell on a persona neutral to everything.
- UI: adding `Repel Elec` to a row updates the Electric cell and its description; removing the row restores it.

---

## Phase 9 — Building and reading the plan

### - [x] Task 27: A moveset that fits on one screen

**Visible result:** each skill is one compact block — name, element, cost and source on one line, effect beneath in small text — with a badge for where it comes from. The source select is grouped, unreachable sources cannot be chosen, and a "Reset moveset" button restores the persona's own skills.

**Files:** modify `src/ui/SkillRow.tsx`, `src/ui/BuildForm.tsx`, `src/index.css`, `tests/ui/BuildForm.test.tsx`.

**Behaviour:**
- Row layout: `[skill Picker] [element] [cost] [source select] [remove ×]` on one line at 46rem; the effect on a second line; card sources, notes and errors below as today. The cost chip is omitted for passives instead of showing `-`. Remove is an icon button with the accessible name it has today.
- Origin badge and row marker: `Innate`, `Inherited`, `Card`, `Owned` — from `row.source.kind` (`persona` → Inherited, `held` → Owned). Text plus a class per kind.
- Source select uses `<optgroup>`: "This persona" (Innate, Skill card), "Inherit from" (persona sources, nearest first), "Already owned" (the `held` option, relabelled "A persona I own has it…"). Options with no route are `disabled`.
- The inherited counter moves into the moveset heading ("Moveset — Inherited 1 of 5") and keeps its test id and live region.
- "Reset moveset" restores the prefilled rows and the own trait, after a native `confirm` only when the moveset differs from the prefilled one.

**Tests:** every existing `BuildForm` behaviour test passes; a row whose source is a persona has the `Inherited` badge and one set to card has `Card`; a passive row renders no cost chip; a `no route` option is disabled and reachable ones are not; the option groups have the three labels; Reset restores the Agathion prefill after an edit and is a no-op without a prompt when nothing changed; the counter still reads `Inherited: 1 of C` to assistive technology.

### - [x] Task 28: Solve without scrolling or re-pressing

**Visible result:** a bar that stays at the bottom of the window shows the inherited count, the solve status and the Solve/Cancel button. After an edit the plan refreshes by itself; the old plan stays visible, dimmed and labelled "Updating…", until the new one replaces it.

**Files:** create `src/ui/SolveBar.tsx`, `tests/ui/SolveBar.test.tsx`; modify `src/ui/App.tsx`, `src/ui/useSolver.ts`, `src/ui/PlanList.tsx`, `src/index.css`; extend the `useSolver` tests.

**Behaviour:**
- `useSolver` keeps the last `plans` and `failure` when the build changes, exposes `stale: boolean`, and clears them only when the target changes. It still terminates a running worker on any change.
- Auto-solve: 400 ms after the last change to the build or settings, if `validateBuild` returns no errors, `solve()` runs. It never runs for an invalid build; the bar then says "Fix the highlighted rows to solve" and the stale plan stays dimmed. The existing once-only auto-solve for shared links is replaced by this.
- The bar is `position: sticky; bottom: 0` inside `main`. It contains: `Inherited K of C`, the status (`Solving…`, `Updating…`, `N plans`, `No plan`, or the validation hint), and one button that is Solve when idle and Cancel when running. Cancel stops the run and leaves the stale plan as it is; the next edit re-arms auto-solve.
- When a solve finishes, the status is announced through one `aria-live="polite"` region. Focus is not moved and the page is not scrolled.
- A timeout or error is shown in the bar and in the plan area, as today.

**Tests (hook, mocked worker and fake timers):** a build change keeps the previous plans and sets `stale`; a target change clears them; a valid edit triggers exactly one solve after 400 ms and two quick edits trigger one; an invalid build triggers none; cancel returns to idle without clearing plans; a restored shared link solves once. **Tests (UI):** the bar shows the count and the right status in each state; the button's name is Solve when idle and Cancel when running; the stale plan area has `aria-busy="true"`.

### - [x] Task 28b: Give the form room to breathe

**Visible result:** each skill reads as two tidy lines — origin, name, Browse and remove on the first; level, element, cost and source on the second — with no clipped names or two-line buttons. The trait field and its Browse button sit together, the solve bar reads as a raised toolbar instead of cutting through the form, and the form has consistent breathing room at 1024px and wider.

**Why:** Task 27's one-line row cannot fit the origin badge, picker, Browse, level, element, cost, source select and remove at 46rem. The `flex-wrap: nowrap` breakpoint collapsed the picker — a jsdom-invisible defect found in real 1280/1024 screenshots. Tasks 29–31 change the plan area, the colours and the phone layout; none of them fixes this row.

**Files:** modify `src/ui/SkillRow.tsx`, `src/index.css`, `tests/ui/BuildForm.test.tsx` (and `tests/ui/TraitPicker.test.tsx` only if a visible-text assertion changes).

**Behaviour:**
- **Skill row** is a two-line block. `.skill-heading-main` holds the origin badge, the skill `Picker`, the Browse button and the remove button; `.skill-heading-meta` holds the learn-level, element and cost chips and the source select. The picker container is capped at the input's 24rem max and never shrinks below a usable width; its label never splits. Browse's visible text is `Browse` with the accessible name `Browse skills`; remove is pushed to the far right; an empty row renders only the main line.
- Remove the `@media (min-width: 46rem) { .skill-heading { flex-wrap: nowrap } }` rule (and its base flex rule) — the row must never force every control onto one line.
- **Trait row:** the picker container is capped at its input's 24rem max so `Browse traits` sits beside the field instead of at the far edge. No wording change.
- **Solve bar:** an opaque surface distinct from the page in both colour schemes (top border plus shadow); content can scroll clear of it. No identity colours.
- **Rhythm:** slightly larger skill-list gap and row padding; no section-hierarchy changes.
- Keep every existing test id (`skill-row`, `origin-badge`, `skill-level`, `skill-element`, `skill-cost`, `skill-source`) and every accessible name except the shortened visible Browse text. No behaviour, validation, engine or data change.

**Tests:** every existing `BuildForm` and `TraitPicker` test passes (rewrite only a query that asserts the Browse button's visible *text*, never its behaviour); the Browse button exposes the name `Browse skills` and still opens the library and fills the row; element, cost and source controls stay inside the row after the restructure. jsdom cannot prove layout, so the task report includes a manual check: local preview at 1280×900 and 1024×768 with the Kohryu build — no clipped skill name, no two-line Browse, trait field and Browse adjacent, bar reads as a separate surface. Phone layout stays Task 31.

### - [x] Task 29: A plan you can follow next to the console

**Visible result:** the plan opens with a card of the finished persona (its skills by origin, its trait, its resistances), then a "You need" list of starting personas, then numbered steps that can be ticked off. The fusion tree is folded under "Show as a tree". Costs read `¥682,901` everywhere, and persona links open in a new tab.

**Files:** create `src/data/format.ts`, `src/ui/PlanSummary.tsx`, `tests/format.test.ts`, `tests/ui/PlanSummary.test.tsx`; modify `src/ui/PlanList.tsx`, `src/ui/PlanSteps.tsx`, `src/ui/PlanTree.tsx`, `src/ui/RecipeList.tsx`, `src/index.css`, and those components' tests.

**Produces:** `formatYen(amount: number): string` → `¥682,901` (fixed `en-US` grouping so tests do not depend on the machine's locale).

**Behaviour:**
- **Summary card** (`PlanSummary`): target name; each build skill with its origin badge (Task 27's); the trait and whose it was; the `ResistChart` from `effectiveResists`; `N fusions · about ¥X`.
- **You need:** the `obtain` steps of `toSteps`, pulled out of the numbered list into one checklist. Entries keep today's wording rules: `Ongyo-Ki at Lv 91 — knows Arms Master`, `Your X that already has S`, plain partners by name only. Plain partners are listed after sources.
- **Steps:** the remaining `fuse`, `card` and `level` steps, numbered from 1, each with a checkbox. A ticked step is struck through. Ticks are component state: they reset when the selected plan changes and are not saved (out of scope).
- **Tree:** `PlanTree` unchanged, inside a closed `<details>` labelled "Show as a tree".
- **Costs:** tab label `2 fusions · about ¥682,901`; recipe rows `about ¥450,205`. The `data-cost` attribute keeps the raw number.
- **Links:** persona links get `target="_blank" rel="noreferrer"` and the visible suffix `↗` with the accessible text "opens the reference calculator in a new tab".
- `toSteps` and the `Step` type do not change; the regrouping happens in the UI.

**Tests:** `formatYen(682901) === '¥682,901'`, `formatYen(0) === '¥0'`; the summary for a fixture plan lists every build skill with the right badge and the trait source; "You need" contains exactly the plan's `obtain` steps, sources first; the numbered list contains no `obtain` step and starts at 1; ticking a step marks it done and switching plan tabs clears the ticks; the tree is present but collapsed; tab and recipe costs use `formatYen`; every persona link has `target="_blank"` and `rel="noreferrer"`; the shortfall and disputed-type notes still render on their fuse step.

---

## Phase 10 — Identity and reach

### - [x] Task 30: Visual identity — Phantom-Thief-inspired accents

**Visible result:** the app has a look of its own: black, white and one strong red; a heavy slanted title; angled corners on panels and buttons; chips and resistance cells coloured by element; origin badges coloured by kind. Light and dark both work.

**Files:** modify `src/index.css` (rewritten around tokens), `index.html`, `NOTICE`; create `public/fonts/<font>.woff2`, `public/fonts/OFL.txt`; create `tests/ui/theme.test.ts`.

**Approach:**
- **Tokens first.** Define in one `:root` block, with dark values under `@media (prefers-color-scheme: dark)`: surface, raised surface, text, muted text, border, accent (red), accent text, focus ring, one colour per element (15) and per affinity (5), one per origin (4), radius, spacing steps, font stacks. Replace every literal in the file with a token. The file's repeated dark-mode `:focus-visible` blocks collapse into one rule; the file should get shorter, not longer.
- **Display face.** One open-licensed heavy condensed font (Anton, SIL OFL 1.1) for `h1`–`h3`, the plan tab labels and the solve button only; body text stays on the system stack. `font-display: swap`; preload in `index.html`.
- **Shapes.** Title on a red block slanted with `transform: skew`; panels and primary buttons with one clipped corner (`clip-path`); the selected plan tab as a red slanted tab; section headings in white-on-black bars. Keep text itself unskewed where it is longer than a few words.
- **Colour meaning.** Element chips and library group names use the element colours; resistance cells use the affinity colours (Weak in the accent red); origin badges use the origin colours. All keep their text.
- **Motion.** Hover and focus transitions only, disabled under `prefers-reduced-motion`.
- No component logic changes in this task. Class names may be added.

**Tests:** a script-level test parses `src/index.css` and asserts that no colour literal (`#…`, `rgb(`, `hsl(`) appears outside the two token blocks; every token defined in the light block is defined in the dark block; for each text/background token pair listed in the test, the contrast ratio is at least 4.5 in both schemes (compute it in the test from the token values); the font file and `OFL.txt` exist and `NOTICE` names the font. Every existing UI test passes unedited.

**Manual check for the product owner (list in the task report):** look at the deployed page in light and dark and say whether the amount of red and slant is right; this is taste and no test settles it.

### - [x] Task 31: Usable on a phone

**Visible result:** at 375px wide nothing overflows, every control is comfortable to tap, the library fills the screen, and the solve bar stays reachable.

**Files:** modify `src/index.css`, `src/ui/Library.tsx`; create `tests/ui/responsive.test.ts`.

**Behaviour:** one breakpoint at `40rem`. Below it: the skill row stacks as name / chips / source + remove; the resistance chart becomes two rows of five; the library is full-screen and its group list becomes a `<select>` above the rows; plan tabs scroll horizontally; the solve bar spans the width and respects `env(safe-area-inset-bottom)`. At every width: buttons, checkboxes (through their labels) and select boxes have a hit area of at least 44×44 CSS px.

**Tests:** jsdom does not lay out, so tests are limited to what it can prove: the CSS contains exactly one layout breakpoint and it is `40rem`; `index.html` keeps the viewport meta; the library renders a group `<select>` when given the narrow flag. The rest is the manual check below.

**Manual check for the product owner (list in the task report):** on a real phone or the browser's device mode at 375×812 — no horizontal scroll on the page; pick a persona through Browse; change a skill through the library; read the plan; tick a step.

### - [ ] Task 32: Copy link, shorter links and link previews

**Visible result:** a "Copy link" button that confirms "Copied"; links are roughly half as long; a link pasted into a chat shows the app's name, a description and an image; the tab has an icon.

**Files:** create `src/ui/CopyLink.tsx`, `public/favicon.svg`, `public/og.png`, `tests/ui/CopyLink.test.tsx`; modify `src/ui/urlState.ts`, `src/ui/App.tsx`, `index.html`, `README.md`, `tests/urlState.test.ts`.

**Behaviour:**
- **Format 2:** the hash is `2.` followed by base64url of the UTF-8 JSON, with defaults left out: `settings` keys equal to `DEFAULT_SETTINGS` are omitted, a skill with source `innate` is written as its bare name, `trait: null` is omitted. `g` stays. `decodeState` accepts format 2 and the existing percent-encoded format; `encodeState` writes only format 2. Unknown prefixes return `null`.
- **Copy link** sits in the solve bar; it writes `location.href` with `navigator.clipboard.writeText`, shows "Copied" for 2 s in a live region, and when the clipboard is unavailable selects the URL in a read-only field instead.
- **Metadata:** `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:type`, `theme-color`, and `<link rel="icon">`. The favicon and the 1200×630 image are original artwork in the Task 30 style (title on the red block); no game imagery.
- README's "Shareable links" section describes format 2 and states that older links still open.

**Tests:** every existing round-trip test passes against format 2 (including `Arsène`, `Queen's Necklace`, `Orpheus F`, a `held` source and an inherited trait); a hash produced by the old encoder, stored in the test as a literal, still decodes to the same state; the format 2 hash for the all-innate `Yoshitsune` build is under half the length of the old one; `2.garbage` and `3.anything` decode to `null`; a format 2 hash with `g: "p3r"` decodes to `null`; the button calls `clipboard.writeText` with the current URL and shows "Copied"; with no clipboard API the fallback field holds the URL; `index.html` contains the description, the four `og:` tags and the icon link.

---

## Review Focus

Conditions most likely to bite a real user; each is pinned by a test in the task named.

1. **A picker that selects the wrong thing.** Substring search must never auto-select on partial text; only an exact (case- and accent-insensitive) name or an explicit pick selects (Task 21).
2. **The library offers something the form then rejects.** Skill and trait libraries list exactly what the old controls offered, and `availability` is built only from `sourceOptions`, `canInherit` and `sourceUnavailableReason` (Tasks 23, 24).
3. **A resistance chart that promises more than the game gives.** The override rule is the cautious one and is flagged open; changed cells name the skill responsible so the visitor can check (Task 26, Open Item 1).
4. **Auto-solve fighting the visitor.** One debounced run per burst of edits, never on an invalid build, always cancellable, old plan kept (Task 28).
5. **Old shared links.** The previous format decodes forever; a stored literal proves it (Task 32).
6. **Restyle breaking legibility.** Contrast is computed from the tokens in a test for both schemes (Task 30).

## Product Decisions (settled)

- The visual direction is inspired by the game's red, black and white style and uses none of its assets, logos or fonts.
- One picker and one library serve personas, skills and traits.
- Settings are collapsed by default; the app still follows the system light/dark setting and has no theme switch.
- The plan re-solves automatically after edits; the Solve button remains for an explicit run.
- Ticked steps are not saved across reloads.
- Persona links keep pointing at the reference calculator and open in a new tab; there is no in-app persona page.
- Stats stay out; resistances and inheritance type are in.
- Phone layout is now in scope (it was "do not break" in `PLAN.md`).

## Open Items for the Product Owner (in-game checks; none blocks implementation)

1. When a persona has a natural affinity and a skill for the same element, which applies? Assumed: the stronger of the two (so `Resist Fire` on a persona that absorbs Fire changes nothing, and `Repel Elec` covers an Electric weakness).
2. Whether the amount of red and slant in Task 30 is right, after seeing it deployed.
3. Whether ticked plan steps should survive a reload (currently not).
