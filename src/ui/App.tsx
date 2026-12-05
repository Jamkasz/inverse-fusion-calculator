import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadGameData } from '../data/load'
import type { Persona } from '../data/types'
import type { Build } from '../engine/build'
import { inheritedCapacity, validateBuild } from '../engine/build'
import { createFusion } from '../engine/fusion'
import { buildRecipeIndex } from '../engine/recipes'
import type { Settings } from '../settings'
import TargetPicker from './TargetPicker'
import PersonaSummary from './PersonaSummary'
import BuildForm from './BuildForm'
import PlanList from './PlanList'
import RecipeList from './RecipeList'
import FusionCheck from './FusionCheck'
import SettingsPanel from './Settings'
import SolveBar from './SolveBar'
import CopyLink from './CopyLink'
import { useSettings } from './useSettings'
import { useSolver } from './useSolver'
import { decodeState, encodeState } from './urlState'

/** Reads the shared link once per page load; guarded for non-browser tests. */
function readInitialUrlState(): { build: Build; settings: Settings } | null {
  if (typeof window === 'undefined') return null
  return decodeState(window.location.hash)
}

/** The current address without its hash, so the hash can be replaced. */
function urlWithoutHash(): string {
  return window.location.pathname + window.location.search
}

export const PINNED_COMMIT = '802422dad1f5b9eee441e594e738aceaeb9e5a85'
export const SHORT_COMMIT = PINNED_COMMIT.slice(0, 7)
export const REFERENCE_SITE_URL =
  'https://chinhodado.github.io/persona5_calculator/indexRoyal.html'
export const REFERENCE_COMMIT_URL = `https://github.com/chinhodado/persona5_calculator/commit/${PINNED_COMMIT}`

