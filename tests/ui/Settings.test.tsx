import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import {
  SETTINGS_STORAGE_KEY,
  useSettings,
} from '../../src/ui/useSettings'
import { DEFAULT_SETTINGS } from '../../src/settings'

function stored(): Record<string, unknown> | null {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>)
}

/** The names offered by the TargetPicker's datalist. */
function targetOptions(): string[] {
  const input = screen.getByLabelText('Persona')
  const listId = input.getAttribute('list')
  const list = listId ? document.getElementById(listId) : null
  if (!list) return []
  return Array.from(list.querySelectorAll('option')).map(
    (option) => option.value,
  )
}

function choosePersona(name: string) {
  fireEvent.change(screen.getByLabelText('Persona'), {
    target: { value: name },
  })
}

function optionValues(select: HTMLElement): string[] {
  return Array.from(select.querySelectorAll('option')).map(
    (option) => option.value,
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  localStorage.clear()
})

describe('useSettings', () => {
  it('returns DEFAULT_SETTINGS when nothing is stored', () => {
    const { result } = renderHook(() => useSettings())

    expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
    // A fresh object and a fresh ownedDlc array, never the shared defaults.
    expect(result.current.settings).not.toBe(DEFAULT_SETTINGS)
    expect(result.current.settings.ownedDlc).not.toBe(DEFAULT_SETTINGS.ownedDlc)
  })

  it('falls back to the defaults when the stored JSON is malformed', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, 'not json')
    const first = renderHook(() => useSettings())
    expect(first.result.current.settings).toEqual(DEFAULT_SETTINGS)
    first.unmount()

    localStorage.setItem(SETTINGS_STORAGE_KEY, '{"ownedDlc":["Izanagi"')
    const second = renderHook(() => useSettings())
    expect(second.result.current.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('sanitizes a stored object field by field', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ownedDlc: ['Izanagi', 7, 'Orpheus'],
        allowRare: 'yes',
        maxDepth: 99,
        playerLevel: 0,
      }),
    )
    const { result } = renderHook(() => useSettings())

    expect(result.current.settings).toEqual({
      ownedDlc: ['Izanagi', 'Orpheus'],
      allowRare: false,
      maxDepth: 4,
      playerLevel: null,
    })
  })

  it('updates the player level and persists valid JSON', () => {
    const { result } = renderHook(() => useSettings())

    act(() => result.current.updateSettings({ playerLevel: 54 }))
    expect(result.current.settings.playerLevel).toBe(54)
    expect(stored()).toMatchObject({ playerLevel: 54 })

    act(() => result.current.updateSettings({ playerLevel: null }))
    expect(result.current.settings.playerLevel).toBeNull()
    expect(stored()).toMatchObject({ playerLevel: null })
  })

  it('keeps the callback and the ownedDlc array stable across patches', () => {
    const { result } = renderHook(() => useSettings())
    const update = result.current.updateSettings
    const ownedDlc = result.current.settings.ownedDlc

    act(() => result.current.updateSettings({ maxDepth: 2 }))
    act(() => result.current.updateSettings({ playerLevel: 10 }))

    expect(result.current.updateSettings).toBe(update)
    expect(result.current.settings.ownedDlc).toBe(ownedDlc)
  })

  it('still works when storage is unavailable', () => {
    const getItem = vi
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('storage blocked')
      })
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('storage blocked')
      })

    try {
      const { result } = renderHook(() => useSettings())
      expect(result.current.settings).toEqual(DEFAULT_SETTINGS)

      act(() => result.current.updateSettings({ playerLevel: 42 }))
      expect(result.current.settings.playerLevel).toBe(42)
    } finally {
      getItem.mockRestore()
      setItem.mockRestore()
    }
  })
})

