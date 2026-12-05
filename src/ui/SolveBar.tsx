import type { ReactNode } from 'react'
import type { Failure } from '../engine/diagnostics'

export type SolveBarStatus = 'idle' | 'running' | 'done' | 'error'

type SolveBarProps = {
  inheritedCount: number
  capacity: number
  status: SolveBarStatus
  stale: boolean
  planCount: number
  failure?: Failure
  invalid: boolean
  /** Disables Solve only; Cancel stays usable while a run is active. */
  disabled: boolean
  onSolve(): void
  onCancel(): void
  /** Extra controls shown after the status and before Solve/Cancel. */
  children?: ReactNode
}

/** The one polite live region for solve status text. */
function statusText({
  status,
  stale,
  planCount,
  failure,
  invalid,
}: Pick<
  SolveBarProps,
  'status' | 'stale' | 'planCount' | 'failure' | 'invalid'
>): string {
  if (invalid) return 'Fix the highlighted rows to solve'
  if (status === 'running') return 'Solving…'
  if (status === 'error' && failure) return failure.message
  if (stale && (planCount > 0 || failure)) return 'Updating…'
  if (planCount > 0) {
    return planCount === 1 ? '1 plan' : `${planCount} plans`
  }
  return 'No plan'
}

/**
 * The sticky bottom bar: inherited count, the single solve-status live region,
 * and one Solve/Cancel button. Presentational; App owns the solver state.
 */
export default function SolveBar({
  inheritedCount,
  capacity,
  status,
  stale,
  planCount,
  failure,
  invalid,
  disabled,
  onSolve,
  onCancel,
  children,
}: SolveBarProps) {
  const running = status === 'running'
  const text = statusText({ status, stale, planCount, failure, invalid })

  return (
    <div className="solve-bar">
      <span className="solve-bar-inherited" data-testid="solve-bar-inherited">
        Inherited {inheritedCount} of {capacity}
      </span>
      <span
        className="solve-bar-status"
        data-testid="solve-status"
        aria-live="polite"
      >
        {text}
      </span>
      {children}
      {running ? (
        <button type="button" className="solve-button" onClick={onCancel}>
          Cancel
        </button>
      ) : (
        <button
          type="button"
          className="solve-button"
          onClick={onSolve}
          disabled={disabled}
        >
          Solve
        </button>
      )}
    </div>
  )
}
