# Inverse Fusion Calculator

A static, client-side web app that plans a Persona 5 Royal fusion **backwards**.
Instead of asking "what do these two personas make?", you choose a target persona,
the skills it should have (each with a source) and optionally a trait, and the app
works out a step-by-step fusion plan that produces exactly that build. Everything
runs in the browser; there is no backend and no account.

Game data and the reference fusion algorithm are vendored from the open-source
[chinhodado/persona5_calculator](https://github.com/chinhodado/persona5_calculator)
project (Apache-2.0) at the pinned commit below, then converted into typed data at
build time. See [`NOTICE`](./NOTICE) for attribution.

**Pinned upstream commit:** `802422dad1f5b9eee441e594e738aceaeb9e5a85`

## What it does

- Pick any Persona 5 Royal target persona (DLC ones once enabled in settings).
- Describe the build: up to 8 skills, each with a source (innate, skill card,
  an inherited persona, or a persona you already own that holds it, e.g. via
  Network Fusion), plus an optional inherited trait.
- Read why there is no plan when a build is impossible, and get ranked,
  step-by-step fusion plans (fewest fusions, then lowest approximate cost) when
  one exists.
- Configure owned DLC, treasure-demon fusions, maximum fusion depth and an
  optional player level.
- Share the whole build as a link.

Everything runs in the browser; the solver runs in a Web Worker with a timeout,
so a heavy search can be cancelled without freezing the page.

## Shareable links

The current build **and** settings are encoded in the URL hash, for example:

```
https://<github-username>.github.io/inverse-fusion-calculator/#<encoded-state>
```

The hash is `2.` followed by the base64url encoding of UTF-8 JSON
(`{ "g": "p5r", "build": …, "settings": … }`). Defaults are left out: settings
equal to `DEFAULT_SETTINGS` are omitted, an innate skill is written as its bare
name, and a `null` trait is dropped. That roughly halves the link length compared
with the older format, and names with accents and punctuation such as `Arsène`,
`Queen's Necklace` and `Orpheus F` still round-trip safely. The `g` game key
keeps today's links valid if another game is added later.

Older percent-encoded links still open; the app rewrites them to format 2 when
it loads.

Opening a copied link:

- restores the target, moveset, sources, trait and settings, then
- solves automatically so the plan appears, and re-solves after edits.

A link's settings win over anything saved in `localStorage` on load; afterwards
normal persistence may overwrite the stored settings. Invalid, foreign or stale
links are ignored (the app starts empty) rather than crashing; if a link names a
persona that no longer exists, the app opens with no target selected.

## Development

Requires Node 22.13 or newer (CI uses Node 22).

```bash
npm install      # install dependencies
npm run dev      # start the Vite dev server
npm test         # run the Vitest suite once
npm run build    # type-check, then build the static site into dist/
npm run preview  # serve the production build locally
npm run fetch    # re-download the pinned reference files into vendor/reference/
npm run data     # re-fetch the reference files, then regenerate src/data/game-data.json
npm run golden   # regenerate tests/golden/fusions.json from the reference algorithm
npm run fixtures # regenerate tests/helpers/fixtures.ts solver examples
```

### Refreshing vendored data

All files under `vendor/reference/` except `PINNED_SHA` (written by the fetch
script) are unmodified copies of upstream files at the pinned commit. They are
committed to this repository so builds and tests are reproducible and offline.
To refresh them (for example after changing the pin):

```bash
npm run data
```

`npm run data` fetches the reference files and then rebuilds the typed
`src/data/game-data.json` from them.

After a data refresh, regenerate the derived test artefacts too: `npm run golden`
rebuilds the parity table in `tests/golden/fusions.json` from the reference
algorithm, and `npm run fixtures` refreshes the named solver examples in
`tests/helpers/fixtures.ts`. `npm run golden` is the definition of accuracy — if
`tests/golden.test.ts` fails, fix `src/engine/fusion.ts`, never the golden file.

The fetch step downloads all reference files and writes the commit hash to
`vendor/reference/PINNED_SHA`. It exits non-zero if any download fails or is
empty. To move to a new upstream version, update `SHA` in
`tools/fetch-reference.mjs`, update `PINNED_COMMIT` in `src/ui/App.tsx` and the
pin in `NOTICE`, then run `npm run data`, `npm test` and `npm run build`.

## Attribution

This project is unofficial and is not affiliated with ATLUS or SEGA. The
reference calculator by chinhodado is licensed under the Apache License 2.0; the
upstream license text is kept at `vendor/reference/LICENSE`. See [`NOTICE`](./NOTICE)
for the full attribution.

- Reference site: <https://chinhodado.github.io/persona5_calculator/indexRoyal.html>
- Upstream repository: <https://github.com/chinhodado/persona5_calculator>
- Pinned commit: <https://github.com/chinhodado/persona5_calculator/commit/802422dad1f5b9eee441e594e738aceaeb9e5a85>

## License

The project code is licensed under the Apache License, Version 2.0
(Copyright 2026 Jamkasz); the full license text is in [`LICENSE`](./LICENSE).

Files under `vendor/reference/` remain unmodified Apache-2.0 copies of the
upstream reference calculator and are attributed in [`NOTICE`](./NOTICE).

This project is unofficial and is not affiliated with or endorsed by ATLUS or
SEGA. The deployed site also serves the license at `LICENSE` and the
attribution at `NOTICE`.

## Deploy (manual steps for the product owner)

These steps are intentionally **manual** and are not performed by the build. The
repository name determines the public URL, so a game-neutral name is preferred.

1. **Create a PUBLIC GitHub repository named `inverse-fusion-calculator`.**
   The name becomes part of the site URL, so keep it game-neutral. Do not add a
   README, `.gitignore` or license from GitHub's template — the repo already has
   everything it needs.
2. **Enable GitHub Pages BEFORE pushing:** in the new repository, open
   **Settings → Pages** and set **Source** to **"GitHub Actions"**. GitHub offers
   this source even before the workflow file exists in the repository.
3. **Push the `main` branch** to that repository:
   ```bash
   git remote add origin https://github.com/<github-username>/inverse-fusion-calculator.git
   git push -u origin main
   ```
   The workflow in `.github/workflows/deploy.yml` then runs on every push to
   `main` (tests, build, publish).
4. **Visit the site** at
   `https://<github-username>.github.io/inverse-fusion-calculator/`.

> **If the first run happened before Pages was enabled:** the
> `actions/configure-pages` step fails when Pages is not already on, and enabling
> Pages afterwards does not re-trigger the workflow. After setting the source in
> step 2, re-run the workflow from the repository's **Actions** tab (select the
> run → **Re-run all jobs**), or trigger it manually via **Run workflow**
> (`workflow_dispatch`).

The Vite `base` is already set to `/inverse-fusion-calculator/`, matching the
repository name. If you choose a different repository name, update `base` in
`vite.config.ts` before deploying.
