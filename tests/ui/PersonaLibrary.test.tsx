import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadGameData, personasByArcana } from '../../src/data/load'
import type { GameData, Persona } from '../../src/data/types'
import App from '../../src/ui/App'
import PersonaLibrary from '../../src/ui/PersonaLibrary'
import { matchNames } from '../../src/ui/search'

const data = loadGameData({ ownedDlc: [] })
const grouped = personasByArcana(data)

// The arcana order the library must use: first appearance in the data.
const ARCANA_ORDER = (() => {
  const seen = new Set<string>()
  const order: string[] = []
  for (const persona of data.personas) {
    if (seen.has(persona.arcana)) continue
    seen.add(persona.arcana)
    order.push(persona.arcana)
  }
  return order
})()

const ALL_DLC = [...new Set(data.dlcGroups.flat())]
const fullData = loadGameData({ ownedDlc: ALL_DLC })

type LibraryOverrides = {
  data?: GameData
  showSkillFilter?: boolean
  onPick?: (persona: Persona) => void
  onClose?: () => void
}

function renderLibrary(overrides: LibraryOverrides = {}) {
  const onPick = vi.fn()
  const onClose = vi.fn()
  render(
    <PersonaLibrary
      data={data}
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
  return screen.queryAllByTestId('persona-row')
}

function rowNames(): string[] {
  return rows().map((row) => row.getAttribute('data-name') ?? '')
}

function personaRow(name: string): HTMLElement {
  const found = rows().find((row) => row.getAttribute('data-name') === name)
  if (!found) throw new Error(`Missing persona row ${name}`)
  return found
}

function groupButton(id: string): HTMLElement {
  const found = screen
    .queryAllByTestId('group-button')
    .find((button) => button.getAttribute('data-group-id') === id)
  if (!found) throw new Error(`Missing group button ${id}`)
  return found
}

function headings(): HTMLElement[] {
  return screen.queryAllByTestId('group-heading')
}

function persona(name: string): Persona {
  const found = data.personas.find((entry) => entry.name === name)
  if (!found) throw new Error(`Missing persona ${name}`)
  return found
}

function openTargetLibrary(): HTMLElement {
  const browse = screen.getByRole('button', { name: 'Browse' })
  // A real click focuses the button; jsdom does not do that for fireEvent.
  browse.focus()
  fireEvent.click(browse)
  return browse
}

function openFusionCheck() {
  fireEvent.click(screen.getByRole('button', { name: 'Fusion check' }))
}

function pickerFor(label: string): HTMLElement {
  const input = screen.getByLabelText(label)
  const picker = input.closest('.picker')
  if (!(picker instanceof HTMLElement)) throw new Error(`Missing picker ${label}`)
  return picker
}

describe('PersonaLibrary', () => {
  it('lists all 207 personas in an open dialog, with All first and matching counts', () => {
    renderLibrary()

    expect(dialog()).toHaveAttribute('open')
    expect(screen.getByRole('dialog')).toBe(dialog())
    expect(
      screen.getByRole('heading', { name: 'Browse personas' }),
    ).toBeInTheDocument()

    expect(rows()).toHaveLength(207)

    const buttons = screen.getAllByTestId('group-button')
    expect(buttons[0]).toHaveTextContent('All')
    expect(buttons[0]).toHaveTextContent('207')
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
    expect(
      buttons.slice(1).map((button) => button.getAttribute('data-group-id')),
    ).toEqual(ARCANA_ORDER)

    expect(headings()).toHaveLength(ARCANA_ORDER.length)

    for (const arcana of ARCANA_ORDER) {
      const expected = grouped[arcana]
      const button = groupButton(arcana)
      expect(button).toHaveTextContent(String(expected.length))

      fireEvent.click(button)

      expect(rows()).toHaveLength(expected.length)
      expect(button).toHaveAttribute('aria-pressed', 'true')
      // The rows of a group are sorted by level ascending (stable).
      const levels = rows().map((row) => Number(row.getAttribute('data-level')))
      expect(levels).toEqual([...levels].sort((a, b) => a - b))
      expect(headings()).toHaveLength(1)
      expect(headings()[0]).toHaveAttribute('data-group-id', arcana)
    }

    fireEvent.click(groupButton('all'))
    expect(rows()).toHaveLength(207)
    expect(headings()).toHaveLength(ARCANA_ORDER.length)
  })

  it('shows level, inheritance type and the applicable tags', () => {
    renderLibrary()

    const agathion = personaRow('Agathion')
    expect(agathion).toHaveTextContent('Lv 3')
    expect(agathion).toHaveTextContent('Inherits: Electric')

    const alice = personaRow('Alice')
    expect(
      within(alice).getByTestId('persona-tag'),
    ).toHaveTextContent('Advanced fusion')

    const regent = personaRow('Regent')
    expect(regent).toHaveTextContent('Inherits: Almighty')
    expect(
      within(regent).getByTestId('persona-tag'),
    ).toHaveTextContent('Treasure demon')
  })

  it('tags DLC personas when their DLC is owned', () => {
    render(
      <PersonaLibrary data={fullData} onPick={vi.fn()} onClose={vi.fn()} />,
    )

    const orpheus = personaRow('Orpheus')
    expect(
      within(orpheus).getByTestId('persona-tag'),
    ).toHaveTextContent('DLC')
  })

  it('searches every group by name and shows each match under its arcana heading', () => {
    renderLibrary()

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'jack' },
    })

    const expected = matchNames(data.personas, 'jack')
    expect(expected.length).toBeGreaterThan(0)
    expect(rowNames().sort()).toEqual(expected.map((entry) => entry.name).sort())

    for (const match of expected) {
      const row = personaRow(match.name)
      const section = row.closest('section')
      expect(section).not.toBeNull()
      expect(
        within(section as HTMLElement).getByTestId('group-heading'),
      ).toHaveAttribute('data-group-id', match.arcana)
    }

    fireEvent.change(screen.getByLabelText('Search'), {
      target: { value: 'zzzz' },
    })
    expect(rows()).toHaveLength(0)
    expect(screen.getByTestId('library-empty')).toBeInTheDocument()
  })

  it('filters to personas that learn a skill and shows the learn level', () => {
    renderLibrary()

    fireEvent.change(screen.getByLabelText('Learns skill'), {
      target: { value: 'Zio' },
    })

    const expected = data.personas.filter((entry) =>
      Object.hasOwn(entry.skills, 'Zio'),
    )
    expect(rowNames().sort()).toEqual(expected.map((entry) => entry.name).sort())

    expect(
      within(personaRow('Agathion')).getByTestId('learn-level'),
    ).toHaveTextContent('Lv 7')
    expect(
      within(personaRow('Pixie')).getByTestId('learn-level'),
    ).toHaveTextContent('base')

    // Clearing the filter text restores every persona.
    fireEvent.change(screen.getByLabelText('Learns skill'), {
      target: { value: '' },
    })
    expect(rows()).toHaveLength(207)
  })

  it('picks a row, closes the dialog and reports the persona', () => {
    const { onPick, onClose } = renderLibrary()

    fireEvent.click(personaRow('Agathion'))

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith(persona('Agathion'))
    expect(dialog()).not.toHaveAttribute('open')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on Escape and on the Close button without picking', () => {
    const { onPick, onClose } = renderLibrary()

    fireEvent.keyDown(dialog(), { key: 'Escape' })
    expect(onPick).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).not.toHaveAttribute('open')

    onClose.mockClear()
    // Re-open the same dialog element the way a second visit would.
    ;(dialog() as HTMLDialogElement).showModal()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onPick).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(dialog()).not.toHaveAttribute('open')
  })

  it('leaves the skill filter out when showSkillFilter is false', () => {
    renderLibrary({ showSkillFilter: false })

    expect(screen.queryByLabelText('Learns skill')).not.toBeInTheDocument()
  })
})