export default function App() {
  const [initialUrlState] = useState(readInitialUrlState)
  // A shared link wins over localStorage on load.
  const { settings, updateSettings } = useSettings(
    initialUrlState?.settings ?? null,
  )

  // Reload only when the set of owned DLC changes. A settings patch that keeps
  // the same ownedDlc array (depth, level, rare) must not rebuild the data.
  const gameData = useMemo(
    () => loadGameData(settings),
    [settings.ownedDlc],
  )

  // Restore the shared build only when its target exists in the filtered data.
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(() => {
    if (initialUrlState === null) return null
    return (
      gameData.personas.find(
        (persona) => persona.name === initialUrlState.build.target,
      ) ?? null
    )
  })
  const [build, setBuild] = useState<Build | null>(() => {
    if (initialUrlState === null) return null
    return gameData.personas.some(
      (persona) => persona.name === initialUrlState.build.target,
    )
      ? initialUrlState.build
      : null
  })

  const recipeIndex = useMemo(() => {
    const fusion = createFusion(gameData, {
      allowRare: settings.allowRare,
    })
    return buildRecipeIndex(gameData, fusion, settings.playerLevel)
  }, [gameData, settings.allowRare, settings.playerLevel])

  const validationErrors =
    build === null ? [] : validateBuild(gameData, recipeIndex, build)

  const invalid = build !== null && validationErrors.length > 0

  // Auto-solve only once the current build is valid; the hook debounces it.
  const { status, plans, failure, stale, resultBuild, solve, cancel } =
    useSolver(build, settings, build !== null && !invalid)

  // The bar repeats BuildForm's visible inherited count and the capacity for
  // this target, so the visitor can see both without scrolling back up.
  const inheritedCount =
    build === null
      ? 0
      : build.skills.filter(
          (row) =>
            row.source.kind === 'persona' || row.source.kind === 'held',
        ).length
  const capacity =
    build === null ? 0 : inheritedCapacity(gameData, recipeIndex, build.target)

  // Keep the selected target coherent when DLC data changes: drop it (and the
  // build) when it no longer exists, otherwise refresh the Persona object.
  useEffect(() => {
    if (selectedPersona === null) return
    const next =
      gameData.personas.find(
        (persona) => persona.name === selectedPersona.name,
      ) ?? null
    if (next === null) {
      setSelectedPersona(null)
      setBuild(null)
    } else if (next !== selectedPersona) {
      setSelectedPersona(next)
    }
  }, [gameData, selectedPersona])

  // Stable so BuildForm's onChange effect cannot loop on a fresh callback.
  const handleBuildChange = useCallback((next: Build) => {
    setBuild(next)
  }, [])

  // Clear the old build immediately on a target change, before the new
  // BuildForm has a chance to report its build. The solver hook resets its
  // own state when the build changes.
  const handlePersonaSelect = useCallback((persona: Persona | null) => {
    setSelectedPersona(persona)
    setBuild(null)
  }, [])

  // Pass the shared build to the form only while the current build is still the
  // restored URL object, so later edits and target changes never re-restore it.
  const initialBuildForForm =
    initialUrlState !== null && build === initialUrlState.build
      ? initialUrlState.build
      : null

  // The address bar always reflects the current build and settings. With no
  // build/selection the hash is cleared.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const base = urlWithoutHash()
    if (build === null || selectedPersona === null) {
      window.history.replaceState(null, '', base)
      return
    }
    window.history.replaceState(
      null,
      '',
      `${base}#${encodeState(build, settings)}`,
    )
  }, [build, settings, selectedPersona])

  // Only the current target's moveset feeds the summary; a stale build for a
  // different persona must not change the chart. `build` is null on first paint.
  const skillNames =
    selectedPersona !== null &&
    build !== null &&
    build.target === selectedPersona.name
      ? build.skills.map((row) => row.name)
      : []

  // Show the restored target name only when it exists in the filtered data.
  const restoredTarget =
    initialUrlState !== null &&
    gameData.personas.some(
      (persona) => persona.name === initialUrlState.build.target,
    )
      ? initialUrlState.build.target
      : undefined

  return (
    <main className="app">
      <header className="app-header">
        <h1>Inverse Fusion Calculator</h1>
        <p className="description">
          Plan a Persona 5 Royal fusion backwards: choose a target persona and
          the skills and trait it should have.
        </p>
      </header>

      <div className="app-body">
        <div className="app-build">
          <SettingsPanel
            settings={settings}
            dlcGroups={gameData.dlcGroups}
            onChange={updateSettings}
          />

          <TargetPicker
            data={gameData}
            onSelect={handlePersonaSelect}
            initialValue={restoredTarget}
          />
          {selectedPersona ? (
            <>
              <PersonaSummary
                persona={selectedPersona}
                skillNames={skillNames}
              />
              <BuildForm
                key={selectedPersona.name}
                persona={selectedPersona}
                data={gameData}
                recipes={recipeIndex}
                onChange={handleBuildChange}
                initialBuild={initialBuildForForm}
              />
            </>
          ) : null}
        </div>

        <div className="app-plan">
          {selectedPersona ? (
            <>
              <section className="solve-panel">
                {status === 'error' && failure ? (
                  <p className="solve-error" data-testid="solve-failure">
                    {failure.message}
                  </p>
                ) : null}
                {build !== null &&
                (plans.length > 0 ||
                  (failure !== undefined && status !== 'error') ||
                  status === 'done') ? (
                  <PlanList
                    plans={plans}
                    data={gameData}
                    // Stale plans must keep the build that produced them so
                    // their steps do not change until the new result replaces
                    // them.
                    build={resultBuild ?? build}
                    busy={status === 'running' || stale}
                    failure={failure}
                    maxDepth={settings.maxDepth}
                  />
                ) : null}
              </section>
              <RecipeList
                key={`recipes-${selectedPersona.name}`}
                persona={selectedPersona}
                recipes={recipeIndex.get(selectedPersona.name) ?? []}
                allowRare={settings.allowRare}
              />
            </>
          ) : null}
        </div>
      </div>

      <FusionCheck data={gameData} />

      <footer>
        <p>
          Built on the{' '}
          <a href={REFERENCE_SITE_URL} target="_blank" rel="noreferrer">
            Persona 5 fusion calculator
          </a>{' '}
          by chinhodado, pinned at commit{' '}
          <a href={REFERENCE_COMMIT_URL} target="_blank" rel="noreferrer">
            <code>{SHORT_COMMIT}</code>
          </a>{' '}
          (<code>{PINNED_COMMIT}</code>). Game data is vendored from that
          repository and used under the{' '}
          <a href="./LICENSE" target="_blank" rel="noreferrer">
            Apache License 2.0
          </a>
          ; see{' '}
          <a href="./NOTICE" target="_blank" rel="noreferrer">
            NOTICE
          </a>
          .
        </p>
      </footer>

      {selectedPersona ? (
        <SolveBar
          inheritedCount={inheritedCount}
          capacity={capacity}
          status={status}
          stale={stale}
          planCount={plans.length}
          failure={failure}
          invalid={invalid}
          disabled={build === null || invalid}
          onSolve={solve}
          onCancel={cancel}
        >
          <CopyLink disabled={build === null} />
        </SolveBar>
      ) : null}
    </main>
  )
}
