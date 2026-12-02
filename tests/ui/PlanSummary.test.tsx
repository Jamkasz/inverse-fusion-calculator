import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { loadGameData } from '../../src/data/load'
import { ELEMENTS } from '../../src/engine/affinity'
import type { Build } from '../../src/engine/build'
import type { Plan } from '../../src/engine/solver'
import PlanSummary from '../../src/ui/PlanSummary'

const data = loadGameData({ ownedDlc: [] })

/** Kohryu is weak to Nuke, so the affinity row flips that chart cell. */
const build: Build = {
  target: 'Kohryu',
  skills: [
    { name: 'Psycho Force', source: { kind: 'innate' } },
    { name: 'Agi', source: { kind: 'card' } },
    { name: 'Null Nuke', source: { kind: 'persona', persona: 'Pixie' } },
    { name: 'Garu', source: { kind: 'held', persona: 'Pixie' } },
  ],
  trait: null,
}

function makePlan(target = build.target): Plan {
  return {
    root: {
      persona: target,
      carries: [],
      learns: [],
      carriesTrait: null,
      recipe: null,
    },
    fusions: 2,
    cost: 682901,
  }
}

function renderedSkillNames(): (string | null)[] {
  const list = screen.getByTestId('plan-summary-skills')
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('.plan-summary-skill-name')?.textContent ?? null)
}

describe('PlanSummary', () => {
  it('shows the target, every skill and origin badge, own trait, chart and total', () => {
    render(<PlanSummary plan={makePlan()} build={build} data={data} />)

    expect(screen.getByTestId('plan-summary-name')).toHaveTextContent('Kohryu')

    expect(renderedSkillNames()).toEqual([
      'Psycho Force',
      'Agi',
      'Null Nuke',
      'Garu',
    ])
    expect(
      screen.getAllByTestId('plan-summary-origin').map((badge) => badge.textContent),
    ).toEqual(['Innate', 'Card', 'Inherited', 'Owned'])

    const trait = screen.getByTestId('plan-summary-trait')
    expect(trait).toHaveTextContent('Trait: Universal Law (own)')
    expect(trait).toHaveTextContent(/own/)

    const table = screen.getByRole('table', { name: 'Planned resistances' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(
      ELEMENTS.length,
    )
    const cells = within(table).getAllByRole('cell')
    expect(cells).toHaveLength(10)

    const nuclearIndex = ELEMENTS.findIndex(
      (element) => element.key === 'nuclear',
    )
    expect(nuclearIndex).toBeGreaterThanOrEqual(0)
    expect(cells[nuclearIndex]).toHaveAttribute('data-affinity', 'nu')
    expect(cells[nuclearIndex]).toHaveAttribute('data-from', 'Null Nuke')
    expect(cells[nuclearIndex]).toHaveAttribute('data-changed', 'true')
    expect(cells[nuclearIndex]).toHaveAccessibleName('Null')

    expect(screen.getByTestId('plan-summary-total')).toHaveTextContent(
      '2 fusions · about ¥682,901',
    )
  })

  it('names the persona a non-null trait came from', () => {
    const traitBuild: Build = {
      ...build,
      trait: { name: 'Static Electricity', from: 'Pixie' },
    }

    render(<PlanSummary plan={makePlan()} build={traitBuild} data={data} />)

    const trait = screen.getByTestId('plan-summary-trait')
    expect(trait).toHaveTextContent('Trait: Static Electricity — Pixie')
    expect(trait).toHaveTextContent('Pixie')
  })

  it('renders without crashing and omits the chart for an unknown target', () => {
    const unknownBuild: Build = { ...build, target: 'NotAPersona' }

    render(
      <PlanSummary
        plan={makePlan('NotAPersona')}
        build={unknownBuild}
        data={data}
      />,
    )

    expect(screen.getByTestId('plan-summary-name')).toHaveTextContent(
      'NotAPersona',
    )
    expect(screen.getByTestId('plan-summary-trait')).toHaveTextContent(
      'Trait: Unknown',
    )
    expect(
      screen.queryByRole('table', { name: 'Planned resistances' }),
    ).not.toBeInTheDocument()
  })
})