describe('App integration', () => {
  it('opens the target library, picks a persona and shows its summary', () => {
    render(<App />)

    openTargetLibrary()
    expect(dialog()).toHaveAttribute('open')

    fireEvent.click(personaRow('Agathion'))

    expect(screen.getByLabelText('Persona')).toHaveValue('Agathion')
    expect(
      screen.getByRole('heading', { name: 'Agathion' }),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
  })

  it('selects a persona from the library with Enter on a focused row', () => {
    render(<App />)

    openTargetLibrary()
    const row = personaRow('Satan')
    row.focus()
    fireEvent.keyDown(row, { key: 'Enter' })

    expect(screen.getByLabelText('Persona')).toHaveValue('Satan')
    expect(screen.getByRole('heading', { name: 'Satan' })).toBeInTheDocument()
  })

  it('returns focus to Browse after Escape and leaves the target unchanged', () => {
    render(<App />)

    const browse = openTargetLibrary()
    expect(dialog()).toHaveAttribute('open')

    fireEvent.keyDown(dialog(), { key: 'Escape' })

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(browse).toHaveFocus()
    expect(screen.getByLabelText('Persona')).toHaveValue('')
    expect(
      screen.queryByRole('heading', { name: 'Agathion' }),
    ).not.toBeInTheDocument()
  })

  it('returns focus to Browse after a row pick', () => {
    render(<App />)

    const browse = openTargetLibrary()
    browse.focus()
    fireEvent.click(personaRow('Agathion'))

    expect(browse).toHaveFocus()
    expect(screen.getByLabelText('Persona')).toHaveValue('Agathion')
  })

  it('does not change an existing target when Escape closes the library', () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    expect(screen.getByRole('heading', { name: 'Agathion' })).toBeInTheDocument()

    openTargetLibrary()
    fireEvent.keyDown(dialog(), { key: 'Escape' })

    expect(screen.getByLabelText('Persona')).toHaveValue('Agathion')
    expect(
      screen.getByRole('heading', { name: 'Agathion' }),
    ).toBeInTheDocument()
  })

  it('picks both fusion-check personas from the library and resolves Shiva', () => {
    render(<App />)
    openFusionCheck()

    const firstPicker = pickerFor('First persona')
    fireEvent.click(
      within(firstPicker).getByRole('button', { name: 'Browse' }),
    )
    // Fusion check keeps the "learns skill" filter enabled.
    expect(screen.getByLabelText('Learns skill')).toBeInTheDocument()
    fireEvent.click(personaRow('Barong'))

    const secondPicker = pickerFor('Second persona')
    fireEvent.click(
      within(secondPicker).getByRole('button', { name: 'Browse' }),
    )
    fireEvent.click(personaRow('Rangda'))

    expect(screen.getByLabelText('First persona')).toHaveValue('Barong')
    expect(screen.getByLabelText('Second persona')).toHaveValue('Rangda')
    expect(screen.getByTestId('fusion-result')).toHaveTextContent('Shiva')
  })

  it('lets the held-persona picker browse without the skill filter and keeps the reach note', async () => {
    render(<App />)

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    fireEvent.change(screen.getByLabelText('Skill 1'), {
      target: { value: 'Agi' },
    })

    const row = screen.getAllByTestId('skill-row')[0]
    expect(
      within(row).queryByRole('button', { name: 'Browse' }),
    ).not.toBeInTheDocument()

    fireEvent.change(within(row).getByLabelText('Source for Agi'), {
      target: { value: 'held' },
    })

    const heldPicker = pickerFor('Owned persona for Agi')
    fireEvent.click(
      within(heldPicker).getByRole('button', { name: 'Browse' }),
    )

    expect(screen.queryByLabelText('Learns skill')).not.toBeInTheDocument()
    fireEvent.click(personaRow('Pixie'))

    expect(within(row).getByLabelText('Owned persona for Agi')).toHaveValue(
      'Pixie',
    )
    await waitFor(() => {
      expect(within(row).getByTestId('held-reach')).toHaveTextContent(
        '· 1 fusion',
      )
    })
  })
})
