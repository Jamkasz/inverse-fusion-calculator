import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Failure } from '../../src/engine/diagnostics'
import SolveBar from '../../src/ui/SolveBar'
import type { SolveBarStatus } from '../../src/ui/SolveBar'

type Overrides = {
  status?: SolveBarStatus
  stale?: boolean
  planCount?: number
  failure?: Failure
  invalid?: boolean
  disabled?: boolean
  onSolve?: () => void
  onCancel?: () => void
}

function renderBar(overrides: Overrides = {}) {
  const onSolve = overrides.onSolve ?? vi.fn()
  const onCancel = overrides.onCancel ?? vi.fn()

  render(
    <SolveBar
      inheritedCount={1}
      capacity={5}
      status={overrides.status ?? 'idle'}
      stale={overrides.stale ?? false}
      planCount={overrides.planCount ?? 0}
      failure={overrides.failure}
      invalid={overrides.invalid ?? false}
      disabled={overrides.disabled ?? false}
      onSolve={onSolve}
      onCancel={onCancel}
    />,
  )

  return { onSolve, onCancel }
}

function status() {
  return screen.getByTestId('solve-status')
}

describe('SolveBar', () => {
  it('shows the inherited count without making it a live region', () => {
    renderBar()

    const inherited = screen.getByTestId('solve-bar-inherited')
    expect(inherited).toHaveTextContent('Inherited 1 of 5')
    expect(inherited).not.toHaveAttribute('aria-live')
    expect(status()).toHaveAttribute('aria-live', 'polite')
  })

  it('shows "No plan" and a Solve button when idle with no plans', () => {
    renderBar()

    expect(status()).toHaveTextContent('No plan')
    expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Cancel' }),
    ).not.toBeInTheDocument()
  })

  it('shows "Solving…" and a Cancel button while running', () => {
    renderBar({ status: 'running' })

    expect(status()).toHaveTextContent('Solving…')
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Solve' }),
    ).not.toBeInTheDocument()
  })

  it('pluralizes two plans', () => {
    renderBar({ status: 'done', planCount: 2 })

    expect(status()).toHaveTextContent('2 plans')
    expect(screen.getByRole('button', { name: 'Solve' })).toBeInTheDocument()
  })

  it('uses the singular for one plan', () => {
    renderBar({ status: 'done', planCount: 1 })

    expect(status()).toHaveTextContent('1 plan')
  })

  it('shows "No plan" when a done solve returned nothing', () => {
    renderBar({ status: 'done', planCount: 0 })

    expect(status()).toHaveTextContent('No plan')
  })

  it('shows "Updating…" while a stale plan is still on screen', () => {
    renderBar({ status: 'idle', stale: true, planCount: 2 })

    expect(status()).toHaveTextContent('Updating…')
  })

  it('shows "Updating…" for a stale failure with no plans', () => {
    renderBar({
      status: 'idle',
      stale: true,
      planCount: 0,
      failure: { code: 'NO_ROUTE', message: 'No route' },
    })

    expect(status()).toHaveTextContent('Updating…')
  })

  it('shows the failure message when the solve errored', () => {
    renderBar({
      status: 'error',
      planCount: 0,
      failure: { code: 'TIMEOUT', message: 'Solving timed out.' },
    })

    expect(status()).toHaveTextContent('Solving timed out.')
  })

  it('shows the validation hint and disables Solve when invalid', () => {
    renderBar({ invalid: true, disabled: true })

    expect(status()).toHaveTextContent('Fix the highlighted rows to solve')
    expect(screen.getByRole('button', { name: 'Solve' })).toBeDisabled()
  })

  it('disables Solve without the hint when there is no build yet', () => {
    renderBar({ disabled: true })

    expect(status()).toHaveTextContent('No plan')
    expect(status()).not.toHaveTextContent('Fix the highlighted rows to solve')
    expect(screen.getByRole('button', { name: 'Solve' })).toBeDisabled()
  })

  it('keeps Cancel enabled while running even when Solve is disabled', () => {
    renderBar({ status: 'running', disabled: true })

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })

  it('calls onSolve when the idle button is activated', () => {
    const onSolve = vi.fn()
    renderBar({ onSolve })

    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))

    expect(onSolve).toHaveBeenCalledTimes(1)
  })

  it('calls onCancel when the running button is activated', () => {
    const onCancel = vi.fn()
    renderBar({ status: 'running', onCancel })

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('reaches the Solve button from the keyboard and activates it', () => {
    const onSolve = vi.fn()
    renderBar({ onSolve })

    const button = screen.getByRole('button', { name: 'Solve' })
    // A native button, in the tab order, is activated by the platform on
    // Enter/Space; jsdom does not synthesize that click, so assert the
    // semantics and dispatch the click a real browser would.
    expect(button.tagName).toBe('BUTTON')
    expect(button.tabIndex).toBe(0)
    expect(button).not.toHaveAttribute('tabindex', '-1')

    button.focus()
    expect(button).toHaveFocus()

    fireEvent.keyDown(button, { key: 'Enter' })
    fireEvent.click(button)

    expect(onSolve).toHaveBeenCalledTimes(1)
  })
})
