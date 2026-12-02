import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../src/ui/App'
import PlanSteps, { YouNeed } from '../../src/ui/PlanSteps'
import { loadGameData } from '../../src/data/load'
import type { Step } from '../../src/engine/plan'
import type { Plan } from '../../src/engine/solver'

const data = loadGameData({ ownedDlc: [] })

const patra = data.skills.find((skill) => skill.name === 'Patra')!
const zio = data.skills.find((skill) => skill.name === 'Zio')!
const staticElectricity = data.traits.find(
  (trait) => trait.name === 'Static Electricity',
)!

const allSteps: Step[] = [
  {
    kind: 'obtain',
    persona: 'Pixie',
    levelTo: 3,
    learns: ['Patra'],
    holds: [],
  },
  {
    kind: 'obtain',
    persona: 'Agathion',
    levelTo: null,
    learns: [],
    holds: [],
  },
  {
    kind: 'fuse',
    ingredients: ['Agathion', 'Pixie'],
    result: 'Mandrake',
    inherit: ['Patra', 'Zio'],
    trait: { name: 'Static Electricity', from: 'Pixie' },
    skillsNeeded: 9,
    skillsHeld: 2,
    disputedInheritType: true,
  },
  {
    kind: 'card',
    skill: 'Zio',
    cardSources: zio.cardSources,
  },
  {
    kind: 'level',
    persona: 'Agathion',
    levelTo: 8,
    learns: ['Zio', 'Dodge Elec'],
  },
]

type ObtainStep = Extract<Step, { kind: 'obtain' }>
type NumberedStep = Exclude<Step, { kind: 'obtain' }>

const numberedSteps = allSteps.filter(
  (step): step is NumberedStep => step.kind !== 'obtain',
)

describe('PlanSteps', () => {
  it('renders fuse, card and level steps numbered from one', () => {
    render(<PlanSteps steps={numberedSteps} data={data} />)

    const list = screen.getByTestId('plan-steps')
    expect(list.tagName).toBe('OL')
    expect(list).not.toHaveAttribute('start')

    const items = screen.getAllByTestId('plan-step')
    expect(items).toHaveLength(numberedSteps.length)
    expect(items.map((item) => item.getAttribute('data-kind'))).toEqual([
      'fuse',
      'card',
      'level',
    ])
    expect(list.children[0]).toBe(items[0])
    expect(screen.getAllByTestId('plan-step-check')).toHaveLength(
      numberedSteps.length,
    )

    expect(items[0]).toHaveTextContent(
      /Fuse Agathion[\s\S]*Pixie[\s\S]*Mandrake[\s\S]*\. Inherit Patra, Zio\./,
    )
    expect(items[0]).toHaveTextContent(
      /Trait: Static Electricity from Pixie/,
    )
    expect(within(items[0]).getByText('Static Electricity')).toHaveAttribute(
      'title',
      staticElectricity.effect,
    )

    expect(
      within(items[0]).getByText(
        'The ingredients must hold 9 skills in total to inherit 2; add 7 more with skill cards or leveling first.',
      ),
    ).toBeInTheDocument()
    expect(
      within(items[0]).getByText(
        'Sources disagree on what Mandrake can inherit; check the fusion screen before committing.',
      ),
    ).toBeInTheDocument()

    expect(items[1]).toHaveTextContent('Use skill card: Zio.')
    expect(
      within(items[1]).getByText('Electric chair: Agathion'),
    ).toBeInTheDocument()

    expect(items[2]).toHaveTextContent(
      /Level Agathion[\s\S]*to Lv 8 to learn Zio, Dodge Elec\./,
    )
  })

  it('labels each checkbox with its step content and toggles it on activation', () => {
    render(<PlanSteps steps={numberedSteps} data={data} />)

    const item = screen.getAllByTestId('plan-step')[0]
    const checkbox = within(item).getByTestId('plan-step-check')

    const content = item.querySelector('.plan-step-content')
    expect(content).not.toBeNull()
    expect(checkbox).toHaveAttribute('aria-labelledby', content!.id)
    expect(checkbox).toHaveAccessibleName(/Fuse Agathion[\s\S]*Pixie[\s\S]*Mandrake/)
    expect(checkbox).not.toBeChecked()

    checkbox.focus()
    expect(document.activeElement).toBe(checkbox)

    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(item).toHaveClass('plan-step-done')

    fireEvent.click(checkbox)
    expect(checkbox).not.toBeChecked()
    expect(item).not.toHaveClass('plan-step-done')
  })

  it('clears ticks when a new plan object arrives', () => {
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

    const { rerender } = render(
      <PlanSteps steps={numberedSteps} data={data} plan={plan} />,
    )

    const item = screen.getAllByTestId('plan-step')[0]
    const checkbox = within(item).getByTestId('plan-step-check')
    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(item).toHaveClass('plan-step-done')

    rerender(
      <PlanSteps
        steps={numberedSteps}
        data={data}
        plan={{ ...plan, cost: 1 }}
      />,
    )

    expect(screen.getAllByTestId('plan-step-check')[0]).not.toBeChecked()
    expect(screen.getAllByTestId('plan-step')[0]).not.toHaveClass(
      'plan-step-done',
    )
  })

  it('places the steps above the fusion tree in the app', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })

    const row = screen.getAllByTestId('skill-row')[0]
    fireEvent.change(within(row).getByLabelText('Skill 1'), {
      target: { value: 'Patra' },
    })
    fireEvent.change(within(row).getByLabelText('Source for Patra'), {
      target: { value: 'persona:Pixie' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))

    const planSteps = screen.getByTestId('plan-steps')
    const planTree = screen.getByTestId('plan-tree')
    expect(
      planSteps.compareDocumentPosition(planTree) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })
})

