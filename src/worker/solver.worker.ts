import { loadGameData } from '../data/load'
import type { Build } from '../engine/build'
import type { Failure } from '../engine/diagnostics'
import { explainFailure } from '../engine/diagnostics'
import type { Plan } from '../engine/solver'
import { solve } from '../engine/solver'
import type { Settings } from '../settings'

export type SolverRequest = {
  id: number
  build: Build
  settings: Settings
}

export type SolverResponse = {
  id: number
  plans?: Plan[]
  failure?: Failure
  error?: { code: string; message: string }
}

/**
 * A minimal view of the module-worker global scope. Declaring it locally avoids
 * adding the WebWorker lib (which conflicts with DOM's `self`) while still
 * typing the two members this worker uses.
 */
type WorkerScope = {
  onmessage: ((event: { data: SolverRequest }) => void) | null
  postMessage(message: SolverResponse): void
}

const scope = self as unknown as WorkerScope

scope.onmessage = (event) => {
  const { id, build, settings } = event.data
  try {
    const data = loadGameData(settings)
    const plans = solve(data, settings, build)
    if (plans.length > 0) {
      scope.postMessage({ id, plans })
      return
    }

    // No plan: explain why. The all-DLC data lets the diagnostic tell apart a
    // missing DLC persona from an unreachable or too-deep combination without
    // the engine ever loading the JSON itself.
    const allData = loadGameData({ ownedDlc: data.dlcGroups.flat() })
    const failure = explainFailure(data, settings, build, allData)
    scope.postMessage({ id, plans, failure })
  } catch (error) {
    scope.postMessage({
      id,
      error: {
        code: 'ERROR',
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }
}
