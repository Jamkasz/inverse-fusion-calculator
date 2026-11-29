import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import {
  SETTINGS_OPEN_STORAGE_KEY,
} from '../../src/ui/Settings'
import {
  SETTINGS_STORAGE_KEY,
  useSettings,
} from '../../src/ui/useSettings'
import { DEFAULT_SETTINGS } from '../../src/settings'
import { loadGameData } from '../../src/data/load'

// The full DLC catalogue, independent of what is currently owned.
const DLC_GROUPS = loadGameData({ ownedDlc: [] }).dlcGroups
const ALL_DLC_NAMES = [...new Set(DLC_GROUPS.flat())]

function stored(): Record<string, unknown> | null {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>)
}

function settingsDetails(): HTMLDetailsElement {
  return screen.getByTestId('settings') as HTMLDetailsElement
}

function settingsSummary(): HTMLElement {
  return screen.getByTestId('settings-summary')
}

/** Expands the collapsed settings panel, as a visitor must before using it. */
function expandSettings() {
  if (!settingsDetails().open) {
    fireEvent.click(settingsSummary())
  }
  // Prove the click path actually opened the native element, not just state.
  expect(settingsDetails().open).toBe(true)
}

/**
 * The persona suggestions the TargetPicker offers for a query. The query is
 * typed into the real combobox so the assertion covers the mechanism the
 * visitor uses, not an internal datalist.
 */
function targetOptions(query: string): string[] {
  const input = screen.getByLabelText('Persona') as HTMLInputElement
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: query } })
  const list = screen.queryByRole('listbox')
  if (!list) return []
  return within(list)
    .queryAllByRole('option')
    .map((option) => option.getAttribute('data-name') ?? '')
}

