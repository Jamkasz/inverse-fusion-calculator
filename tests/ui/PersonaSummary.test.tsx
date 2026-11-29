import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../src/ui/App'
import { loadGameData } from '../../src/data/load'
import type { Persona } from '../../src/data/types'
import { ELEMENTS } from '../../src/engine/affinity'
import { RARE_INHERIT_TYPE } from '../../src/engine/rules'

const data = loadGameData({ ownedDlc: [] })

function typePersona(value: string) {
  fireEvent.change(screen.getByLabelText('Persona'), { target: { value } })
}

function personaByName(name: string): Persona {
  const found = data.personas.find((entry) => entry.name === name)
  if (!found) throw new Error(`Missing persona ${name}`)
  return found
}

/** The word a cell shows for each affinity code. */
const WORD_BY_AFFINITY = {
  'wk': 'Weak',
  '-': 'Neutral',
  'rs': 'Resist',
  'nu': 'Null',
  'rp': 'Repel',
  'ab': 'Absorb',
} as const

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('PersonaSummary', () => {
  it('shows the header, arcana and base level', () => {
    render(<App />)
    typePersona('Agathion')

    expect(screen.getByRole('heading', { name: 'Agathion' })).toBeInTheDocument()
    expect(screen.getByText('Chariot')).toBeInTheDocument()
    expect(screen.getByText('Base level 3')).toBeInTheDocument()
  })

  it('shows "No such persona" for a name that matches nothing', () => {
    render(<App />)
    typePersona('NotAPersona')

    expect(screen.getByText('No such persona')).toBeInTheDocument()
    expect(screen.queryAllByTestId('skill-row')).toHaveLength(0)
  })

  it('ignores surrounding whitespace when matching a persona', () => {
    render(<App />)
    typePersona('Agathion ')

    expect(screen.queryByText('No such persona')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agathion' })).toBeInTheDocument()
  })

  it('matches a persona typed in lower case', () => {
    render(<App />)
    typePersona('agathion')

    expect(screen.queryByText('No such persona')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agathion' })).toBeInTheDocument()
  })

  it('only lists real skills as moves for a treasure demon', () => {
    render(<App />)
    typePersona('Crystal Skull')

    expect(screen.getAllByTestId('skill-row')).toHaveLength(8)
    const values = (
      screen.getAllByLabelText(/^Skill \d+$/) as HTMLInputElement[]
    ).map((input) => input.value)

    expect(values).toContain('Maragidyne')
    expect(values).not.toContain('Foul Stench')
    expect(values).not.toContain('Ailment Hunter')
    expect(values).not.toContain('Cursed Bloodline')

    // The three extra trait names are not moveset skills at all, so they must
    // not appear as "also learns" chips and there is no extras section.
    for (const name of ['Foul Stench', 'Ailment Hunter', 'Cursed Bloodline']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByText('Also learns')).not.toBeInTheDocument()
  })

  it("shows Yoshitsune's inheritance type and a chart matching its data", () => {
    const yoshitsune = personaByName('Yoshitsune')
    render(<App />)
    typePersona('Yoshitsune')

    expect(
      screen.getByText(`Inherits: ${yoshitsune.inherits}`),
    ).toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Resistances' })
    expect(table).toBeInTheDocument()

    const headers = within(table).getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent)).toEqual(
      ELEMENTS.map((element) => element.label),
    )

    const cells = within(table).getAllByRole('cell')
    expect(cells).toHaveLength(ELEMENTS.length)

    cells.forEach((cell, index) => {
      const value = yoshitsune.resists[index]
      expect(cell).toHaveAttribute('data-element', ELEMENTS[index].key)
      expect(cell).toHaveAttribute('data-affinity', value)
      expect(cell).toHaveAccessibleName(WORD_BY_AFFINITY[value])
      if (value === '-') {
        expect(cell).toHaveTextContent('—')
      }
    })
  })

  it('marks the column a persona is weak to with the word Weak', () => {
    const agathion = personaByName('Agathion')
    const weakIndex = agathion.resists.indexOf('wk')
    expect(weakIndex).toBeGreaterThanOrEqual(0)

    render(<App />)
    typePersona('Agathion')

    const table = screen.getByRole('table', { name: 'Resistances' })
    const headers = within(table).getAllByRole('columnheader')
    expect(headers[weakIndex]).toHaveTextContent(ELEMENTS[weakIndex].label)

    const cells = within(table).getAllByRole('cell')
    expect(cells[weakIndex]).toHaveAccessibleName('Weak')
  })

  it('falls back to the rare inheritance type when inherits is null', () => {
    const regent = personaByName('Regent')
    expect(regent.inherits).toBeNull()

    render(<App />)
    typePersona('Regent')

    expect(
      screen.getByText(`Inherits: ${RARE_INHERIT_TYPE}`),
    ).toBeInTheDocument()
  })

  it('renders exactly one separator between each part of the meta line', () => {
    const agathion = personaByName('Agathion')
    render(<App />)
    typePersona('Agathion')

    const meta = document.querySelector('.persona-meta')
    if (meta === null) throw new Error('Missing .persona-meta element')

    const expected = `${agathion.arcana} · Base level ${agathion.level} · Inherits: ${agathion.inherits}`
    expect(meta).toHaveTextContent(new RegExp(`^${escapeRegExp(expected)}$`))
  })

  it('shows an em dash and announces Neutral in a neutral cell', () => {
    const yoshitsune = personaByName('Yoshitsune')
    const neutralIndex = yoshitsune.resists.indexOf('-')
    expect(neutralIndex).toBeGreaterThanOrEqual(0)

    render(<App />)
    typePersona('Yoshitsune')

    const table = screen.getByRole('table', { name: 'Resistances' })
    const cells = within(table).getAllByRole('cell')
    const neutralCell = cells[neutralIndex]

    expect(neutralCell).toHaveTextContent('—')
    expect(neutralCell).toHaveAccessibleName('Neutral')
  })
})