describe('Settings panel', () => {
  it('shows the four labelled controls and clears the player level', () => {
    render(<App />)

    expect(
      screen.getByRole('group', { name: 'Owned DLC personas' }),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('Allow treasure demon fusions'),
    ).toBeInTheDocument()

    const depth = screen.getByLabelText('Maximum fusion depth')
    expect((depth as HTMLSelectElement).value).toBe('4')

    const playerLevel = screen.getByLabelText('Player level') as HTMLInputElement
    expect(playerLevel.value).toBe('')
    expect(playerLevel.placeholder).toBe('Any')

    fireEvent.change(playerLevel, { target: { value: '54' } })
    expect(playerLevel.value).toBe('54')
    expect(stored()).toMatchObject({ playerLevel: 54 })

    fireEvent.change(playerLevel, { target: { value: '' } })
    expect(playerLevel.value).toBe('')
    expect(stored()).toMatchObject({ playerLevel: null })
  })

  it('normalizes the player level to an integer between 1 and 99', () => {
    render(<App />)
    const playerLevel = screen.getByLabelText('Player level') as HTMLInputElement

    fireEvent.change(playerLevel, { target: { value: '100' } })
    expect(playerLevel.value).toBe('99')
    expect(stored()).toMatchObject({ playerLevel: 99 })

    fireEvent.change(playerLevel, { target: { value: '1.5' } })
    expect(playerLevel.value).toBe('1')
    expect(stored()).toMatchObject({ playerLevel: 1 })

    fireEvent.change(playerLevel, { target: { value: 'not a number' } })
    expect(playerLevel.value).toBe('')
    expect(stored()).toMatchObject({ playerLevel: null })
  })

  it('marks a partially owned DLC group as indeterminate', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_SETTINGS, ownedDlc: ['Izanagi'] }),
    )
    render(<App />)

    const toggle = screen.getByLabelText(
      'Izanagi / Izanagi Picaro',
    ) as HTMLInputElement
    expect(toggle.checked).toBe(false)
    expect(toggle.indeterminate).toBe(true)

    fireEvent.click(toggle)
    expect(toggle.checked).toBe(true)
    expect(toggle.indeterminate).toBe(false)
  })

  it('hides the treasure-demon recipe note when rare fusions are allowed', () => {
    render(<App />)
    choosePersona('Agathion')

    const note =
      'Fusions with exactly one treasure demon are not listed while they are disabled in settings.'
    expect(screen.getByText(note)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Allow treasure demon fusions'))
    expect(screen.queryByText(note)).not.toBeInTheDocument()
  })

  it('changes solving when the maximum fusion depth changes', () => {
    render(<App />)
    choosePersona('Abaddon')

    fireEvent.change(screen.getByLabelText('Skill 1'), {
      target: { value: 'Defense Master' },
    })
    fireEvent.change(screen.getByLabelText('Source for Defense Master'), {
      target: { value: 'persona:Ananta' },
    })

    const depth = screen.getByLabelText('Maximum fusion depth')
    fireEvent.change(depth, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))
    expect(
      screen.getByTestId('plan-failure'),
    ).toHaveTextContent('Needs fusion depth 2')

    fireEvent.change(depth, { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))
    expect(screen.getByTestId('plan-tree')).toBeInTheDocument()
  })

  it('toggling a DLC group adds its personas and unchecking clears the target', () => {
    render(<App />)

    expect(targetOptions()).not.toContain('Orpheus')
    const toggle = screen.getByLabelText('Orpheus / Orpheus Picaro')
    expect(toggle).not.toBeChecked()

    fireEvent.click(toggle)

    expect(toggle).toBeChecked()
    expect(targetOptions()).toContain('Orpheus')
    expect(targetOptions()).toContain('Orpheus Picaro')

    choosePersona('Orpheus')
    expect(screen.getByRole('heading', { name: 'Orpheus' })).toBeInTheDocument()

    fireEvent.click(toggle)

    expect(targetOptions()).not.toContain('Orpheus')
    expect(
      screen.queryByRole('heading', { name: 'Orpheus' }),
    ).not.toBeInTheDocument()
  })

  it('rebuilds the data when DLC changes and re-validates the build', () => {
    render(<App />)
    choosePersona('Abaddon')

    fireEvent.change(screen.getByLabelText('Skill 1'), {
      target: { value: 'Null Phys' },
    })

    const source = () => screen.getByLabelText('Source for Null Phys')
    expect(optionValues(source())).not.toContain('persona:Izanagi Picaro')

    const toggle = screen.getByLabelText('Izanagi / Izanagi Picaro')
    fireEvent.click(toggle)
    expect(optionValues(source())).toContain('persona:Izanagi Picaro')

    fireEvent.change(source(), {
      target: { value: 'persona:Izanagi Picaro' },
    })
    expect(screen.queryByTestId('build-error')).not.toBeInTheDocument()

    fireEvent.click(toggle)

    // The source persona is gone from the data, so the build is invalid again.
    expect(
      screen.getByText('Unknown source persona: Izanagi Picaro'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Solve' })).toBeDisabled()
  })
})
