import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { loadGameData } from '../data/load'
import type { Build } from '../engine/build'
import type { Failure } from '../engine/diagnostics'
import { explainFailure } from '../engine/diagnostics'
import type { Plan } from '../engine/solver'
import { solve as runSolve } from '../engine/solver'
import type { Settings } from '../settings'

const TIMEOUT_MS = 20_000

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
 * In environments without `Worker` (jsdom, older browsers) the solver runs
 * synchronously on the calling thread instead, with the same status contract.
 */
export function useSolver(
  build: Build | null,
  settings: Settings,
): {
  status: Status
  plans: Plan[]
  failure?: Failure
  solve(): void
  cancel(): void
} {
  const [status, setStatus] = useState<Status>('idle')
  const [plans, setPlans] = useState<Plan[]>([])
  const [failure, setFailure] = useState<Failure | undefined>(undefined)

  const workerRef = useRef<Worker | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nextIdRef = useRef(0)
  const activeIdRef = useRef<number | null>(null)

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
        setStatus('done')
      } catch (error) {
        if (activeIdRef.current !== id) return
        setPlans([])
        setStatus('error')
        setFailure({ code: 'ERROR', message: errorMessage(error) })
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
          return
        }
        setPlans(response.plans ?? [])
        setFailure(response.failure)
        setStatus('done')
      }

      worker.onerror = () => {
        if (activeIdRef.current !== id) return
        terminateWorker()
        setPlans([])
        setFailure({ code: 'ERROR', message: 'Solving failed.' })
        setStatus('error')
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
    }, TIMEOUT_MS)
  }, [terminateWorker])

  const cancel = useCallback(() => {
    terminateWorker()
    setPlans([])
    setFailure(undefined)
    setStatus('idle')
  }, [terminateWorker])

  // A new build or settings invalidates any in-flight solve and the previous
  // result. This also covers the target/persona change. A layout effect clears
  // stale plans before the browser paints the new build.
  useLayoutEffect(() => {
    terminateWorker()
    setStatus('idle')
    setPlans([])
    setFailure(undefined)
  }, [build, settings, terminateWorker])

  // Unmount cleanup.
  useEffect(() => () => terminateWorker(), [terminateWorker])

  return { status, plans, failure, solve, cancel }
}
