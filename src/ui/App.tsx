import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadGameData } from '../data/load'
import type { Persona } from '../data/types'
import type { Build } from '../engine/build'
import { validateBuild } from '../engine/build'
import { createFusion } from '../engine/fusion'
import { buildRecipeIndex } from '../engine/recipes'
import TargetPicker from './TargetPicker'
import PersonaSummary from './PersonaSummary'
import BuildForm from './BuildForm'
import PlanList from './PlanList'
import RecipeList from './RecipeList'
import FusionCheck from './FusionCheck'
import Settings from './Settings'
import { useSettings } from './useSettings'
import { useSolver } from './useSolver'

export const PINNED_COMMIT = '802422dad1f5b9eee441e594e738aceaeb9e5a85'
export const SHORT_COMMIT = PINNED_COMMIT.slice(0, 7)
export const REFERENCE_SITE_URL =
  'https://chinhodado.github.io/persona5_calculator/indexRoyal.html'
export const REFERENCE_COMMIT_URL = `https://github.com/chinhodado/persona5_calculator/commit/${PINNED_COMMIT}`

export default function App() {
  const { settings, updateSettings } = useSettings()
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null)
  const [build, setBuild] = useState<Build | null>(null)

  // Reload only when the set of owned DLC changes. A settings patch that keeps
  // the same ownedDlc array (depth, level, rare) must not rebuild the data.
  const gameData = useMemo(
    () => loadGameData(settings),
    [settings.ownedDlc],
  )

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

  return (
    <main className="app">
      <h1>Inverse Fusion Calculator</h1>
      <p className="description">
        Plan a Persona 5 Royal fusion backwards: choose a target persona and
        the skills and trait it should have.
      </p>

      <Settings
        settings={settings}
        dlcGroups={gameData.dlcGroups}
        onChange={updateSettings}
      />

      <TargetPicker personas={gameData.personas} onSelect={handlePersonaSelect} />
      {selectedPersona ? (
        <>
          <PersonaSummary persona={selectedPersona} />
          <BuildForm
            key={selectedPersona.name}
            persona={selectedPersona}
            data={gameData}
            recipes={recipeIndex}
            onChange={handleBuildChange}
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
            {failure ? (
              <p
                className="solve-error"
                role="alert"
                data-testid="solve-failure"
              >
                {failure.message}
              </p>
            ) : null}
            {plans.length > 0 && build !== null ? (
              <PlanList
                plans={plans}
                data={gameData}
                build={build}
                busy={status === 'running'}
              />
            ) : null}
            {status === 'done' && plans.length === 0 ? (
              <p className="solve-empty">
                No plan found within {settings.maxDepth} fusions
              </p>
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
