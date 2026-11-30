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
    expect(result.current.resultBuild).toBeNull()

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
    expect(result.current.resultBuild).toBe(build)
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

  it('cancel terminates the worker, returns to idle and keeps plans and failure', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    const failure = { code: 'X', message: 'Kept after cancel' }
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans, failure }),
    )
    expect(result.current.status).toBe('done')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toEqual(failure)

    // Cancel after completion keeps both the plans and the failure.
    act(() => result.current.cancel())

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toEqual(failure)

    // Starting again clears the failure but keeps the previous plans visible
    // while running; cancelling that run terminates it and keeps the plans.
    act(() => result.current.solve())
    expect(result.current.status).toBe('running')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toBeUndefined()
    const running = latestWorker()

    act(() => result.current.cancel())

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toBeUndefined()
    expect(running.terminate).toHaveBeenCalled()
  })

  it('a same-target build change keeps the plans, sets stale and terminates the worker', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    act(() => result.current.solve())
    const first = latestWorker()
    act(() =>
      first.emitMessage({ id: first.latestRequest().id, plans }),
    )
    expect(result.current.plans).toEqual(plans)
    expect(result.current.stale).toBe(false)

    act(() => result.current.solve())
    expect(result.current.status).toBe('running')
    const running = latestWorker()

    rerender({ value: { ...build, skills: [] } })

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.stale).toBe(true)
    expect(running.terminate).toHaveBeenCalled()
  })

  it('keeps plans and failure across a same-target build change and marks them stale', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    act(() => result.current.solve())
    const worker = latestWorker()
    const failure = { code: 'X', message: 'No plan reason' }
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans, failure }),
    )
    expect(result.current.stale).toBe(false)

    rerender({ value: { ...build, skills: [] } })

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.failure).toEqual(failure)
    expect(result.current.stale).toBe(true)
  })

  it('keeps resultBuild on a same-target edit and replaces it with the next result', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const edited: Build = { ...build, skills: [] }
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    expect(result.current.resultBuild).toBeNull()

    act(() => result.current.solve())
    const first = latestWorker()
    act(() =>
      first.emitMessage({ id: first.latestRequest().id, plans }),
    )
    expect(result.current.resultBuild).toBe(build)

    rerender({ value: edited })

    // The old plan is still on screen, so its producing build must stay too.
    expect(result.current.resultBuild).toBe(build)
    expect(result.current.stale).toBe(true)

    act(() => vi.advanceTimersByTime(400))
    expect(MockWorker.instances).toHaveLength(2)
    const second = latestWorker()
    act(() =>
      second.emitMessage({ id: second.latestRequest().id, plans }),
    )

    expect(result.current.resultBuild).toBe(edited)
    expect(result.current.stale).toBe(false)
  })

  it('a target change clears plans and failure and resets stale', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    act(() => result.current.solve())
    const worker = latestWorker()
    const failure = { code: 'X', message: 'No plan reason' }
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans, failure }),
    )
    expect(result.current.stale).toBe(false)

    rerender({ value: { ...build, target: 'Pixie' } })

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual([])
    expect(result.current.failure).toBeUndefined()
    expect(result.current.resultBuild).toBeNull()
    expect(result.current.stale).toBe(false)
  })

  it('a transition to a null build remembers the target for the next clear', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build | null }) =>
        useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build as Build | null } },
    )

    act(() => result.current.solve())
    const worker = latestWorker()
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans }),
    )

    // Going null must not forget which target the visible plan belongs to.
    rerender({ value: null })
    expect(result.current.plans).toEqual(plans)

    // The same target is still the remembered one, so nothing is cleared.
    rerender({ value: { ...build } })
    expect(result.current.plans).toEqual(plans)

    // A different target now discards the remembered plan.
    rerender({ value: { ...build, target: 'Pixie' } })
    expect(result.current.plans).toEqual([])
    expect(result.current.stale).toBe(false)
  })

  it('runs exactly one solve 400 ms after a valid edit', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { rerender } = renderHook(
      ({ value, canSolve }: { value: Build; canSolve: boolean }) =>
        useSolver(value, DEFAULT_SETTINGS, canSolve),
      { initialProps: { value: build, canSolve: false } },
    )

    expect(MockWorker.instances).toHaveLength(0)

    // The build becomes valid: only now may the auto-solve be scheduled.
    rerender({ value: build, canSolve: true })

    act(() => vi.advanceTimersByTime(399))
    expect(MockWorker.instances).toHaveLength(0)

    act(() => vi.advanceTimersByTime(1))
    expect(MockWorker.instances).toHaveLength(1)
  })

  it('auto-solves a valid build on mount exactly once', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    expect(MockWorker.instances).toHaveLength(0)

    act(() => vi.advanceTimersByTime(400))
    expect(MockWorker.instances).toHaveLength(1)

    // Nothing schedules a second run while the first is still in flight.
    act(() => vi.advanceTimersByTime(400))
    expect(MockWorker.instances).toHaveLength(1)
  })

  it('coalesces two quick edits into one solve', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { rerender } = renderHook(
      ({ value, canSolve }: { value: Build; canSolve: boolean }) =>
        useSolver(value, DEFAULT_SETTINGS, canSolve),
      { initialProps: { value: build, canSolve: false } },
    )

    rerender({ value: { ...build, skills: [] }, canSolve: true })
    act(() => vi.advanceTimersByTime(200))
    expect(MockWorker.instances).toHaveLength(0)

    rerender({
      value: { ...build, skills: build.skills },
      canSolve: true,
    })

    act(() => vi.advanceTimersByTime(399))
    expect(MockWorker.instances).toHaveLength(0)

    act(() => vi.advanceTimersByTime(1))
    expect(MockWorker.instances).toHaveLength(1)
  })

  it('never auto-solves while canSolve is false', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    renderHook(
      ({ value, canSolve }: { value: Build; canSolve: boolean }) =>
        useSolver(value, DEFAULT_SETTINGS, canSolve),
      { initialProps: { value: build, canSolve: false } },
    )

    act(() => vi.advanceTimersByTime(5_000))

    expect(MockWorker.instances).toHaveLength(0)
  })

  it('keeps plans across a settings change and marks them stale', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value, settings: next }: { value: Build; settings: Settings }) =>
        useSolver(value, next),
      { initialProps: { value: build, settings: DEFAULT_SETTINGS } },
    )

    act(() => result.current.solve())
    const worker = latestWorker()
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans }),
    )
    expect(result.current.stale).toBe(false)

    rerender({ value: build, settings: { ...DEFAULT_SETTINGS } })

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.stale).toBe(true)
  })

  it('cancel after a completed solve returns to idle and keeps the plans', () => {
    const build = hookBuild()
    const { result } = renderHook(() => useSolver(build, DEFAULT_SETTINGS))

    act(() => result.current.solve())
    const worker = latestWorker()
    act(() =>
      worker.emitMessage({ id: worker.latestRequest().id, plans }),
    )
    expect(result.current.status).toBe('done')

    act(() => result.current.cancel())

    expect(result.current.status).toBe('idle')
    expect(result.current.plans).toEqual(plans)
    expect(result.current.stale).toBe(false)
  })

  it('a completed auto-solve clears stale again', () => {
    vi.useFakeTimers()
    const build = hookBuild()
    const { result, rerender } = renderHook(
      ({ value }: { value: Build }) => useSolver(value, DEFAULT_SETTINGS),
      { initialProps: { value: build } },
    )

    // The valid build on mount schedules one automatic run.
    act(() => vi.advanceTimersByTime(400))
    const first = latestWorker()
    act(() =>
      first.emitMessage({ id: first.latestRequest().id, plans }),
    )
    expect(result.current.stale).toBe(false)

    rerender({ value: { ...build, skills: [] } })
    expect(result.current.stale).toBe(true)

    act(() => vi.advanceTimersByTime(400))
    expect(MockWorker.instances).toHaveLength(2)
    const second = latestWorker()
    act(() =>
      second.emitMessage({ id: second.latestRequest().id, plans }),
    )

    expect(result.current.status).toBe('done')
    expect(result.current.stale).toBe(false)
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
    expect(result.current.resultBuild).toBe(build)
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
    expect(result.current.resultBuild).toBe(build)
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
