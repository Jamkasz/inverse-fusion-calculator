import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadGameData } from '../data/load'
import type { Persona } from '../data/types'
import type { Build } from '../engine/build'
import { validateBuild } from '../engine/build'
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

  const { status, plans, failure, solve, cancel } = useSolver(build, settings)

  const recipeIndex = useMemo(() => {
    const fusion = createFusion(gameData, {
      allowRare: settings.allowRare,
    })
    return buildRecipeIndex(gameData, fusion, settings.playerLevel)
  }, [gameData, settings.allowRare, settings.playerLevel])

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

  const validationErrors =
    build === null ? [] : validateBuild(gameData, recipeIndex, build)

  // Pass the shared build to the form only while the current build is still the
  // restored URL object, so later edits and target changes never re-restore it.
  const initialBuildForForm =
    initialUrlState !== null && build === initialUrlState.build
      ? initialUrlState.build
      : null

  // BuildForm reports its restored build on mount, replacing the URL object
  // with an equal one. Auto-solve exactly once on that build when it validates;
  // if the restored build is invalid, later user edits do not auto-solve.
  const autoSolvedRef = useRef(false)
  const pendingRestore =
    initialUrlState !== null &&
    build !== null &&
    build !== initialUrlState.build &&
    build.target === initialUrlState.build.target

  useEffect(() => {
    if (autoSolvedRef.current) return
    if (!pendingRestore) return
    autoSolvedRef.current = true
    if (validationErrors.length > 0) return
    solve()
  }, [pendingRestore, validationErrors, solve])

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
      <h1>Inverse Fusion Calculator</h1>
      <p className="description">
        Plan a Persona 5 Royal fusion backwards: choose a target persona and
        the skills and trait it should have.
      </p>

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
          <section className="solve-panel">
            <button
              type="button"
              className="solve-button"
              onClick={solve}
              disabled={
                build === null ||
                validationErrors.length > 0 ||
                status === 'running'
              }
            >
              Solve
            </button>
            {status === 'running' ? (
              <p className="solve-status" data-testid="solve-status">
                Solving…
              </p>
            ) : null}
            {status === 'running' ? (
              <button
                type="button"
                className="solve-cancel"
                onClick={cancel}
              >
                Cancel
              </button>
            ) : null}
            {status === 'error' && failure ? (
              <p
                className="solve-error"
                role="alert"
                data-testid="solve-failure"
              >
                {failure.message}
              </p>
            ) : null}
            {build !== null &&
            (plans.length > 0 || status === 'done') ? (
              <PlanList
                plans={plans}
                data={gameData}
                build={build}
                busy={status === 'running'}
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
    </main>
  )
}
