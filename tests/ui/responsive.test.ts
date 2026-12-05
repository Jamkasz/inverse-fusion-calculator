import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import Library from '../../src/ui/Library'
import type { LibraryGroup, LibraryProps } from '../../src/ui/Library'
import { DEFAULT_SETTINGS } from '../../src/settings'
import { encodeState } from '../../src/ui/urlState'

// Script-level checks (Task 31): jsdom cannot lay out, so these cover the
// breakpoint, the viewport meta, and the opt-in narrow group control.
const root = process.cwd()
const css = readFileSync(resolve(root, 'src/index.css'), 'utf8')
const html = readFileSync(resolve(root, 'index.html'), 'utf8')

afterEach(cleanup)

const GROUPS: LibraryGroup[] = [
  { id: 'all', label: 'All', count: 2 },
  { id: 'fool', label: 'Fool', count: 1 },
]

function renderLibrary(overrides: Partial<LibraryProps> = {}) {
  const onGroupChange = vi.fn()
  const props: LibraryProps = {
    title: 'Browse personas',
    groups: GROUPS,
    activeGroup: 'all',
    searchText: '',
    onSearchChange: vi.fn(),
    onGroupChange,
    onClose: vi.fn(),
    ...overrides,
    // The row child is supplied as the third createElement argument below; this
    // required prop just satisfies the component's type.
    children: null,
  }
  render(
    createElement(
      Library,
      props,
      createElement('p', null, 'row'),
    ),
  )
  return { onGroupChange }
}

describe('responsive CSS', () => {
  it('has exactly two width breakpoints: 40rem max then 64rem min', () => {
    const matches = [
      ...css.matchAll(/@media[^{]*\b(min|max)-width\s*:\s*([^)]+)\)/g),
    ]

    expect(matches).toHaveLength(2)
    expect(matches[0][0]).toContain('max-width')
    expect(matches[0][2].trim()).toBe('40rem')
    expect(matches[1][0]).toContain('min-width')
    expect(matches[1][2].trim()).toBe('64rem')
  })

  it('keeps the viewport meta with safe-area support', () => {
    const meta = html.match(/<meta[^>]*name="viewport"[^>]*>/i)

    expect(meta).not.toBeNull()
    expect(meta?.[0]).toContain('width=device-width')
    expect(meta?.[0]).toContain('viewport-fit=cover')
  })
})

describe('App split layout structure', () => {
  it('puts BuildForm inside .app-build and PlanList inside .app-plan', async () => {
    const build = { target: 'Agathion', skills: [], trait: null }
    window.location.hash = `#${encodeState(build, DEFAULT_SETTINGS)}`
    render(createElement(App))

    await waitFor(() => {
      expect(document.querySelector('.app-build .build-form')).not.toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Solve' }))

    await waitFor(() => {
      expect(
        document.querySelector('.app-plan [data-testid="plan-list"]'),
      ).not.toBeNull()
    })

    expect(document.querySelector('.app-header h1')).not.toBeNull()

    const appBody = document.querySelector('.app-body')
    expect(appBody).not.toBeNull()
    expect(appBody?.querySelector('.app-build')).not.toBeNull()
    expect(appBody?.querySelector('.app-plan')).not.toBeNull()
    expect(document.querySelector('.app-body .solve-bar')).toBeNull()
    expect(document.querySelector('.app > .solve-bar')).not.toBeNull()
  })
})

describe('Library narrow group control', () => {
  it('renders a group select when narrow and reports the chosen group', () => {
    const { onGroupChange } = renderLibrary({ narrow: true })

    const select = screen.getByRole('combobox', { name: 'Groups' })
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All (2)',
      'Fool (1)',
    ])
    expect(screen.queryAllByTestId('group-button')).toHaveLength(0)

    fireEvent.change(select, { target: { value: 'fool' } })
    expect(onGroupChange).toHaveBeenCalledWith('fool')
  })

  it('keeps the button list and no select when not narrow', () => {
    renderLibrary()

    expect(screen.queryByTestId('group-select')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Groups' })).not.toBeInTheDocument()
    expect(screen.getAllByTestId('group-button')).toHaveLength(2)
  })

  it('renders no group control for a single group even when narrow', () => {
    renderLibrary({
      narrow: true,
      groups: [{ id: 'all', label: 'All traits', count: 3 }],
    })

    expect(screen.queryByTestId('group-select')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('group-button')).toHaveLength(0)
  })
})
