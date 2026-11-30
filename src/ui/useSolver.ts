import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { loadGameData } from '../data/load'
import type { Build } from '../engine/build'
import type { Failure } from '../engine/diagnostics'
import { explainFailure } from '../engine/diagnostics'
import type { Plan } from '../engine/solver'
import { solve as runSolve } from '../engine/solver'
import type { Settings } from '../settings'

const TIMEOUT_MS = 20_000
const AUTO_SOLVE_MS = 400

type Status = 'idle' | 'running' | 'done' | 'error'

type SolverResponse = {
  id: number
  plans?: Plan[]
  failure?: Failure
  error?: Failure
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Runs the solver off the main thread. Each solve creates a fresh module
 * worker, so cancelling (or changing the build) can terminate the previous one
 * immediately; a matching response is applied only while its request id is the
 * active one. A 20-second timer turns a stuck solve into a `TIMEOUT` failure.
 *
 * Editing the build keeps the previous plans visible (`stale` marks them) and
 * schedules one debounced solve; only a change of target discards the result.
 *
 * In environments without `Worker` (jsdom, older browsers) the solver runs
 * synchronously on the calling thread instead, with the same status contract.
 */
export function useSolver(
  build: Build | null,
  settings: Settings,
  canSolve = true,
): {
  status: Status
  plans: Plan[]
  failure?: Failure
  stale: boolean
  /** The exact build snapshot that produced the current plans/failure. */
  resultBuild: Build | null
  solve(): void
  cancel(): void
} {
  const [status, setStatus] = useState<Status>('idle')
  const [plans, setPlans] = useState<Plan[]>([])
  const [failure, setFailure] = useState<Failure | undefined>(undefined)
  const [stale, setStale] = useState(false)
  const [resultBuild, setResultBuild] = useState<Build | null>(null)

  const workerRef = useRef<Worker | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nextIdRef = useRef(0)
  const activeIdRef = useRef<number | null>(null)
  // Whether a result (plans or a failure) is currently on screen. A ref, so the
  // change effect can decide to mark it stale without reading state in an
  // updater.
  const hasResultRef = useRef(false)
  // The latest non-null target seen, so a trip through `build === null` does not
  // forget which target the visible result belongs to.
  const lastTargetRef = useRef<string | null>(null)

  // Latest inputs without making solve/cancel change identity on every edit.
  // Kept in an effect (not a render-phase write) so a concurrent render that
  // never commits cannot leak its inputs into the next solve.
  const latestRef = useRef({ build, settings })
  useEffect(() => {
    latestRef.current = { build, settings }
  }, [build, settings])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const clearDebounce = useCallback(() => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
  }, [])

  const terminateWorker = useCallback(() => {
    const worker = workerRef.current
    if (worker !== null) {
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
      workerRef.current = null
    }
    clearTimer()
    activeIdRef.current = null
  }, [clearTimer])

  const solve = useCallback(() => {
    const current = latestRef.current
    const targetBuild = current.build
    if (targetBuild === null) return

    // A manual press must not be followed by the debounced run it supersedes.
    clearDebounce()
    terminateWorker()
    setStatus('running')
    setFailure(undefined)

    const id = nextIdRef.current + 1
    nextIdRef.current = id
    activeIdRef.current = id

    // No Worker in jsdom/older browsers: run synchronously so the UI still
    // works. Never fake an async result here.
    if (typeof Worker === 'undefined') {
      try {
        const data = loadGameData(current.settings)
        const result = runSolve(data, current.settings, targetBuild)
        if (activeIdRef.current !== id) return
        if (result.length === 0) {
          const allData = loadGameData({ ownedDlc: data.dlcGroups.flat() })
          setPlans([])
          setFailure(
            explainFailure(data, current.settings, targetBuild, allData),
          )
        } else {
          setPlans(result)
          setFailure(undefined)
        }
        hasResultRef.current = true
        setResultBuild(targetBuild)
        setStale(false)
        setStatus('done')
      } catch (error) {
        if (activeIdRef.current !== id) return
        setPlans([])
        setStatus('error')
        setFailure({ code: 'ERROR', message: errorMessage(error) })
        hasResultRef.current = true
        setResultBuild(targetBuild)
        setStale(false)
      }
      activeIdRef.current = null
      return
    }

    try {
      const worker = new Worker(
        new URL('../worker/solver.worker.ts', import.meta.url),
        { type: 'module' },
      )
      workerRef.current = worker

      worker.onmessage = (event: MessageEvent<SolverResponse>) => {
        if (activeIdRef.current !== id) return
        const response = event.data
        if (response.id !== id) return

        terminateWorker()

        if (response.error) {
          setPlans([])
          setFailure(response.error)
          setStatus('error')
          hasResultRef.current = true
          setResultBuild(targetBuild)
          setStale(false)
          return
        }
        setPlans(response.plans ?? [])
        setFailure(response.failure)
        setStatus('done')
        hasResultRef.current = true
        setResultBuild(targetBuild)
        setStale(false)
      }

      worker.onerror = () => {
        if (activeIdRef.current !== id) return
        terminateWorker()
        setPlans([])
        setFailure({ code: 'ERROR', message: 'Solving failed.' })
        setStatus('error')
        hasResultRef.current = true
        setResultBuild(targetBuild)
        setStale(false)
      }

      worker.postMessage({ id, build: targetBuild, settings: current.settings })
    } catch {
      // A blocked/unsupported worker must not leave the UI stuck on running.
      terminateWorker()
      setPlans([])
      setFailure({
        code: 'ERROR',
        message: 'Unable to start the solver worker.',
      })
      setStatus('error')
      hasResultRef.current = true
      setResultBuild(targetBuild)
      setStale(false)
      return
    }

    timerRef.current = setTimeout(() => {
      if (activeIdRef.current !== id) return
      terminateWorker()
      setPlans([])
      setFailure({
        code: 'TIMEOUT',
        message: 'Solving timed out after 20 seconds.',
      })
      setStatus('error')
      hasResultRef.current = true
      setResultBuild(targetBuild)
      setStale(false)
    }, TIMEOUT_MS)
  }, [terminateWorker, clearDebounce])

  const cancel = useCallback(() => {
    terminateWorker()
    clearDebounce()
    setStatus('idle')
  }, [terminateWorker, clearDebounce])

  // A new build or settings terminates any in-flight solve but keeps the
  // previous result, marking it stale instead of discarding it. Only a target
  // change clears it. The same effect schedules the debounced auto-solve. A
  // layout effect clears the in-flight run before the browser paints.
  useLayoutEffect(() => {
    terminateWorker()
    clearDebounce()

    const nextTarget = build?.target ?? null
    const previousTarget = lastTargetRef.current
    const targetChanged =
      nextTarget !== null &&
      previousTarget !== null &&
      nextTarget !== previousTarget

    if (targetChanged) {
      lastTargetRef.current = nextTarget
      hasResultRef.current = false
      setPlans([])
      setFailure(undefined)
      setResultBuild(null)
      setStale(false)
    } else {
      // `build === null` keeps the remembered target for a later comparison.
      if (nextTarget !== null) lastTargetRef.current = nextTarget
      if (hasResultRef.current) setStale(true)
    }
    setStatus('idle')

    if (build !== null && canSolve) {
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null
        solve()
      }, AUTO_SOLVE_MS)
    }

    // Also runs before the effect re-runs (and under StrictMode's double
    // invocation), so at most one debounce timer is ever pending.
    return clearDebounce
  }, [build, settings, canSolve, solve, terminateWorker, clearDebounce])

  // Unmount cleanup.
  useEffect(
    () => () => {
      terminateWorker()
      clearDebounce()
    },
    [terminateWorker, clearDebounce],
  )

  return { status, plans, failure, stale, resultBuild, solve, cancel }
}
