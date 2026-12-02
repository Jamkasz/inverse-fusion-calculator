import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { loadGameData } from '../../src/data/load'
import { formatYen } from '../../src/data/format'
import { DEFAULT_SETTINGS } from '../../src/settings'
import type { Build } from '../../src/engine/build'
import type { Failure } from '../../src/engine/diagnostics'
import { toSteps } from '../../src/engine/plan'
import type { Node as PlanNode, Plan } from '../../src/engine/solver'
import { solve } from '../../src/engine/solver'
import App from '../../src/ui/App'
import PlanList from '../../src/ui/PlanList'
import { MANY_RECIPES, UNREACHABLE } from '../helpers/fixtures'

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
  return `${fusions} ${noun} · about ${formatYen(cost)}`
}

function leaf(persona: string, learns: PlanNode['learns'] = []): PlanNode {
  return {
    persona,
    carries: [],
    learns,
    carriesTrait: null,
    recipe: null,
  }
}

/**
 * A one-fusion plan whose post-order walks a plain partner (Throne) before the
 * skill source (Ananta), so the UI has to reorder them in "You need".
 */
function mixedPlan(cost: number): { plan: Plan; build: Build } {
  const plain = leaf('Throne')
  const source = leaf('Ananta', [{ skill: 'Defense Master', level: 0 }])
  const root: PlanNode = {
    persona: 'Abaddon',
    carries: ['Defense Master'],
    learns: [],
    carriesTrait: null,
    recipe: {
      ingredients: [plain, source],
      inherit: [{ skill: 'Defense Master', from: 1 }],
      traitFrom: null,
    },
  }
  return {
    plan: { root, fusions: 1, cost },
    build: {
      target: 'Abaddon',
      skills: [
        {
          name: 'Defense Master',
          source: { kind: 'persona', persona: 'Ananta' },
        },
      ],
      trait: null,
    },
  }
}

