import { createElement } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/load'
import type { Build } from '../src/engine/build'
import { validateBuild } from '../src/engine/build'
import { createFusion } from '../src/engine/fusion'
import { buildRecipeIndex } from '../src/engine/recipes'
import { DEFAULT_SETTINGS } from '../src/settings'
import type { Settings } from '../src/settings'
import App from '../src/ui/App'
import { decodeState, encodeState } from '../src/ui/urlState'
import { SETTINGS_STORAGE_KEY } from '../src/ui/useSettings'

const data = loadGameData({ ownedDlc: [] })
const recipes = buildRecipeIndex(
  data,
  createFusion(data, { allowRare: false }),
  null,
)

const FULL_BUILD: Build = {
  target: 'Arsène',
  skills: [
    {
      name: "Queen's Necklace",
      source: { kind: 'held', persona: 'Orpheus F' },
    },
    { name: 'Eiga', source: { kind: 'persona', persona: 'Orpheus F' } },
    { name: 'Dia', source: { kind: 'innate' } },
  ],
  trait: { name: 'Rare Antibody', from: 'Orpheus F' },
}

const FULL_SETTINGS: Settings = {
  ownedDlc: ['Orpheus F', 'Izanagi Picaro'],
  allowRare: true,
  maxDepth: 6,
  playerLevel: 42,
}

function setHashValue(value: string) {
  // Assigning to location.hash prepends `#`; decodeState accepts either form.
  window.location.hash = value
}

afterEach(() => {
  localStorage.clear()
})

