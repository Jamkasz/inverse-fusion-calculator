import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadGameData } from '../src/data/load'
import type { Settings } from '../src/settings'
import { DEFAULT_SETTINGS } from '../src/settings'
import type { Build } from '../src/engine/build'
import type { Plan } from '../src/engine/solver'
import { solve } from '../src/engine/solver'
import { useSolver } from '../src/ui/useSolver'
import { SIX_SKILLS } from './helpers/fixtures'

const data = loadGameData({ ownedDlc: [] })
const settings: Settings = { ...DEFAULT_SETTINGS }

function sixSkillsBuild(): Build {
  const fixture = SIX_SKILLS!
  return {
    target: fixture.target,
    skills: fixture.skills.map((entry) => ({
      name: entry.skill,
      source: { kind: 'persona', persona: entry.source },
    })),
    trait: null,
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

/**
 * A signal whose `aborted` getter flips to true after it has been read
 * `checks` times. No real timer is involved: the solve is synchronous.
 */
function abortAfterChecks(checks: number): AbortSignal {
  let reads = 0
  return {
    get aborted() {
      reads += 1
      return reads > checks
    },
  } as unknown as AbortSignal
}

describe('solve abort support', () => {
  it('throws AbortError before doing any work when already aborted', () => {
    const controller = new AbortController()
    controller.abort()

    const build = sixSkillsBuild()

    let caught: unknown
    try {
      // maxPlans: 0 would normally return early; the abort check must win.
      solve(data, settings, build, {
        maxPlans: 0,
        signal: controller.signal,
      })
    } catch (error) {
      caught = error
    }

    expect(isAbortError(caught)).toBe(true)
  })

  it('throws AbortError when the signal aborts during a SIX_SKILLS solve', () => {
    const build = sixSkillsBuild()

    let caught: unknown
    try {
      solve(data, settings, build, { signal: abortAfterChecks(3) })
    } catch (error) {
      caught = error
    }

    expect(isAbortError(caught)).toBe(true)
  })

  it('does not change the result when the signal never aborts', () => {
    const build = sixSkillsBuild()
    const controller = new AbortController()

    const withSignal = solve(data, settings, build, {
      signal: controller.signal,
    })
    const withoutSignal = solve(data, settings, build)

    expect(withSignal).toEqual(withoutSignal)
    expect(withSignal.length).toBeGreaterThan(0)
  })
})

type WorkerRequest = {
  id: number
  build: Build
  settings: Settings
}

class MockWorker {
  static instances: MockWorker[] = []

  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()

  constructor(
    readonly url: URL,
    readonly options?: { type?: string },
  ) {
    MockWorker.instances.push(this)
  }

  emitMessage(payload: unknown): void {
    this.onmessage?.({ data: payload })
  }

  emitError(): void {
    this.onerror?.({})
  }

  latestRequest(): WorkerRequest {
    return this.postMessage.mock.calls[0][0] as WorkerRequest
  }
}

class ThrowingWorker {
  constructor() {
    throw new Error('Worker is not available')
  }
}

function latestWorker(): MockWorker {
  const worker = MockWorker.instances.at(-1)
  if (!worker) throw new Error('No worker was created')
  return worker
}

function hookBuild(): Build {
  return {
    target: 'Agathion',
    skills: [
      {
        name: 'Patra',
        source: { kind: 'persona', persona: 'Pixie' },
      },
    ],
    trait: null,
  }
}

const plans: Plan[] = [
  {
    root: {
      persona: 'Agathion',
      carries: ['Patra'],
      learns: [],
      carriesTrait: null,
      recipe: null,
    },
    fusions: 0,
    cost: 0,
  },
]

describe('useSolver', () => {
  beforeEach(() => {
    MockWorker.instances = []
    vi.stubGlobal('Worker', MockWorker)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('starts idle, then reports running and the worker response', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual([])
    expect(result.current.failure).toBeUndefined()

    act(() => result.current.solve())

    expect(result.current.status).toBe('running')
    expect(MockWorker.instances).toHaveLength(1)

    const worker = latestWorker()
    expect(worker.postMessage).toHaveBeenCalledTimes(1)
    const request = worker.latestRequest()
    expect(request.build).toBe(build)
    expect(request.settings).toBe(DEFAULT_SETTINGS)

    act(() => worker.emitMessage({ id: request.id, plans }))

    expect(result.current.status).toBe('done')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toBeUndefined()
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('reports a diagnostic failure with an empty plan list as done', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    const request = worker.latestRequest()

    act(() =>
      worker.emitMessage({
        id: request.id,
        plans: [],
        failure: { code: 'X', message: 'No plan reason' },
      }),
    )

    expect(result.current.status).toBe('done')
    expect(result.current.plans).toEqual([])
    expect(result.current.failure).toEqual({
      code: 'X',
      message: 'No plan reason',
    })
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('cancel terminates the worker and clears plans', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    const request = worker.latestRequest()
    act(() => worker.emitMessage({ id: request.id, plans }))
    expect(result.current.plans).toEqual(plans)

    // Starting again keeps the previous plans visible while running.
    act(() => result.current.solve())
    expect(result.current.status).toBe('running')
    expect(result.current.plans).toEqual(plans)
    const running = latestWorker()

    act(() => result.current.cancel())

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual([])
    expect(result.current.failure).toBeUndefined()
    expect(running.terminate).toHaveBeenCalled()
  })

  it('a build change while running terminates the worker and resets to idle', () => {
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    act(() => result.current.solve())
    expect(result.current.status).toBe('running')
    const worker = latestWorker()

    rerender({ value: { ...build, skills: [] } })

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual([])
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('produces a TIMEOUT failure after 20 seconds', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    expect(result.current.status).toBe('running')

    act(() => {
      vi.advanceTimersByTime(20_000)
    })

    expect(result.current.status).toBe('error')
    expect(result.current.failure?.code).toBe('TIMEOUT')
    expect(result.current.failure?.message).toBe(
      'Solving timed out after 20 seconds.',
    )
    expect(result.current.plans).toEqual([])
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('surfaces an error response from the worker', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    const request = worker.latestRequest()

    act(() =>
      worker.emitMessage({
        id: request.id,
        error: { code: 'ERROR', message: 'Worker exploded' },
      }),
    )

    expect(result.current.status).toBe('error')
    expect(result.current.failure).toEqual({
      code: 'ERROR',
      message: 'Worker exploded',
    })
    expect(result.current.plans).toEqual([])
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('reports an error when the worker cannot be constructed', () => {
    vi.stubGlobal('Worker', ThrowingWorker)
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())

    expect(result.current.status).toBe('error')
    expect(result.current.failure).toEqual({
      code: 'ERROR',
      message: 'Unable to start the solver worker.',
    })
    expect(result.current.plans).toEqual([])

    // Restore the mock before the cleanup/unmount pass.
    vi.stubGlobal('Worker', MockWorker)
  })
})
