import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import TraitPicker from '../../src/ui/TraitPicker'
import { loadGameData } from '../../src/data/load'
import type { Build, BuildError } from '../../src/engine/build'
import { createFusion } from '../../src/engine/fusion'
import { buildRecipeIndex } from '../../src/engine/recipes'
import { offeredTraits, traitSources } from '../../src/ui/TraitLibrary'

const data = loadGameData({ ownedDlc: [] })
const recipes = buildRecipeIndex(
  data,
  createFusion(data, { allowRare: false }),
  null,
)
const allDlcData = loadGameData({ ownedDlc: data.dlcGroups.flat() })
const allDlcRecipes = buildRecipeIndex(
  allDlcData,
  createFusion(allDlcData, { allowRare: false }),
  null,
)

const agathion = data.personas.find((entry) => entry.name === 'Agathion')
if (!agathion) throw new Error('Missing Agathion')

function choosePersona(name: string) {
  fireEvent.change(screen.getByLabelText('Persona'), {
    target: { value: name },
  })
}

function traitInput(): HTMLInputElement {
  return screen.getByLabelText('Trait') as HTMLInputElement
}

function sourceSelect(): HTMLSelectElement {
  return screen.getByLabelText('Trait source') as HTMLSelectElement
}

function openTraitLibrary(): HTMLElement {
  const browse = screen.getByRole('button', { name: 'Browse traits' })
  fireEvent.click(browse)
  return browse
}

function traitRow(name: string): HTMLElement {
  const found = screen
    .getAllByTestId('trait-row')
    .find((row) => row.getAttribute('data-name') === name)
  if (!found) throw new Error(`Missing trait row ${name}`)
  return found
}

function traitRowNames(): string[] {
  return screen
    .getAllByTestId('trait-row')
    .map((row) => row.getAttribute('data-name') ?? '')
}

/** Controlled harness, so the committed value and onChange can be inspected. */
function Harness({
  onChange,
}: {
  onChange: (trait: Build['trait']) => void
}) {
  const [trait, setTrait] = useState<Build['trait']>(null)
  return (
    <TraitPicker
      persona={agathion!}
      data={data}
      recipes={recipes}
      value={trait}
      onChange={(next) => {
        setTrait(next)
        onChange(next)
      }}
      errors={[]}
    />
  )
}

