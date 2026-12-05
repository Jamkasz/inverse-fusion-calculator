import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import BuildForm from '../../src/ui/BuildForm'
import { formatCost, loadGameData } from '../../src/data/load'
import type { GameData, Persona } from '../../src/data/types'
import { sourceOptions } from '../../src/engine/build'
import type { Build } from '../../src/engine/build'
import { createFusion } from '../../src/engine/fusion'
import { buildRecipeIndex } from '../../src/engine/recipes'
import type { Recipe } from '../../src/engine/recipes'
import { skillReach } from '../../src/engine/reach'
import SkillRow from '../../src/ui/SkillRow'

const data = loadGameData({ ownedDlc: [] })
const recipes = buildRecipeIndex(
  data,
  createFusion(data, { allowRare: false }),
  null,
)

const HELD_OPTION_LABEL = 'A persona I own has it…'

function skillOf(name: string) {
  const found = data.skills.find((skill) => skill.name === name)
  if (!found) throw new Error(`Missing skill ${name}`)
  return found
}

function choosePersona(name: string) {
  fireEvent.change(screen.getByLabelText('Persona'), {
    target: { value: name },
  })
}

function changeSkill(position: number, value: string) {
  fireEvent.change(screen.getByLabelText(`Skill ${position}`), {
    target: { value },
  })
}

function rows(): HTMLElement[] {
  return screen.getAllByTestId('skill-row')
}

function skillInputValues(): string[] {
  return (screen.getAllByLabelText(/^Skill \d+$/) as HTMLInputElement[]).map(
    (input) => input.value,
  )
}

function lastOptionLabel(select: HTMLSelectElement): string | null {
  const options = Array.from(select.options)
  return options.length > 0 ? options[options.length - 1].textContent : null
}

function personaOptions(select: HTMLSelectElement): HTMLOptionElement[] {
  return Array.from(select.options).filter((option) =>
    option.value.startsWith('persona:'),
  )
}

