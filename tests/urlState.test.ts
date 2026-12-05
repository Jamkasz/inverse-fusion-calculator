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

const YOSHITSUNE_BUILD: Build = {
  target: 'Yoshitsune',
  skills: [
    'Brave Blade',
    'Charge',
    'Ziodyne',
    'Last Stand',
    'Fast Heal',
    'Elec Amp',
    'Hassou Tobi',
  ].map((name) => ({ name, source: { kind: 'innate' as const } })),
  trait: null,
}

// Produced by the old percent-encoding encoder before format 2 existed. Kept as
// a literal so the legacy decoder is proven against a real, frozen link.
const OLD_FULL_LITERAL =
  "%7B%22g%22%3A%22p5r%22%2C%22build%22%3A%7B%22target%22%3A%22Ars%C3%A8ne%22%2C%22skills%22%3A%5B%7B%22name%22%3A%22Queen's%20Necklace%22%2C%22source%22%3A%7B%22kind%22%3A%22held%22%2C%22persona%22%3A%22Orpheus%20F%22%7D%7D%2C%7B%22name%22%3A%22Eiga%22%2C%22source%22%3A%7B%22kind%22%3A%22persona%22%2C%22persona%22%3A%22Orpheus%20F%22%7D%7D%2C%7B%22name%22%3A%22Dia%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%5D%2C%22trait%22%3A%7B%22name%22%3A%22Rare%20Antibody%22%2C%22from%22%3A%22Orpheus%20F%22%7D%7D%2C%22settings%22%3A%7B%22ownedDlc%22%3A%5B%22Orpheus%20F%22%2C%22Izanagi%20Picaro%22%5D%2C%22allowRare%22%3Atrue%2C%22maxDepth%22%3A6%2C%22playerLevel%22%3A42%7D%7D"

// The old encoder's link for YOSHITSUNE_BUILD with DEFAULT_SETTINGS.
const OLD_YOSHITSUNE_LITERAL =
  "%7B%22g%22%3A%22p5r%22%2C%22build%22%3A%7B%22target%22%3A%22Yoshitsune%22%2C%22skills%22%3A%5B%7B%22name%22%3A%22Brave%20Blade%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Charge%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Ziodyne%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Last%20Stand%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Fast%20Heal%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Elec%20Amp%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%2C%7B%22name%22%3A%22Hassou%20Tobi%22%2C%22source%22%3A%7B%22kind%22%3A%22innate%22%7D%7D%5D%2C%22trait%22%3Anull%7D%2C%22settings%22%3A%7B%22ownedDlc%22%3A%5B%5D%2C%22allowRare%22%3Afalse%2C%22maxDepth%22%3A4%2C%22playerLevel%22%3Anull%7D%7D"

function decodeBase64Url(value: string): string {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const remainder = padded.length % 4
  const full = remainder === 0 ? padded : padded + '='.repeat(4 - remainder)
  const binary = atob(full)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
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
    expect(encoded.startsWith('2.')).toBe(true)
    expect(encoded.startsWith('#')).toBe(false)

    const parsed = JSON.parse(decodeBase64Url(encoded.slice(2))) as {
      g?: unknown
      build?: unknown
      settings?: unknown
    }
    expect(parsed).toEqual({
      g: 'p5r',
      build: {
        target: 'Arsène',
        skills: [
          {
            name: "Queen's Necklace",
            source: { kind: 'held', persona: 'Orpheus F' },
          },
          {
            name: 'Eiga',
            source: { kind: 'persona', persona: 'Orpheus F' },
          },
          'Dia',
        ],
        trait: { name: 'Rare Antibody', from: 'Orpheus F' },
      },
      settings: FULL_SETTINGS,
    })

    expect(decodeState(encoded)).toEqual({
      build: FULL_BUILD,
      settings: FULL_SETTINGS,
    })
  })

  it('decodes a link produced by the old percent-encoded encoder', () => {
    expect(decodeState(OLD_FULL_LITERAL)).toEqual({
      build: FULL_BUILD,
      settings: FULL_SETTINGS,
    })
  })

  it('writes the all-innate Yoshitsune build in under half the old length', () => {
    const encoded = encodeState(YOSHITSUNE_BUILD, DEFAULT_SETTINGS)

    expect(encoded.startsWith('2.')).toBe(true)
    expect(encoded.length).toBeLessThan(OLD_YOSHITSUNE_LITERAL.length / 2)

    const parsed = JSON.parse(decodeBase64Url(encoded.slice(2))) as {
      build: Record<string, unknown>
      settings: unknown
    }
    expect(parsed.settings).toEqual({})
    expect(parsed.build.skills).toEqual([
      'Brave Blade',
      'Charge',
      'Ziodyne',
      'Last Stand',
      'Fast Heal',
      'Elec Amp',
      'Hassou Tobi',
    ])
    expect(parsed.build).not.toHaveProperty('trait')
  })

  it('fills omitted format 2 fields with defaults', () => {
    const hash = `2.${encodeBase64Url(
      JSON.stringify({
        g: 'p5r',
        build: { target: 'Agathion', skills: ['Zio'] },
      }),
    )}`

    expect(decodeState(hash)).toEqual({
      build: {
        target: 'Agathion',
        skills: [{ name: 'Zio', source: { kind: 'innate' } }],
        trait: null,
      },
      settings: DEFAULT_SETTINGS,
    })
  })

  it('rejects unknown numbered formats and a foreign game in format 2', () => {
    expect(decodeState('2.garbage')).toBeNull()
    expect(decodeState('3.anything')).toBeNull()

    const foreign = `2.${encodeBase64Url(
      JSON.stringify({
        g: 'p3r',
        build: { target: 'Agathion', skills: ['Zio'] },
      }),
    )}`
    expect(decodeState(foreign)).toBeNull()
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
