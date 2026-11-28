import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { loadGameData } from '../../src/data/load'
import { DEFAULT_SETTINGS } from '../../src/settings'
import type { Build } from '../../src/engine/build'
import { solve } from '../../src/engine/solver'
import PlanList from '../../src/ui/PlanList'
import { MANY_RECIPES } from '../helpers/fixtures'

const data = loadGameData({ ownedDlc: [] })

function manyRecipesBuild(): Build {
  const fixture = MANY_RECIPES!
  return {
    target: fixture.target,
    skills: [
      {
        name: fixture.skill,
        source: { kind: 'persona', persona: fixture.source },
      },
    ],
    trait: null,
  }
}

function label(fusions: number, cost: number): string {
  const noun = fusions === 1 ? 'fusion' : 'fusions'
  return `${fusions} ${noun} · ~¥${cost}`
}

describe('PlanList', () => {
  it('renders one tab per plan in ranked order', () => {
    const build = manyRecipesBuild()
    const plans = solve(data, DEFAULT_SETTINGS, build)
    expect(plans).toHaveLength(5)

    render(<PlanList plans={plans} data={data} build={build} />)

    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(plans.length)
    expect(tabs.map((tab) => tab.textContent)).toEqual(
      plans.map((plan) => label(plan.fusions, plan.cost)),
    )

    const costs = plans.map((plan) => plan.cost)
    expect(costs).toEqual([...costs].sort((a, b) => a - b))

    // One panel, addressed by every tab; labelled by the active tab.
    const panel = screen.getByRole('tabpanel')
    expect(panel.id).toBeTruthy()
    for (const tab of tabs) {
      const controls = tab.getAttribute('aria-controls')
      expect(controls).toBeTruthy()
      expect(document.getElementById(controls!)).toBe(panel)
    }
    expect(panel).toHaveAttribute('aria-labelledby', tabs[0].id)

    // Roving tabIndex: only the active tab is in the tab order.
    expect(tabs[0]).toHaveAttribute('tabindex', '0')
    expect(tabs[1]).toHaveAttribute('tabindex', '-1')
  })

  it('switches the visible plan when another tab is clicked', () => {
    const build = manyRecipesBuild()
    const plans = solve(data, DEFAULT_SETTINGS, build)

    render(<PlanList plans={plans} data={data} build={build} />)

    const tabs = screen.getAllByRole('tab')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false')

    const firstTree = screen.getByTestId('plan-fusion').textContent
    const firstSteps = screen.getByTestId('plan-steps').textContent

    fireEvent.click(tabs[1])

    expect(tabs[0]).toHaveAttribute('aria-selected', 'false')
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')

    const secondTree = screen.getByTestId('plan-fusion').textContent
    const secondSteps = screen.getByTestId('plan-steps').textContent
    expect(secondTree).not.toBe(firstTree)
    expect(secondSteps).not.toBe(firstSteps)

    expect(screen.getByRole('tabpanel')).toHaveAttribute(
      'aria-labelledby',
      tabs[1].id,
    )
  })

  it('moves the selection with Arrow, Home and End keys', () => {
    const build = manyRecipesBuild()
    const plans = solve(data, DEFAULT_SETTINGS, build)

    render(<PlanList plans={plans} data={data} build={build} />)

    const tabs = screen.getAllByRole('tab')

    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('tabindex', '0')
    expect(tabs[0]).toHaveAttribute('tabindex', '-1')
    expect(document.activeElement).toBe(tabs[1])

    fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' })
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(tabs[0], { key: 'End' })
    const last = tabs[tabs.length - 1]
    expect(last).toHaveAttribute('aria-selected', 'true')
    expect(document.activeElement).toBe(last)

    fireEvent.keyDown(last, { key: 'Home' })
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(document.activeElement).toBe(tabs[0])
  })
})