describe('TraitPicker', () => {
  it('defaults to keeping the target’s own trait and shows its effect', () => {
    render(<App />)
    choosePersona('Agathion')

    expect(traitInput()).toHaveValue('')
    expect(traitInput().placeholder).toBe('Keep own (Rare Antibody)')
    expect(screen.getByTestId('trait-effect')).toHaveTextContent(
      'Reduces susceptibility to ailments',
    )

    openTraitLibrary()
    const rows = screen.getAllByTestId('trait-row')
    expect(rows[0]).toHaveAttribute('data-name', 'own')
    expect(rows[0]).toHaveTextContent('Keep own (Rare Antibody)')
  })

  it('resets to the new target’s own trait when the target changes', () => {
    render(<App />)
    choosePersona('Agathion')
    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    choosePersona('Neko Shogun')

    expect(traitInput()).toHaveValue('')
    expect(traitInput().placeholder).toBe('Keep own (Pinch Anchor)')
    expect(screen.getByTestId('trait-effect')).toHaveTextContent(
      'Allows use of ambush-only skills after Baton Pass',
    )
  })

  it('does not list a trait whose only owners are unavailable DLC personas', () => {
    render(<App />)
    choosePersona('Agathion')

    openTraitLibrary()
    expect(traitRowNames()).not.toContain('God Maker')
  })

  it('excludes DLC-only and rare-only traits even when their owners exist', () => {
    render(
      <TraitPicker
        persona={agathion!}
        data={allDlcData}
        recipes={allDlcRecipes}
        value={null}
        onChange={vi.fn()}
        errors={[]}
      />,
    )

    openTraitLibrary()
    const names = traitRowNames()
    expect(names).not.toContain('God Maker')
    expect(names).not.toContain('Ultimate Vessel')
  })

  it('lists passing owners of the chosen trait annotated by trait reach', () => {
    render(<App />)
    choosePersona('Agathion')

    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    const select = sourceSelect()
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'Pixie',
      'Mothman',
      'Oberon',
      'Queen Mab',
    ])
    expect(
      Array.from(select.options).map((option) => option.textContent),
    ).toEqual([
      'Pixie · 1 fusion',
      'Mothman · 3 fusions',
      'Oberon · 3 fusions',
      'Queen Mab · 3 fusions',
    ])
    expect(select).toHaveValue('Pixie')
    expect(screen.getByTestId('trait-effect')).toHaveTextContent(
      'Increases chance of inflicting Shock on downed foes',
    )
  })

  it('solves a trait-only build and tells the plan whose trait to take', async () => {
    render(<App />)
    choosePersona('Agathion')

    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    const solve = screen.getByRole('button', { name: 'Solve' })
    await waitFor(() => expect(solve).not.toBeDisabled())
    fireEvent.click(solve)

    const steps = screen.getByTestId('plan-steps')
    expect(steps.textContent).toContain(
      "Trait: take Pixie's Static Electricity",
    )
  })

  it('renders trait validation errors next to the picker', () => {
    const errors: BuildError[] = [
      {
        code: 'TRAIT_SOURCE_MISMATCH',
        message: "Pixie's own trait is Static Electricity, not Rare Antibody",
      },
    ]

    render(
      <TraitPicker
        persona={agathion!}
        data={data}
        recipes={recipes}
        value={{ name: 'Rare Antibody', from: 'Pixie' }}
        onChange={vi.fn()}
        errors={errors}
      />,
    )

    expect(screen.getByTestId('trait-errors')).toHaveTextContent(
      "Pixie's own trait is Static Electricity, not Rare Antibody",
    )
  })

  it('picks the nearest owner and reports { name, from }', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({
      name: 'Static Electricity',
      from: 'Pixie',
    })
  })

  it('reports the chosen source when the Trait source select changes', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    fireEvent.change(sourceSelect(), { target: { value: 'Mothman' } })

    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith({
      name: 'Static Electricity',
      from: 'Mothman',
    })
  })

  it('typing an exact trait name matches picking its library row', () => {
    const typed = vi.fn()
    const { unmount } = render(<Harness onChange={typed} />)

    fireEvent.change(traitInput(), {
      target: { value: 'Static Electricity' },
    })

    expect(typed).toHaveBeenCalledTimes(1)
    const typedPayload = typed.mock.calls[0][0]
    unmount()

    const clicked = vi.fn()
    render(<Harness onChange={clicked} />)
    openTraitLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    expect(clicked).toHaveBeenCalledTimes(1)
    expect(typedPayload).toEqual(clicked.mock.calls[0][0])
    expect(typedPayload).toEqual({
      name: 'Static Electricity',
      from: 'Pixie',
    })
  })

  it('picks Keep own with null', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    openTraitLibrary()
    fireEvent.click(traitRow('own'))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it('narrows trait rows when the library search is used', () => {
    render(<App />)
    choosePersona('Agathion')
    openTraitLibrary()

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'blood' },
    })

    // Hand-checked against the real no-DLC data: every offered trait name that
    // contains "blood" (case-insensitive) for Agathion. No trait is literally
    // named "Bloodline", so there is nothing extra to assert here.
    const expectedBloodNames = [
      'Atomic Bloodline',
      'Blessed Bloodline',
      'Bloodstained Eyes',
      'Cold-Blooded',
      'Cursed Bloodline',
      'Electric Bloodline',
      'Frigid Bloodline',
      'Heated Bloodline',
      'Linked Bloodline',
      'Psychic Bloodline',
      'Relief Bloodline',
      'Savior Bloodline',
      'Wind Bloodline',
    ]
    const offeredNames = offeredTraits(data, agathion!).map(
      (trait) => trait.name,
    )
    expect(expectedBloodNames.length).toBeLessThan(offeredNames.length)
    for (const name of expectedBloodNames) {
      expect(offeredNames).toContain(name)
    }

    const actual = traitRowNames().filter((name) => name !== 'own')
    expect(new Set(actual)).toEqual(new Set(expectedBloodNames))
    expect(screen.getAllByTestId('trait-row')[0]).toHaveAttribute(
      'data-name',
      'own',
    )
  })

  it('picks a focused trait row with Enter', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    openTraitLibrary()
    const row = traitRow('Static Electricity')
    row.focus()
    fireEvent.keyDown(row, { key: 'Enter' })

    const expectedFrom =
      traitSources(data, recipes, agathion!, 'Static Electricity')[0]?.name ??
      ''
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith({
      name: 'Static Electricity',
      from: expectedFrom,
    })
  })
})