function follows(first: HTMLElement, second: HTMLElement): boolean {
  return Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  )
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

  it('shows the summary, You need, numbered steps, then a closed tree', () => {
    const { plan, build } = mixedPlan(682901)

    render(<PlanList plans={[plan]} data={data} build={build} />)

    const panel = screen.getByRole('tabpanel')
    const summary = screen.getByTestId('plan-summary')
    const youNeed = screen.getByTestId('plan-you-need')
    const steps = screen.getByTestId('plan-steps')
    const treeSummary = screen.getByText('Show as a tree')
    const details = treeSummary.closest('details')

    expect(treeSummary.tagName).toBe('SUMMARY')
    expect(details).not.toBeNull()
    expect(details).not.toHaveAttribute('open')

    expect(panel).toContainElement(summary)
    expect(panel).toContainElement(youNeed)
    expect(panel).toContainElement(steps)
    expect(panel).toContainElement(details)

    expect(follows(summary, youNeed)).toBe(true)
    expect(follows(youNeed, steps)).toBe(true)
    expect(follows(steps, details!)).toBe(true)
  })

  it('renders a zero-fusion plan without numbered steps', () => {
    const plan: Plan = {
      root: {
        persona: 'Agathion',
        carries: [],
        learns: [],
        carriesTrait: null,
        recipe: null,
      },
      fusions: 0,
      cost: 0,
    }
    const build: Build = { target: 'Agathion', skills: [], trait: null }

    render(<PlanList plans={[plan]} data={data} build={build} />)

    expect(screen.getByRole('tabpanel')).toBeInTheDocument()
    expect(screen.getByTestId('plan-summary')).toBeInTheDocument()
    expect(screen.getByTestId('plan-you-need')).toBeInTheDocument()
    expect(screen.getAllByTestId('plan-need')).toHaveLength(1)
    expect(screen.queryByTestId('plan-steps')).not.toBeInTheDocument()
  })

  it('lists exactly the obtain steps, sources before plain partners', () => {
    const { plan, build } = mixedPlan(250000)

    // Post-order from toSteps starts with the plain partner, Throne.
    const obtainPersonas = toSteps(data, build, plan)
      .filter((step) => step.kind === 'obtain')
      .map((step) => step.persona)
    expect(obtainPersonas).toEqual(['Throne', 'Ananta'])

    render(<PlanList plans={[plan]} data={data} build={build} />)

    const needs = screen.getAllByTestId('plan-need')
    expect(needs.map((need) => need.getAttribute('data-persona'))).toEqual([
      'Ananta',
      'Throne',
    ])
    expect(
      new Set(needs.map((need) => need.getAttribute('data-persona'))),
    ).toEqual(new Set(obtainPersonas))

    expect(screen.getByTestId('plan-you-need')).toHaveTextContent('You need')
    expect(screen.getByTestId('plan-you-need')).not.toHaveTextContent('Obtain')

    expect(needs[0]).toHaveTextContent(/Ananta[\s\S]*knows Defense Master\./)
    expect(needs[1]).toHaveTextContent('Throne')
    expect(needs[1].textContent).not.toMatch(/\.$/)
  })

  it('ticks a numbered step and clears ticks when the plan changes', () => {
    const { plan: firstPlan, build } = mixedPlan(100000)
    const { plan: secondPlan } = mixedPlan(200000)

    render(
      <PlanList plans={[firstPlan, secondPlan]} data={data} build={build} />,
    )

    const step = screen.getByTestId('plan-step')
    expect(step).toHaveAttribute('data-kind', 'fuse')

    const checkbox = within(step).getByTestId('plan-step-check')
    expect(checkbox).not.toBeChecked()

    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(step).toHaveClass('plan-step-done')

    const tabs = screen.getAllByRole('tab')
    fireEvent.click(tabs[1])
    fireEvent.click(tabs[0])

    expect(screen.getByTestId('plan-step-check')).not.toBeChecked()
    expect(screen.getByTestId('plan-step')).not.toHaveClass('plan-step-done')
  })

  it('opens every plan persona link in a new tab with a visible arrow', () => {
    const { plan, build } = mixedPlan(300000)

    render(<PlanList plans={[plan]} data={data} build={build} />)

    const links = within(screen.getByRole('tabpanel')).getAllByRole('link')
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(link.textContent).toContain('↗')
      expect(link).toHaveAccessibleName(
        /opens the reference calculator in a new tab/,
      )
    }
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

  it('shows the diagnostic message when there are no plans', () => {
    const build = manyRecipesBuild()
    const failure: Failure = { code: 'X', message: 'No plan reason' }

    render(
      <PlanList
        plans={[]}
        data={data}
        build={build}
        failure={failure}
        maxDepth={2}
      />,
    )

    expect(screen.getByTestId('plan-failure')).toHaveTextContent('No plan reason')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByTestId('plan-tree')).not.toBeInTheDocument()
  })

  it('falls back to the generic depth message when no failure is given', () => {
    const build = manyRecipesBuild()

    render(<PlanList plans={[]} data={data} build={build} maxDepth={3} />)

    expect(screen.getByTestId('plan-failure')).toHaveTextContent(
      'No plan found within 3 fusions',
    )
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('shows the specific failure reason from the app when no plan exists', () => {
    const fixture = UNREACHABLE!
    render(<App />)

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: fixture.target },
    })

    const row = () => screen.getAllByTestId('skill-row')[0]
    fireEvent.change(within(row()).getByLabelText('Skill 1'), {
      target: { value: fixture.skill },
    })
    fireEvent.change(
      within(row()).getByLabelText(`Source for ${fixture.skill}`),
      { target: { value: `persona:${fixture.source}` } },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))

    expect(screen.getByTestId('plan-failure')).toHaveTextContent(
      `${fixture.source} cannot pass ${fixture.skill} to ${fixture.target} by any chain`,
    )
    expect(screen.queryByTestId('plan-tree')).not.toBeInTheDocument()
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