describe('YouNeed', () => {
  it('describes leveled sources, base sources and plain partners without Obtain', () => {
    const steps: ObtainStep[] = [
      {
        kind: 'obtain',
        persona: 'Pixie',
        levelTo: 3,
        learns: ['Patra'],
        holds: [],
      },
      {
        kind: 'obtain',
        persona: 'Ananta',
        levelTo: null,
        learns: ['Defense Master'],
        holds: [],
      },
      {
        kind: 'obtain',
        persona: 'Agathion',
        levelTo: null,
        learns: [],
        holds: [],
      },
    ]

    render(<YouNeed steps={steps} data={data} />)

    const section = screen.getByTestId('plan-you-need')
    expect(section).toHaveTextContent('You need')
    expect(section).not.toHaveTextContent('Obtain')

    const items = screen.getAllByTestId('plan-need')
    expect(items.map((item) => item.getAttribute('data-persona'))).toEqual([
      'Pixie',
      'Ananta',
      'Agathion',
    ])

    expect(items[0]).toHaveTextContent(/Pixie[\s\S]*at Lv 3[\s\S]*knows Patra\./)

    const pixieLink = within(items[0]).getByRole('link', { name: /Pixie/ })
    expect(pixieLink).toHaveAttribute(
      'href',
      'https://chinhodado.github.io/persona5_calculator/indexRoyal.html#/persona/Pixie',
    )
    expect(pixieLink).toHaveAttribute('target', '_blank')
    expect(pixieLink).toHaveAttribute('rel', 'noreferrer')
    expect(pixieLink.textContent).toContain('↗')
    expect(pixieLink).toHaveAccessibleName(
      /Pixie[\s\S]*opens the reference calculator in a new tab/,
    )
    expect(within(items[0]).getByText('Patra')).toHaveAttribute(
      'title',
      patra.effect,
    )

    expect(items[1]).toHaveTextContent(/Ananta[\s\S]*knows Defense Master\./)

    expect(items[2]).toHaveTextContent('Agathion')
    expect(items[2]).not.toHaveTextContent('Obtain')
    expect(items[2].textContent).not.toMatch(/\.$/)
  })

  it('renders a held skill and a leveled learned skill on one entry', () => {
    render(
      <YouNeed
        steps={[
          {
            kind: 'obtain',
            persona: 'Pixie',
            levelTo: 3,
            learns: ['Patra'],
            holds: ['Agi'],
          },
        ]}
        data={data}
      />,
    )

    const item = screen.getByTestId('plan-need')
    expect(item).toHaveTextContent(/Your Pixie[\s\S]*that already has Agi\./)
    expect(item).toHaveTextContent('Level it to Lv 3 to learn Patra.')
  })

  it('says a held persona also knows its unleveled skills', () => {
    render(
      <YouNeed
        steps={[
          {
            kind: 'obtain',
            persona: 'Pixie',
            levelTo: null,
            learns: ['Patra'],
            holds: ['Agi'],
          },
        ]}
        data={data}
      />,
    )

    const item = screen.getByTestId('plan-need')
    expect(item).toHaveTextContent(/Your Pixie[\s\S]*that already has Agi\./)
    expect(item).toHaveTextContent('It also knows Patra.')
  })

  it('encodes persona names in reference links', () => {
    render(
      <YouNeed
        steps={[
          {
            kind: 'obtain',
            persona: 'Arsène',
            levelTo: null,
            learns: [],
            holds: [],
          },
        ]}
        data={data}
      />,
    )

    const link = screen.getByRole('link', { name: /Arsène/ })
    expect(link.getAttribute('href')).toContain('Ars%C3%A8ne')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
  })
})
