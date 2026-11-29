import { describe, expect, it } from 'vitest'
import { AFFINITY_RANK, ELEMENTS, effectiveResists } from '../src/engine/affinity'
import { loadGameData } from '../src/data/load'
import type { Affinity, Persona } from '../src/data/types'

const data = loadGameData({ ownedDlc: [] })

/** A real persona with its name and every affinity replaced by neutral. */
function neutralPersona(name = 'Test Persona'): Persona {
  const base = data.personas.find((entry) => entry.name === 'Agathion')
  if (!base) throw new Error('Missing persona Agathion')
  return { ...base, name, resists: ELEMENTS.map<Affinity>(() => '-') }
}

const PREFIX_VALUES: { prefix: string; value: Affinity }[] = [
  { prefix: 'Resist', value: 'rs' },
  { prefix: 'Null', value: 'nu' },
  { prefix: 'Repel', value: 'rp' },
  { prefix: 'Absorb', value: 'ab' },
]

describe('ELEMENTS', () => {
  it('lists the ten elements in reference order', () => {
    expect(ELEMENTS).toEqual([
      { key: 'physical', label: 'Phys', skillWord: 'Phys' },
      { key: 'gun', label: 'Gun', skillWord: null },
      { key: 'fire', label: 'Fire', skillWord: 'Fire' },
      { key: 'ice', label: 'Ice', skillWord: 'Ice' },
      { key: 'electric', label: 'Elec', skillWord: 'Elec' },
      { key: 'wind', label: 'Wind', skillWord: 'Wind' },
      { key: 'psychic', label: 'Psy', skillWord: 'Psy' },
      { key: 'nuclear', label: 'Nuke', skillWord: 'Nuke' },
      { key: 'bless', label: 'Bless', skillWord: 'Bless' },
      { key: 'curse', label: 'Curse', skillWord: 'Curse' },
    ])
    expect(ELEMENTS).toHaveLength(10)
  })

  it('has no skill word only for gun', () => {
    const withoutSkillWord = ELEMENTS.filter(
      (element) => element.skillWord === null,
    ).map((element) => element.key)

    expect(withoutSkillWord).toEqual(['gun'])
  })
})

describe('AFFINITY_RANK', () => {
  it('orders the six affinity codes from weakest to strongest', () => {
    expect(AFFINITY_RANK).toEqual({
      'wk': 0,
      '-': 1,
      'rs': 2,
      'nu': 3,
      'rp': 4,
      'ab': 5,
    })
  })
})

describe('effectiveResists', () => {
  it('returns its own values with no skills', () => {
    const persona = neutralPersona()
    persona.resists = ['wk', '-', 'rs', 'nu', 'rp', 'ab', '-', 'wk', 'rs', '-']
    const cells = effectiveResists(persona, [])

    expect(cells).toHaveLength(10)
    cells.forEach((cell, index) => {
      expect(cell).toEqual({
        element: ELEMENTS[index].key,
        value: persona.resists[index],
        from: null,
      })
    })
  })

  it('covers an Electric weakness with Repel Elec', () => {
    const persona = neutralPersona()
    persona.resists[4] = 'wk'
    const cells = effectiveResists(persona, ['Repel Elec'])

    expect(cells[4]).toEqual({ element: 'electric', value: 'rp', from: 'Repel Elec' })
    cells.forEach((cell, index) => {
      if (index === 4) return
      expect(cell).toEqual({ element: ELEMENTS[index].key, value: persona.resists[index], from: null })
    })
  })

  it('keeps a stronger natural absorption over Resist Fire', () => {
    const persona = neutralPersona()
    persona.resists[2] = 'ab'
    const cells = effectiveResists(persona, ['Resist Fire'])

    expect(cells[2]).toEqual({ element: 'fire', value: 'ab', from: null })
  })

  it('lets the highest-ranked skill win regardless of order', () => {
    const persona = neutralPersona()

    for (const names of [
      ['Resist Fire', 'Null Fire'],
      ['Null Fire', 'Resist Fire'],
    ]) {
      const cells = effectiveResists(persona, names)
      expect(cells[2]).toEqual({ element: 'fire', value: 'nu', from: 'Null Fire' })
    }
  })

  it('ignores non-affinity skills and never changes Gun', () => {
    const persona = neutralPersona()
    const cells = effectiveResists(persona, ['Null Fear', 'Dodge Elec', 'Repel Gun'])

    cells.forEach((cell, index) => {
      expect(cell).toEqual({ element: ELEMENTS[index].key, value: persona.resists[index], from: null })
    })
    expect(cells[1].from).toBeNull()
  })

  it('changes exactly one cell for every affinity skill', () => {
    const persona = neutralPersona()
    let count = 0

    for (const { prefix, value } of PREFIX_VALUES) {
      for (const element of ELEMENTS) {
        if (element.skillWord === null) continue
        const name = `${prefix} ${element.skillWord}`
        const cells = effectiveResists(persona, [name])
        const changed = cells.filter((cell) => cell.from !== null)

        expect(changed).toHaveLength(1)
        const index = ELEMENTS.findIndex((entry) => entry.key === element.key)
        expect(cells[index]).toEqual({ element: element.key, value, from: name })
        count += 1
      }
    }

    expect(count).toBe(36)
  })

  it('leaves a tied natural value unchanged', () => {
    const persona = neutralPersona()
    persona.resists[2] = 'rs'
    const cells = effectiveResists(persona, ['Resist Fire'])

    expect(cells[2]).toEqual({ element: 'fire', value: 'rs', from: null })
  })

  it('leaves a natural absorption unchanged when matched by Absorb Fire', () => {
    const persona = neutralPersona()
    persona.resists[2] = 'ab'
    const cells = effectiveResists(persona, ['Absorb Fire'])

    expect(cells[2]).toEqual({ element: 'fire', value: 'ab', from: null })
  })

  it('always returns ten cells in ELEMENTS order', () => {
    const cells = effectiveResists(neutralPersona(), ['Resist Fire'])

    expect(cells).toHaveLength(10)
    expect(cells.map((cell) => cell.element)).toEqual(ELEMENTS.map((element) => element.key))
  })
})