describe('BuildForm', () => {
  it('prefills Agathion’s moveset with innate sources and full presentation', () => {
    render(<App />)
    choosePersona('Agathion')

    const list = rows()
    expect(list).toHaveLength(6)

    const expectedOrder = [
      'Dia',
      'Baisudi',
      'Lunge',
      'Rakukaja',
      'Zio',
      'Dodge Elec',
    ]

    expectedOrder.forEach((name, index) => {
      const row = list[index]
      expect(within(row).getByLabelText(`Skill ${index + 1}`)).toHaveValue(name)
      expect(within(row).getByTestId('skill-source')).toHaveValue('innate')
      expect(within(row).getByText(skillOf(name).effect)).toBeInTheDocument()

      const skill = skillOf(name)
      expect(within(row).getByTestId('skill-element')).toHaveTextContent(
        skill.element,
      )
      if (skill.element === 'passive') {
        expect(within(row).queryByTestId('skill-cost')).not.toBeInTheDocument()
      } else {
        expect(within(row).getByTestId('skill-cost')).toHaveTextContent(
          formatCost(skill),
        )
      }
    })

    expect(within(list[0]).getByTestId('skill-level')).toHaveTextContent('base')
    expect(within(list[4]).getByTestId('skill-level')).toHaveTextContent('Lv 7')
  })

  it('replaces the rows when the target changes', () => {
    render(<App />)
    choosePersona('Agathion')
    choosePersona('Neko Shogun')

    const list = rows()
    expect(list).toHaveLength(7)
    expect(within(list[0]).getByLabelText('Skill 1')).toHaveValue('Psio')
    for (const row of list) {
      expect(within(row).getByTestId('skill-source')).toHaveValue('innate')
    }
  })

  it('offers a unique target-owned skill in the skill suggestions', () => {
    const yoshitsune = data.personas.find(
      (persona) => persona.name === 'Yoshitsune',
    )
    if (!yoshitsune) throw new Error('Missing Yoshitsune')

    render(
      <BuildForm
        persona={yoshitsune}
        data={data}
        recipes={recipes}
        onChange={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByLabelText('Skill 1'), {
      target: { value: 'Hassou' },
    })
    expect(
      screen.getByRole('option', { name: /Hassou Tobi/ }),
    ).toBeInTheDocument()

    const sourceLabels = screen
      .getAllByTestId('skill-source')
      .flatMap((element) =>
        Array.from((element as HTMLSelectElement).options).map(
          (option) => option.textContent,
        ),
      )
    expect(sourceLabels).not.toContain('Hassou Tobi')
  })

  it('removes innate and offers persona sources for an inherited skill', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Absorb Bless')

    const row = rows()[0]
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    const optionValues = Array.from(select.options).map((option) => option.value)
    const optionLabels = Array.from(select.options).map(
      (option) => option.textContent,
    )

    expect(optionValues).not.toContain('innate')
    expect(optionLabels).not.toContain('Innate')
    expect(
      optionLabels.some((label) => label?.startsWith('Cybele (Lv 87)')),
    ).toBe(true)
    expect(
      optionLabels.some((label) => label?.startsWith('Vohu Manah (Lv 82)')),
    ).toBe(true)

    const first = sourceOptions(data, 'Agathion', 'Absorb Bless')[0]
    expect(first.kind).toBe('persona')
    expect(select.value).toBe(
      first.kind === 'persona' ? `persona:${first.persona}` : '',
    )
    expect(
      within(row).getByRole('option', { name: /Cybele/ }),
    ).toBeInTheDocument()
  })

  it('explains a unique skill and still offers the held option', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Hassou Tobi')

    const row = rows()[0]
    expect(within(row).getByTestId('source-reason')).toHaveTextContent(
      'unique to Yoshitsune',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
  })

  it('explains an element the target cannot inherit and still offers held', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Vacuum Wave')

    const row = rows()[0]
    expect(within(row).getByTestId('source-reason')).toHaveTextContent(
      'Agathion cannot inherit Wind skills',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
  })

  it('offers Skill card for Zio and lists the normal electric chair source', () => {
    render(<App />)
    choosePersona('Agathion')

    const row = rows()[4]
    const select = within(row).getByLabelText(
      'Source for Zio',
    ) as HTMLSelectElement
    expect(
      Array.from(select.options).map((option) => option.textContent),
    ).toContain('Skill card')

    fireEvent.change(select, { target: { value: 'card' } })

    const list = within(row).getByTestId('card-source-list')
    expect(within(list).getByText('Electric chair: Agathion')).toBeInTheDocument()
    expect(
      within(list).getAllByTestId('card-source-group'),
    ).toHaveLength(1)

    fireEvent.change(select, { target: { value: 'innate' } })

    expect(within(row).queryByTestId('card-source-list')).not.toBeInTheDocument()
  })

  it('defaults Mazio to the card and shows only the alarm chair source', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Mazio')

    const row = rows()[0]
    expect(within(row).getByTestId('skill-source')).toHaveValue('card')
    const list = within(row).getByTestId('card-source-list')
    expect(
      within(list).getByText('Electric chair during fusion alarm: Agathion'),
    ).toBeInTheDocument()
    expect(
      within(list).queryByText('Electric chair: Agathion'),
    ).not.toBeInTheDocument()
    expect(within(list).getAllByTestId('card-source-group')).toHaveLength(1)
  })

  it('defaults Brain Buster to the card and shows only its negotiation source', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Brain Buster')

    const row = rows()[0]
    expect(within(row).getByTestId('skill-source')).toHaveValue('card')
    const list = within(row).getByTestId('card-source-list')
    expect(
      within(list).getByText('Negotiation: Monk of the Valley (Kurama Tengu)'),
    ).toBeInTheDocument()
    expect(within(list).queryByText(/Electric chair/)).not.toBeInTheDocument()
    expect(within(list).getAllByTestId('card-source-group')).toHaveLength(1)
  })

  it('shows both alarm and negotiation groups for Abysmal Surge', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Abysmal Surge')

    const row = rows()[0]
    expect(within(row).getByTestId('skill-source')).toHaveValue('card')
    const list = within(row).getByTestId('card-source-list')
    expect(
      within(list).getByText('Electric chair during fusion alarm: Loa'),
    ).toBeInTheDocument()
    expect(
      within(list).getByText('Negotiation: Awakened God (Arahabaki)'),
    ).toBeInTheDocument()
    expect(within(list).queryByText('Electric chair: Loa')).not.toBeInTheDocument()
    expect(within(list).getAllByTestId('card-source-group')).toHaveLength(2)
  })

  it('shows the reference acquisition note even when only held is offered', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Almighty Amp')

    const row = rows()[0]
    expect(within(row).getByTestId('source-reason')).toHaveTextContent(
      'No persona learns this skill',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
    expect(within(row).getByTestId('acquisition-note')).toHaveTextContent(
      'Reference notes: Network Fusion',
    )
  })

  it('shows a Fusion Mutation reference note too', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Attract')

    const row = rows()[0]
    expect(within(row).getByTestId('source-reason')).toHaveTextContent(
      'No persona learns this skill',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
    expect(within(row).getByTestId('acquisition-note')).toHaveTextContent(
      'Reference notes: Fusion Mutation',
    )
  })

  it('caps the moveset at eight rows', () => {
    render(<App />)
    choosePersona('Agathion')
    expect(rows()).toHaveLength(6)

    // Each "Add skill" opens the skill library, so keep one reference to the
    // button instead of re-querying the enlarged document.
    const add = screen.getByRole('button', { name: 'Add skill' })
    fireEvent.click(add)
    fireEvent.click(add)
    expect(rows()).toHaveLength(8)

    expect(add).toBeDisabled()
    fireEvent.click(add)
    expect(rows()).toHaveLength(8)
  })

  it('lists skills beyond eight as chips and adds them into a free row', () => {
    const agathion = data.personas.find((persona) => persona.name === 'Agathion')
    if (!agathion) throw new Error('Missing Agathion')

    const nineSkills = [
      'Dia',
      'Baisudi',
      'Lunge',
      'Rakukaja',
      'Zio',
      'Dodge Elec',
      'Agi',
      'Bufu',
      'Psio',
    ]
    const synthetic: Persona = {
      ...agathion,
      name: 'Test Persona',
      skills: Object.fromEntries(nineSkills.map((name, index) => [name, index])),
    }
    const cloned: GameData = {
      ...data,
      personas: [...data.personas, synthetic],
    }

    render(
      <BuildForm
        persona={synthetic}
        data={cloned}
        recipes={recipes}
        onChange={vi.fn()}
      />,
    )

    expect(rows()).toHaveLength(8)
    const chip = screen.getByRole('button', { name: 'Psio' })
    expect(chip).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Dia' }))
    expect(rows()).toHaveLength(7)
    expect(screen.getByRole('button', { name: 'Psio' })).not.toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Psio' }))
    expect(rows()).toHaveLength(8)
    expect(skillInputValues()).toContain('Psio')
    expect(
      screen.queryByRole('button', { name: 'Psio' }),
    ).not.toBeInTheDocument()
  })

  it('reports the build and uses the first valid source after an edit', async () => {
    const agathion = data.personas.find((persona) => persona.name === 'Agathion')
    if (!agathion) throw new Error('Missing Agathion')

    const onChange = vi.fn()
    render(
      <BuildForm
        persona={agathion}
        data={data}
        recipes={recipes}
        onChange={onChange}
      />,
    )

    const nativeNames = ['Dia', 'Baisudi', 'Lunge', 'Rakukaja', 'Zio', 'Dodge Elec']
    const expected: Build = {
      target: 'Agathion',
      skills: nativeNames.map((name) => ({
        name,
        source: { kind: 'innate' },
      })),
      trait: null,
    }

    await waitFor(() => {
      expect(onChange).toHaveBeenLastCalledWith(expected)
    })

    changeSkill(1, 'Absorb Bless')

    const firstSource = sourceOptions(data, 'Agathion', 'Absorb Bless')[0]
    const expectedAfterEdit: Build = {
      target: 'Agathion',
      skills: [
        { name: 'Absorb Bless', source: firstSource },
        ...nativeNames.slice(1).map((name) => ({
          name,
          source: { kind: 'innate' as const },
        })),
      ],
      trait: null,
    }

    await waitFor(() => {
      expect(onChange).toHaveBeenLastCalledWith(expectedAfterEdit)
    })
  })

  it('turns the held option into a persona input and reports the held source', async () => {
    const agathion = data.personas.find((persona) => persona.name === 'Agathion')
    if (!agathion) throw new Error('Missing Agathion')

    const onChange = vi.fn()
    render(
      <BuildForm
        persona={agathion}
        data={data}
        recipes={recipes}
        onChange={onChange}
      />,
    )

    const row = rows()[4]
    fireEvent.change(within(row).getByLabelText('Source for Zio'), {
      target: { value: 'held' },
    })

    const input = within(row).getByLabelText('Owned persona for Zio')
    fireEvent.change(input, { target: { value: 'Pixie' } })

    await waitFor(() => {
      const last = onChange.mock.calls.at(-1)?.[0] as Build | undefined
      expect(last?.skills).toContainEqual({
        name: 'Zio',
        source: { kind: 'held', persona: 'Pixie' },
      })
    })
  })

  it('counts inherited rows against the target capacity', () => {
    render(<App />)
    choosePersona('Agathion')

    fireEvent.change(screen.getByLabelText('Source for Zio'), {
      target: { value: 'persona:Pixie' },
    })

    expect(screen.getByTestId('inherited-counter')).toHaveTextContent(
      'Inherited: 1 of 4',
    )
  })

  it('shows a row-level error for an invalid held skill', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Hassou Tobi')

    expect(
      within(rows()[0]).getByTestId('build-error'),
    ).toHaveTextContent('Hassou Tobi is unique and cannot be inherited')
  })

  it('always ends the source select with the held option', () => {
    render(<App />)
    choosePersona('Agathion')

    const select = within(rows()[0]).getByTestId(
      'skill-source',
    ) as HTMLSelectElement
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
  })

  it('labels the held input distinctly from the target persona picker', () => {
    render(<App />)
    choosePersona('Agathion')

    const row = rows()[4]
    fireEvent.change(within(row).getByLabelText('Source for Zio'), {
      target: { value: 'held' },
    })

    expect(within(row).getByLabelText('Owned persona for Zio')).toBeInTheDocument()
    expect(within(row).queryByLabelText('Persona')).not.toBeInTheDocument()
  })

  it('treats prototype names as unknown skills and keeps the held source', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'constructor')

    const row = rows()[0]
    expect(within(row).getByTestId('build-error')).toHaveTextContent(
      'Unknown skill: constructor',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(within(row).queryByTestId('skill-level')).not.toBeInTheDocument()
    expect(within(row).queryByText(/\[native code\]/)).not.toBeInTheDocument()
  })

  it('treats treasure-demon extra trait names as unknown skills', () => {
    render(<App />)
    choosePersona('Crystal Skull')
    changeSkill(1, 'Foul Stench')

    const row = rows()[0]
    expect(within(row).getByTestId('build-error')).toHaveTextContent(
      'Unknown skill: Foul Stench',
    )
    const select = within(row).getByTestId('skill-source') as HTMLSelectElement
    expect(select).toHaveValue('held')
    expect(within(row).queryByTestId('skill-level')).not.toBeInTheDocument()
  })

  it('shows the held persona input only while the held source is selected', () => {
    render(<App />)
    choosePersona('Agathion')

    const row = rows()[4]
    expect(
      within(row).queryByLabelText('Owned persona for Zio'),
    ).not.toBeInTheDocument()

    fireEvent.change(within(row).getByLabelText('Source for Zio'), {
      target: { value: 'held' },
    })
    expect(within(row).getByLabelText('Owned persona for Zio')).toBeInTheDocument()

    fireEvent.change(within(row).getByLabelText('Source for Zio'), {
      target: { value: 'innate' },
    })
    expect(
      within(row).queryByLabelText('Owned persona for Zio'),
    ).not.toBeInTheDocument()
  })

  it('annotates a persona source with its fusion distance', () => {
    render(<App />)
    choosePersona('Agathion')

    const select = screen.getByLabelText('Source for Zio') as HTMLSelectElement
    const labels = Array.from(select.options).map((option) => option.textContent)

    expect(labels).toContain('Pixie (base) · 1 fusion')
  })

  it('marks every persona source of an unreachable select as no route', () => {
    render(<App />)
    choosePersona('Flauros')
    changeSkill(1, 'Mabufudyne')

    const select = within(rows()[0]).getByTestId(
      'skill-source',
    ) as HTMLSelectElement
    const personas = personaOptions(select)

    expect(personas.length).toBeGreaterThan(0)
    for (const option of personas) {
      expect(option.textContent).toMatch(/ · no route$/)
      expect(option).toBeDisabled()
    }
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
  })

  it('lists reachable persona sources in ascending distance', () => {
    render(<App />)
    choosePersona('Abaddon')
    changeSkill(1, 'Mabufudyne')

    const select = within(rows()[0]).getByTestId(
      'skill-source',
    ) as HTMLSelectElement
    const distances = personaOptions(select).map((option) => {
      const source = option.value.slice('persona:'.length)
      return skillReach(data, recipes, 'Mabufudyne', source).get('Abaddon')
    })

    const reachable = distances.filter(
      (distance): distance is number => distance !== undefined,
    )
    const firstUnreachable = distances.indexOf(undefined)
    if (firstUnreachable !== -1) {
      expect(distances.slice(firstUnreachable).every((d) => d === undefined)).toBe(
        true,
      )
    }

    expect(reachable).toContain(1)
    expect(reachable).toContain(2)
    expect([...reachable].sort((a, b) => a - b)).toEqual(reachable)
    expect(distances.indexOf(2)).toBeGreaterThan(distances.lastIndexOf(1))
    expect(
      personaOptions(select).some((option) =>
        option.textContent?.endsWith(' · 2 fusions'),
      ),
    ).toBe(true)

    for (const option of personaOptions(select)) {
      const source = option.value.slice('persona:'.length)
      const distance = skillReach(data, recipes, 'Mabufudyne', source).get(
        'Abaddon',
      )
      if (distance === undefined) {
        expect(option).toBeDisabled()
      } else {
        expect(option).not.toBeDisabled()
      }
    }
  })

  it('annotates a held persona with the same fusion distance', async () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Agi')

    const row = rows()[0]
    fireEvent.change(within(row).getByLabelText('Source for Agi'), {
      target: { value: 'held' },
    })
    fireEvent.change(within(row).getByLabelText('Owned persona for Agi'), {
      target: { value: 'Pixie' },
    })

    await waitFor(() => {
      expect(within(row).getByTestId('held-reach')).toHaveTextContent(
        '· 1 fusion',
      )
    })
  })

  it('does not annotate an unknown or target held persona', () => {
    render(<App />)
    choosePersona('Agathion')
    changeSkill(1, 'Agi')

    const row = rows()[0]
    fireEvent.change(within(row).getByLabelText('Source for Agi'), {
      target: { value: 'held' },
    })
    const input = within(row).getByLabelText('Owned persona for Agi')

    fireEvent.change(input, { target: { value: 'Pix' } })
    expect(within(row).queryByTestId('held-reach')).not.toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'Agathion' } })
    expect(within(row).queryByTestId('held-reach')).not.toBeInTheDocument()
  })

  // Use synthetic data to pin the mixed reachable/unreachable ordering rule
  // directly, independent of whether the pinned data happens to contain such a
  // select.
  it('places reachable persona sources before unreachable ones in a mixed list', () => {
    const base = data.personas.find((persona) => persona.name === 'Pixie')
    if (!base) throw new Error('Missing Pixie')
    const pixie: Persona = base

    function persona(name: string, skills: Record<string, number>): Persona {
      return {
        ...pixie,
        name,
        skills,
        trait: 'Test Trait',
        inherits: 'Almighty',
        special: false,
        rare: false,
        dlc: false,
      }
    }

    const targetPersona = persona('Test Target', {})
    const reachOne = persona('Reach One', { 'Test Skill': 0 })
    const reachTwo = persona('Reach Two', { 'Test Skill': 0 })
    const filler = persona('Filler', {})

    const testSkill = {
      name: 'Test Skill',
      element: 'almighty',
      effect: 'Synthetic skill',
      cost: null,
      unique: false,
      personas: {},
      cardSources: { chair: [], chairAlarm: [], negotiation: [] },
      acquisitionNote: null,
    }
    const syntheticData: GameData = {
      ...data,
      personas: [targetPersona, reachOne, reachTwo, filler],
      skills: [testSkill],
      traits: [],
    }
    const syntheticRecipes = new Map<string, Recipe[]>([
      [
        'Test Target',
        [{ result: 'Test Target', ingredients: ['Reach One', 'Filler'], cost: 0 }],
      ],
      ['Reach One', []],
      ['Reach Two', []],
      ['Filler', []],
    ])

    render(
      <SkillRow
        position={1}
        row={{
          id: 1,
          skill: 'Test Skill',
          source: { kind: 'persona', persona: 'Reach One' },
        }}
        persona={targetPersona}
        data={syntheticData}
        otherSkills={[]}
        errors={[]}
        reachFor={(skill, source) =>
          skillReach(syntheticData, syntheticRecipes, skill, source)
        }
        onSkillChange={vi.fn()}
        onSourceChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    )

    const select = screen.getByTestId('skill-source') as HTMLSelectElement
    const labels = personaOptions(select).map((option) => option.textContent)

    expect(labels).toEqual([
      'Reach One (base) · 1 fusion',
      'Reach Two (base) · no route',
    ])
  })

  it('groups source options with optgroups and the held label', () => {
    render(<App />)
    choosePersona('Agathion')

    // Zio offers an innate source, a skill card and persona sources.
    const select = within(rows()[4]).getByTestId(
      'skill-source',
    ) as HTMLSelectElement
    const groupLabels = Array.from(select.querySelectorAll('optgroup')).map(
      (group) => group.getAttribute('label'),
    )
    expect(groupLabels).toEqual([
      'This persona',
      'Inherit from',
      'Already owned',
    ])
    expect(lastOptionLabel(select)).toBe(HELD_OPTION_LABEL)
    expect(HELD_OPTION_LABEL).toBe('A persona I own has it…')
  })

  it('shows an origin badge that follows the selected source kind', () => {
    render(<App />)
    choosePersona('Agathion')

    expect(within(rows()[0]).getByTestId('origin-badge')).toHaveTextContent(
      'Innate',
    )

    const row = rows()[4]
    const select = within(row).getByLabelText(
      'Source for Zio',
    ) as HTMLSelectElement

    fireEvent.change(select, { target: { value: 'card' } })
    let badge = within(row).getByTestId('origin-badge')
    expect(badge).toHaveTextContent('Card')
    expect(badge.className).toContain('skill-origin-card')

    fireEvent.change(select, { target: { value: 'persona:Pixie' } })
    badge = within(row).getByTestId('origin-badge')
    expect(badge).toHaveTextContent('Inherited')
    expect(badge.className).toContain('skill-origin-persona')

    fireEvent.change(select, { target: { value: 'held' } })
    badge = within(row).getByTestId('origin-badge')
    expect(badge).toHaveTextContent('Owned')
    expect(badge.className).toContain('skill-origin-held')
  })

  it('omits the cost chip for passive skills but keeps it for active ones', () => {
    render(<App />)
    choosePersona('Agathion')

    const dodge = rows()[5]
    expect(within(dodge).getByTestId('skill-element')).toHaveTextContent(
      'passive',
    )
    expect(within(dodge).queryByTestId('skill-cost')).not.toBeInTheDocument()
    expect(within(rows()[0]).getByTestId('skill-cost')).toBeInTheDocument()
  })

  it('renders the remove button as an icon with a stable accessible name', () => {
    render(<App />)
    choosePersona('Agathion')

    const remove = within(rows()[0]).getByRole('button', {
      name: 'Remove Dia',
    })
    expect(remove).toHaveTextContent('×')
  })

  it('lays the skill row out as a main line and a meta line', () => {
    render(<App />)
    choosePersona('Agathion')

    const row = rows()[0]
    const main = row.querySelector('.skill-heading-main')
    const meta = row.querySelector('.skill-heading-meta')
    expect(main).not.toBeNull()
    expect(meta).not.toBeNull()

    // The origin badge now sits beside the effect text, not on the name line.
    const effect = row.querySelector('.skill-effect')
    expect(effect).not.toBeNull()
    const badge = within(row).getByTestId('origin-badge')
    expect(badge).toHaveTextContent('Innate')
    expect(badge.className).toContain('skill-origin-innate')
    expect(effect as HTMLElement).toContainElement(badge)
    expect(
      within(main as HTMLElement).queryByTestId('origin-badge'),
    ).not.toBeInTheDocument()

    // Picker, Browse and remove share the main line.
    expect(
      within(main as HTMLElement).getByLabelText('Skill 1'),
    ).toBeInTheDocument()
    expect(
      within(main as HTMLElement).getByRole('button', {
        name: 'Browse skills',
      }),
    ).toBeInTheDocument()
    expect(
      within(main as HTMLElement).getByRole('button', { name: 'Remove Dia' }),
    ).toBeInTheDocument()

    // Level, element, cost and source stay inside the same row, on the meta line.
    expect(
      within(meta as HTMLElement).getByTestId('skill-level'),
    ).toHaveTextContent('base')
    expect(
      within(meta as HTMLElement).getByTestId('skill-element'),
    ).toHaveTextContent(skillOf('Dia').element)
    expect(
      within(meta as HTMLElement).getByTestId('skill-cost'),
    ).toBeInTheDocument()
    expect(
      within(meta as HTMLElement).getByTestId('skill-source'),
    ).toHaveValue('innate')
  })

  it('renders an aria-hidden header line above the skill list', () => {
    render(<App />)
    choosePersona('Agathion')

    const header = screen.getByTestId('skill-grid-header')
    expect(header).toHaveAttribute('aria-hidden', 'true')
    for (const label of ['Skill', 'Type', 'Cost', 'Learns', 'Source']) {
      expect(
        within(header).getByText(label, { exact: false }),
      ).toBeInTheDocument()
    }
    expect(header.querySelectorAll(':scope > span')).toHaveLength(7)
  })

  it('tints persona and held rows but not innate ones', () => {
    render(<App />)
    choosePersona('Agathion')

    const innateRow = rows()[4]
    expect(innateRow.className).toContain('skill-row-origin-innate')
    expect(innateRow.className).not.toContain('skill-row-origin-persona')

    const select = within(innateRow).getByLabelText(
      'Source for Zio',
    ) as HTMLSelectElement

    fireEvent.change(select, { target: { value: 'persona:Pixie' } })
    let row = rows()[4]
    expect(row.className).toContain('skill-row-origin-persona')

    fireEvent.change(select, { target: { value: 'held' } })
    row = rows()[4]
    expect(row.className).toContain('skill-row-origin-held')
  })

  it('renders only the main line for an empty skill row', () => {
    const agathion = data.personas.find((persona) => persona.name === 'Agathion')
    if (!agathion) throw new Error('Missing Agathion')

    render(
      <SkillRow
        position={1}
        row={{ id: 1, skill: '', source: { kind: 'innate' } }}
        persona={agathion}
        data={data}
        otherSkills={[]}
        errors={[]}
        reachFor={() => new Map()}
        onSkillChange={vi.fn()}
        onSourceChange={vi.fn()}
        onRemove={vi.fn()}
      />,
    )

    const row = screen.getByTestId('skill-row')
    expect(row.querySelector('.skill-heading-main')).not.toBeNull()
    expect(row.querySelector('.skill-heading-meta')).toBeNull()
    expect(within(row).queryByTestId('origin-badge')).not.toBeInTheDocument()
    expect(within(row).queryByTestId('skill-source')).not.toBeInTheDocument()
  })

  it('exposes Browse as a native keyboard button that still fills the row', () => {
    render(<App />)
    choosePersona('Agathion')

    const row = rows()[0]
    const browse = within(row).getByRole('button', { name: 'Browse skills' })
    expect(browse.textContent?.trim()).toBe('Browse')
    expect(browse.tagName).toBe('BUTTON')
    expect(browse).toHaveAttribute('type', 'button')

    browse.focus()
    expect(browse).toHaveFocus()
    fireEvent.click(browse)

    expect(screen.getByTestId('library')).toHaveAttribute('open')
    const libraryRow = screen
      .getAllByTestId('skill-library-row')
      .find((entry) => entry.getAttribute('data-name') === 'Arms Master')
    if (!libraryRow) throw new Error('Missing Arms Master in the skill library')
    fireEvent.click(libraryRow)

    expect(screen.getByLabelText('Skill 1')).toHaveValue('Arms Master')
  })

  it('moves the inherited counter into the moveset heading with assistive text', () => {
    render(<App />)
    choosePersona('Agathion')

    fireEvent.change(screen.getByLabelText('Source for Zio'), {
      target: { value: 'persona:Pixie' },
    })

    const counter = screen.getByTestId('inherited-counter')
    expect(counter).toHaveTextContent('Inherited: 1 of 4')
    expect(counter).toHaveAttribute('aria-live', 'polite')

    const heading = screen.getByRole('heading', { name: /Moveset/ })
    expect(heading.textContent).toContain('Moveset — Inherited 1 of 4')
  })

  it('resets the moveset to the persona’s own skills after a confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    try {
      render(<App />)
      choosePersona('Agathion')

      changeSkill(1, 'Agi')

      fireEvent.click(screen.getByRole('button', { name: 'Browse traits' }))
      const inheritedTrait = screen
        .getAllByTestId('trait-row')
        .find((row) => row.getAttribute('data-name') !== 'own')
      if (!inheritedTrait) throw new Error('No inheritable trait offered')
      fireEvent.click(inheritedTrait)
      expect(screen.getByTestId('trait-effect')).not.toHaveTextContent(
        'Reduces susceptibility to ailments',
      )

      fireEvent.click(screen.getByRole('button', { name: 'Reset moveset' }))

      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(skillInputValues()).toEqual([
        'Dia',
        'Baisudi',
        'Lunge',
        'Rakukaja',
        'Zio',
        'Dodge Elec',
      ])
      // The own trait is restored: its effect and the keep-own placeholder.
      expect(screen.getByTestId('trait-effect')).toHaveTextContent(
        'Reduces susceptibility to ailments',
      )
      expect(screen.getByLabelText('Trait')).toHaveValue('')
    } finally {
      confirmSpy.mockRestore()
    }
  })

  it('does not prompt when Reset moveset would change nothing', () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    try {
      render(<App />)
      choosePersona('Agathion')

      const before = skillInputValues()
      fireEvent.click(screen.getByRole('button', { name: 'Reset moveset' }))

      expect(confirmSpy).not.toHaveBeenCalled()
      expect(skillInputValues()).toEqual(before)
    } finally {
      confirmSpy.mockRestore()
    }
  })

  it('keeps the edited moveset when the Reset confirm is cancelled', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    try {
      render(<App />)
      choosePersona('Agathion')

      changeSkill(1, 'Agi')
      fireEvent.click(screen.getByRole('button', { name: 'Reset moveset' }))

      expect(confirmSpy).toHaveBeenCalledTimes(1)
      expect(screen.getByLabelText('Skill 1')).toHaveValue('Agi')
    } finally {
      confirmSpy.mockRestore()
    }
  })

  it('exposes Reset moveset as a keyboard-reachable native button', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    try {
      render(<App />)
      choosePersona('Agathion')

      const reset = screen.getByRole('button', { name: 'Reset moveset' })
      expect(reset.tagName).toBe('BUTTON')
      expect(reset).toHaveAttribute('type', 'button')

      reset.focus()
      expect(reset).toHaveFocus()
      fireEvent.click(reset)
      expect(confirmSpy).not.toHaveBeenCalled()
    } finally {
      confirmSpy.mockRestore()
    }
  })
})
