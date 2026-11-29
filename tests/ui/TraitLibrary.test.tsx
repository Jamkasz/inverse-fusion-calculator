import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadGameData } from '../../src/data/load'
import type { GameData, Persona, Skill } from '../../src/data/types'
import type { Build } from '../../src/engine/build'
import { createFusion } from '../../src/engine/fusion'
import { buildRecipeIndex } from '../../src/engine/recipes'
import type { Recipe } from '../../src/engine/recipes'
import TraitLibrary from '../../src/ui/TraitLibrary'
import {
  distanceSuffix,
  keepOwnLabel,
  offeredTraits,
  passingTraitOwners,
  traitSources,
} from '../../src/ui/TraitLibrary'
import { matchNames } from '../../src/ui/search'

const data = loadGameData({ ownedDlc: [] })
const recipes = buildRecipeIndex(
  data,
  createFusion(data, { allowRare: false }),
  null,
)

const agathion = data.personas.find((entry) => entry.name === 'Agathion')!

type LibraryOverrides = {
  data?: GameData
  persona?: Persona
  recipes?: Map<string, Recipe[]>
  onPick?: (trait: Build['trait']) => void
  onClose?: () => void
}

function renderLibrary(overrides: LibraryOverrides = {}) {
  const onPick = vi.fn()
  const onClose = vi.fn()
  render(
    <TraitLibrary
      data={data}
      persona={agathion}
      recipes={recipes}
      onPick={onPick}
      onClose={onClose}
      {...overrides}
    />,
  )
  return { onPick, onClose }
}

function dialog(): HTMLElement {
  return screen.getByTestId('library')
}

function rows(): HTMLElement[] {
  return screen.queryAllByTestId('trait-row')
}

function rowNames(): string[] {
  return rows().map((row) => row.getAttribute('data-name') ?? '')
}

function traitRow(name: string): HTMLElement {
  const found = rows().find((row) => row.getAttribute('data-name') === name)
  if (!found) throw new Error(`Missing trait row ${name}`)
  return found
}

function expectedPick(target: Persona, traitName: string) {
  const sources = traitSources(data, recipes, target, traitName)
  const nearest = sources.find((source) => source.distance !== undefined)
  return { name: traitName, from: (nearest ?? sources[0])?.name ?? '' }
}

// Deterministically scanned from the real data: Crystal Skull is offered every
// passing owner's trait but none of those owners can route back to it.
const NO_ROUTE_PAIR = { persona: 'Crystal Skull', trait: 'Ailment Hunter' }

function personaNamed(name: string): Persona {
  const found = data.personas.find((entry) => entry.name === name)
  if (!found) throw new Error(`Missing persona ${name}`)
  return found
}

function traitNamed(name: string): Skill {
  const found = data.traits.find((entry) => entry.name === name)
  if (!found) throw new Error(`Missing trait ${name}`)
  return found
}

describe('TraitLibrary helpers', () => {
  it('keeps the old labels and distance wording', () => {
    expect(keepOwnLabel(agathion)).toBe(`Keep own (${agathion.trait})`)
    expect(distanceSuffix(undefined)).toBe(' · no route')
    expect(distanceSuffix(0)).toBe(' · 0 fusions')
    expect(distanceSuffix(1)).toBe(' · 1 fusion')
    expect(distanceSuffix(3)).toBe(' · 3 fusions')
  })

  it('resolves passing owners and sorts sources nearest-first', () => {
    const sources = traitSources(data, recipes, agathion, 'Static Electricity')
    expect(sources.length).toBeGreaterThan(0)
    expect(sources[0].name).toBe('Pixie')

    const distances = sources.map((source) =>
      source.distance === undefined ? Infinity : source.distance,
    )
    expect(distances).toEqual([...distances].sort((a, b) => a - b))

    for (const source of sources) {
      expect(
        passingTraitOwners(data, agathion, 'Static Electricity').some(
          (owner) => owner.name === source.name,
        ),
      ).toBe(true)
    }
  })
})

describe('TraitLibrary', () => {
  it('lists 59 rows for Agathion, with Keep own first and its effect', () => {
    renderLibrary()

    expect(rows()).toHaveLength(59)
    expect(offeredTraits(data, agathion)).toHaveLength(58)

    const first = rows()[0]
    expect(first).toHaveAttribute('data-name', 'own')
    expect(first).toHaveAttribute('data-keep-own', 'true')

    const ownEffect =
      data.traits.find((trait) => trait.name === agathion.trait)?.effect ?? ''
    expect(first).toHaveTextContent(keepOwnLabel(agathion))
    expect(first).toHaveTextContent(ownEffect)
    expect(first.querySelector('p')).toBeNull()
    expect(first.querySelector('ul, li')).toBeNull()
    expect(first.querySelector('span.library-row-effect')).not.toBeNull()
  })

  it('hides the group list for the single group', () => {
    renderLibrary()

    expect(screen.queryAllByTestId('group-button')).toHaveLength(0)
    expect(screen.getByTestId('group-heading')).toHaveAttribute(
      'data-group-id',
      'all',
    )
    expect(rows().length).toBeGreaterThan(0)
  })

  it('searches traits by name while keeping Keep own first', () => {
    renderLibrary()

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'blood' },
    })

    const expected = matchNames(offeredTraits(data, agathion), 'blood')
    const actual = rowNames().filter((name) => name !== 'own')
    expect(new Set(actual)).toEqual(new Set(expected.map((trait) => trait.name)))
    expect(rows()[0]).toHaveAttribute('data-name', 'own')
  })

  it('picks the nearest reachable owner for a chosen trait', () => {
    const expected = expectedPick(agathion, 'Static Electricity')
    expect(expected.from).toBe('Pixie')

    const { onPick, onClose } = renderLibrary()
    fireEvent.click(traitRow('Static Electricity'))

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith(expected)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).not.toHaveAttribute('open')
  })

  it('picks Keep own with null and closes', () => {
    const { onPick, onClose } = renderLibrary()
    fireEvent.click(traitRow('own'))

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith(null)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).not.toHaveAttribute('open')
  })

  it('still offers a trait whose owners all have no route', () => {
    const target = personaNamed(NO_ROUTE_PAIR.persona)
    const trait = traitNamed(NO_ROUTE_PAIR.trait)

    const sources = traitSources(data, recipes, target, trait.name)
    expect(sources.length).toBeGreaterThan(0)
    expect(sources.every((source) => source.distance === undefined)).toBe(true)

    renderLibrary({ persona: target })
    const row = traitRow(trait.name)
    expect(row).not.toBeDisabled()
    expect(row.querySelector('ul, li')).toBeNull()

    const tags = within(row).getAllByTestId('trait-owner')
    expect(tags).toHaveLength(sources.length)
    expect(
      tags.some((tag) => (tag.textContent ?? '').endsWith(' · no route')),
    ).toBe(true)
  })

  it('closes on Escape without picking', () => {
    const { onPick, onClose } = renderLibrary()

    fireEvent.keyDown(dialog(), { key: 'Escape' })

    expect(onPick).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).not.toHaveAttribute('open')
  })

  it('picks a focused trait row with Enter', () => {
    const expected = expectedPick(agathion, 'Static Electricity')
    const { onPick } = renderLibrary()

    const row = traitRow('Static Electricity')
    row.focus()
    fireEvent.keyDown(row, { key: 'Enter' })

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith(expected)
  })
})