/** A query that matches the name without being the exact name (no auto-pick). */
function partialQuery(name: string): string {
  // Dropping the first character keeps a substring of the name (so it matches)
  // while never trimming down to a complete name and triggering a pick.
  return name.slice(1)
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
    expandSettings()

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
    expandSettings()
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
    expandSettings()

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
    expandSettings()
    choosePersona('Agathion')

    const note =
      'Fusions with exactly one treasure demon are not listed while they are disabled in settings.'
    expect(screen.getByText(note)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Allow treasure demon fusions'))
    expect(screen.queryByText(note)).not.toBeInTheDocument()
  })

  it('changes solving when the maximum fusion depth changes', () => {
    render(<App />)
    expandSettings()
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
    expandSettings()

    expect(targetOptions('Orpheu')).not.toContain('Orpheus')
    const toggle = screen.getByLabelText('Orpheus / Orpheus Picaro')
    expect(toggle).not.toBeChecked()

    fireEvent.click(toggle)

    expect(toggle).toBeChecked()
    expect(targetOptions('Orpheu')).toContain('Orpheus')
    expect(targetOptions('Orpheu')).toContain('Orpheus Picaro')

    choosePersona('Orpheus')
    expect(screen.getByRole('heading', { name: 'Orpheus' })).toBeInTheDocument()

    fireEvent.click(toggle)

    expect(
      screen.queryByRole('heading', { name: 'Orpheus' }),
    ).not.toBeInTheDocument()
    expect(targetOptions('Orpheu')).not.toContain('Orpheus')
  })

  it('rebuilds the data when DLC changes and re-validates the build', () => {
    render(<App />)
    expandSettings()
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

describe('Collapsed settings panel', () => {
  const DEPTH_HELP =
    'The most fusions in a row a plan may use. Higher finds more builds and takes longer.'
  const RARE_HELP =
    "Off by default: their results depend on the other persona's current level, which the planner cannot see."
  const LEVEL_HELP =
    'Leave empty to ignore. When set, no plan fuses a persona above this level.'

  function descriptionFor(element: HTMLElement): string {
    const id = element.getAttribute('aria-describedby')
    expect(id).toBeTruthy()
    const help = id ? document.getElementById(id) : null
    expect(help).not.toBeNull()
    return help?.textContent ?? ''
  }

  it('is closed on first render and leaves the persona field usable', () => {
    render(<App />)

    expect(settingsDetails().open).toBe(false)
    expect(settingsDetails()).not.toHaveAttribute('open')

    choosePersona('Agathion')
    expect(screen.getByRole('heading', { name: 'Agathion' })).toBeInTheDocument()
  })

  it('summarizes the default settings on one line', () => {
    render(<App />)

    expect(settingsSummary().textContent).toBe(
      'Settings — No DLC · depth 4 · any level',
    )
  })

  it('summarizes owned DLC, depth, player level and treasure demons', () => {
    const ownedDlc = DLC_GROUPS.slice(0, 3).flat()
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_SETTINGS,
        ownedDlc,
        allowRare: true,
        maxDepth: 5,
        playerLevel: 40,
      }),
    )
    render(<App />)

    expect(settingsSummary().textContent).toBe(
      'Settings — 3 of 13 DLC · depth 5 · Lv 40 · treasure demons',
    )
  })

  it('summarizes All DLC when every group is owned', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_SETTINGS, ownedDlc: ALL_DLC_NAMES }),
    )
    render(<App />)

    expect(settingsSummary().textContent).toBe(
      'Settings — All DLC · depth 4 · any level',
    )
  })

  it('ticks and unticks every DLC group', () => {
    render(<App />)
    expandSettings()

    expect(ALL_DLC_NAMES).toHaveLength(25)

    fireEvent.click(screen.getByRole('button', { name: 'Tick all' }))

    for (const group of DLC_GROUPS) {
      const checkbox = screen.getByLabelText(
        group.join(' / '),
      ) as HTMLInputElement
      expect(checkbox.checked).toBe(true)
      expect(checkbox.indeterminate).toBe(false)
    }
    for (const name of ALL_DLC_NAMES) {
      expect(targetOptions(partialQuery(name))).toContain(name)
    }
    expect(stored()?.ownedDlc).toEqual(ALL_DLC_NAMES)

    fireEvent.click(screen.getByRole('button', { name: 'Untick all' }))

    for (const group of DLC_GROUPS) {
      const checkbox = screen.getByLabelText(
        group.join(' / '),
      ) as HTMLInputElement
      expect(checkbox.checked).toBe(false)
      expect(checkbox.indeterminate).toBe(false)
    }
    for (const name of ALL_DLC_NAMES) {
      expect(targetOptions(partialQuery(name))).not.toContain(name)
    }
    expect(stored()?.ownedDlc).toEqual([])
  })

  it('disables each bulk action when it would change nothing', () => {
    render(<App />)
    expandSettings()

    const tickAll = () =>
      screen.getByRole('button', { name: 'Tick all' }) as HTMLButtonElement
    const untickAll = () =>
      screen.getByRole('button', { name: 'Untick all' }) as HTMLButtonElement

    expect(untickAll()).toBeDisabled()
    expect(tickAll()).toBeEnabled()

    fireEvent.click(tickAll())
    expect(tickAll()).toBeDisabled()
    expect(untickAll()).toBeEnabled()

    fireEvent.click(untickAll())
    expect(untickAll()).toBeDisabled()
    expect(tickAll()).toBeEnabled()
  })

  it('keeps Tick all enabled when stale extra names are owned', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_SETTINGS,
        ownedDlc: [...ALL_DLC_NAMES, 'Stale Persona'],
      }),
    )
    render(<App />)
    expandSettings()

    expect(screen.getByRole('button', { name: 'Tick all' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Untick all' })).toBeEnabled()
  })

  it('synchronizes programmatic open and close changes', () => {
    render(<App />)
    const details = settingsDetails()

    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(details.open).toBe(true)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('true')

    details.open = false
    fireEvent(details, new Event('toggle'))
    expect(details.open).toBe(false)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('false')
  })

  it('links each help line to its control', () => {
    render(<App />)
    expandSettings()

    const depth = screen.getByLabelText('Maximum fusion depth')
    expect(descriptionFor(depth)).toBe(DEPTH_HELP)

    const treasure = screen.getByLabelText('Allow treasure demon fusions')
    expect(descriptionFor(treasure)).toBe(RARE_HELP)

    const playerLevel = screen.getByLabelText('Player level')
    expect(descriptionFor(playerLevel)).toBe(LEVEL_HELP)
  })

  it('toggles from the keyboard and remembers its open state', () => {
    const first = render(<App />)
    const summary = settingsSummary()
    summary.focus()
    expect(summary).toHaveFocus()

    fireEvent.keyDown(summary, { key: 'Enter' })
    expect(settingsDetails().open).toBe(true)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('true')

    fireEvent.keyDown(summary, { key: 'Enter' })
    expect(settingsDetails().open).toBe(false)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('false')

    fireEvent.keyDown(summary, { key: ' ' })
    expect(settingsDetails().open).toBe(true)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('true')

    fireEvent.keyDown(summary, { key: ' ' })
    expect(settingsDetails().open).toBe(false)
    expect(localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY)).toBe('false')

    fireEvent.keyDown(summary, { key: 'Enter' })
    expect(settingsDetails().open).toBe(true)
    first.unmount()

    render(<App />)
    expect(settingsDetails().open).toBe(true)
  })

  it('stays closed when storage remembers a closed panel', () => {
    localStorage.setItem(SETTINGS_OPEN_STORAGE_KEY, 'false')
    const first = render(<App />)
    expect(settingsDetails().open).toBe(false)
    first.unmount()

    render(<App />)
    expect(settingsDetails().open).toBe(false)
  })
})
