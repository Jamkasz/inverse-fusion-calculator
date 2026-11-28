import { loadGameData } from '../data/load'
import type { Build } from '../engine/build'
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
    scope.postMessage({ id, plans })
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