describe('urlState', () => {
  it('round-trips a full build and non-default settings', () => {
    const decoded = decodeState(encodeState(FULL_BUILD, FULL_SETTINGS))

    expect(decoded).toEqual({ build: FULL_BUILD, settings: FULL_SETTINGS })
  })

  it('encodes the game key and no leading hash', () => {
    const encoded = encodeState(FULL_BUILD, FULL_SETTINGS)
    expect(encoded.startsWith('#')).toBe(false)

    const parsed = JSON.parse(decodeURIComponent(encoded)) as {
      g?: unknown
    }
    expect(parsed.g).toBe('p5r')
  })

  it('returns null for garbage and malformed input', () => {
    expect(decodeState('')).toBeNull()
    expect(decodeState('#')).toBeNull()
    expect(decodeState('garbage')).toBeNull()
    // A lone '%' is invalid percent-encoding.
    expect(decodeState('%')).toBeNull()
    // Valid JSON, wrong structure.
    expect(decodeState(encodeURIComponent('42'))).toBeNull()
    expect(
      decodeState(
        encodeURIComponent(JSON.stringify({ g: 'p5r', build: {} })),
      ),
    ).toBeNull()
    expect(
      decodeState(
        encodeURIComponent(
          JSON.stringify({
            g: 'p5r',
            build: {
              target: 'Agathion',
              skills: [{ name: 'Zio', source: { kind: 'bogus' } }],
              trait: null,
            },
            settings: DEFAULT_SETTINGS,
          }),
        ),
      ),
    ).toBeNull()
  })

  it('rejects a payload for a different game', () => {
    const encoded = encodeURIComponent(
      JSON.stringify({
        g: 'p3r',
        build: FULL_BUILD,
        settings: FULL_SETTINGS,
      }),
    )
    expect(decodeState(encoded)).toBeNull()
  })

  it('rejects a tampered build with more than 8 skills', () => {
    const skills = Array.from({ length: 9 }, (_, index) => ({
      name: `Skill ${index}`,
      source: { kind: 'innate' },
    }))
    const encoded = encodeURIComponent(
      JSON.stringify({
        g: 'p5r',
        build: { target: 'Agathion', skills, trait: null },
        settings: DEFAULT_SETTINGS,
      }),
    )

    expect(decodeState(encoded)).toBeNull()
  })

  it('rejects an empty skill name but keeps unknown names', () => {
    const withEmptyName = encodeURIComponent(
      JSON.stringify({
        g: 'p5r',
        build: {
          target: 'Agathion',
          skills: [{ name: '', source: { kind: 'innate' } }],
          trait: null,
        },
        settings: DEFAULT_SETTINGS,
      }),
    )
    expect(decodeState(withEmptyName)).toBeNull()

    const withUnknownName = encodeURIComponent(
      JSON.stringify({
        g: 'p5r',
        build: {
          target: 'Agathion',
          skills: [{ name: 'Not A Real Skill', source: { kind: 'innate' } }],
          trait: null,
        },
        settings: DEFAULT_SETTINGS,
      }),
    )
    const decoded = decodeState(withUnknownName)
    expect(decoded).not.toBeNull()
    expect(decoded!.build.skills[0].name).toBe('Not A Real Skill')
  })

  it('decodes an unknown persona, then fails validation instead of throwing', () => {
    const build: Build = {
      target: 'Not A Real Persona',
      skills: [],
      trait: null,
    }
    const decoded = decodeState(encodeState(build, DEFAULT_SETTINGS))

    expect(decoded).not.toBeNull()
    const errors = validateBuild(data, recipes, decoded!.build)
    expect(errors.map((error) => error.code)).toContain('UNKNOWN_TARGET')
  })

  it('restores a build from the URL on load, auto-solves and keeps the hash', async () => {
    const build: Build = {
      target: 'Agathion',
      skills: [{ name: 'Patra', source: { kind: 'persona', persona: 'Pixie' } }],
      trait: null,
    }
    const settings: Settings = { ...DEFAULT_SETTINGS, maxDepth: 4 }
    setHashValue(encodeState(build, settings))

    render(createElement(App))

    expect(screen.getByLabelText('Persona')).toHaveValue('Agathion')

    const skill = screen.getAllByLabelText(/^Skill \d+$/)[0]
    expect(skill).toHaveValue('Patra')
    expect(screen.getByLabelText('Source for Patra')).toHaveValue(
      'persona:Pixie',
    )

    expect(await screen.findByTestId('plan-tree')).toBeInTheDocument()

    await waitFor(() => {
      expect(decodeState(window.location.hash)).toEqual({ build, settings })
    })
  })

  it('prefers URL settings over settings stored in localStorage', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_SETTINGS,
        allowRare: false,
        maxDepth: 2,
        playerLevel: 10,
      }),
    )
    const build: Build = { target: 'Agathion', skills: [], trait: null }
    const settings: Settings = {
      ownedDlc: [],
      allowRare: true,
      maxDepth: 5,
      playerLevel: 33,
    }
    setHashValue(encodeState(build, settings))

    render(createElement(App))

    expect(
      (screen.getByLabelText('Maximum fusion depth') as HTMLSelectElement).value,
    ).toBe('5')
    expect(
      (screen.getByLabelText('Player level') as HTMLInputElement).value,
    ).toBe('33')
    expect(
      (screen.getByLabelText('Allow treasure demon fusions') as HTMLInputElement)
        .checked,
    ).toBe(true)
  })

  it('writes the current build and settings to the hash on change', async () => {
    render(createElement(App))

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })

    await waitFor(() => {
      const decoded = decodeState(window.location.hash)
      expect(decoded?.build.target).toBe('Agathion')
      expect(decoded?.settings).toEqual(DEFAULT_SETTINGS)
    })

    const decoded = decodeState(window.location.hash)
    expect(decoded?.build.skills.map((skill) => skill.name)).toEqual([
      'Dia',
      'Baisudi',
      'Lunge',
      'Rakukaja',
      'Zio',
      'Dodge Elec',
    ])
  })

  it('clears the hash when the selected target is removed', async () => {
    render(createElement(App))

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    await waitFor(() => {
      expect(decodeState(window.location.hash)?.build.target).toBe('Agathion')
    })

    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: '' },
    })
    await waitFor(() => {
      expect(window.location.hash).toBe('')
    })
  })

  it('auto-solves a restored URL build and re-solves after an edit', async () => {
    const build: Build = {
      target: 'Agathion',
      skills: [{ name: 'Patra', source: { kind: 'persona', persona: 'Pixie' } }],
      trait: null,
    }
    setHashValue(encodeState(build, DEFAULT_SETTINGS))

    render(createElement(App))
    expect(await screen.findByTestId('plan-tree')).toBeInTheDocument()
    expect(screen.getByTestId('plan-inherit')).toHaveTextContent(
      'Inherit: Patra from Pixie',
    )

    // Edit the skill and its source to an equally valid build. The old plan
    // stays on screen, dimmed, until the debounced solve replaces it.
    fireEvent.change(screen.getAllByLabelText(/^Skill \d+$/)[0], {
      target: { value: 'Zio' },
    })
    fireEvent.change(screen.getByLabelText('Source for Zio'), {
      target: { value: 'persona:Pixie' },
    })

    // Immediately after the edit, before the 400 ms debounce fires.
    expect(screen.getByTestId('plan-list')).toHaveAttribute(
      'aria-busy',
      'true',
    )

    await waitFor(() => {
      expect(screen.getByTestId('plan-list')).toHaveAttribute(
        'aria-busy',
        'false',
      )
    })
    expect(screen.getByTestId('plan-inherit')).toHaveTextContent(
      'Inherit: Zio from Pixie',
    )
  })

  it('keeps the stale steps of the build that produced the plan during an edit', async () => {
    const build: Build = {
      target: 'Agathion',
      skills: [{ name: 'Zio', source: { kind: 'innate' } }],
      trait: null,
    }
    setHashValue(encodeState(build, DEFAULT_SETTINGS))

    render(createElement(App))
    expect(await screen.findByTestId('plan-tree')).toBeInTheDocument()

    const levelStep = () =>
      screen
        .queryAllByTestId('plan-step')
        .find((step) => step.getAttribute('data-kind') === 'level')
    expect(levelStep()).toBeDefined()
    expect(levelStep()).toHaveTextContent(
      /Level Agathion[\s\S]*to Lv 7 to learn Zio\./,
    )

    // Removing the only skill would drop this step from the new build. The
    // old plan must keep the steps of the build that produced it until the
    // debounced solve replaces it.
    fireEvent.click(screen.getByRole('button', { name: 'Remove Zio' }))

    expect(screen.getByTestId('plan-list')).toHaveAttribute(
      'aria-busy',
      'true',
    )
    expect(levelStep()).toBeDefined()
    expect(levelStep()).toHaveTextContent('Zio')

    await waitFor(() => {
      expect(screen.getByTestId('plan-list')).toHaveAttribute(
        'aria-busy',
        'false',
      )
    })
    expect(levelStep()).toBeUndefined()
  })
})
