import { describe, expect, it } from 'vitest'
import { AFFINITY_RANK, ELEMENTS } from '../src/engine/affinity'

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
