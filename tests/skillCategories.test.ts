import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/load'
import { sourceUnavailableReason } from '../src/engine/build'
import {
  availability,
  availabilityKinds,
  groupSkills,
} from '../src/ui/skillCategories'
import { DIRECT } from './helpers/fixtures'

const data = loadGameData({ ownedDlc: [] })

describe('groupSkills', () => {
  const groups = groupSkills(data.skills)

  it('returns the 19 groups in their fixed order', () => {
    expect(groups.map((group) => group.id)).toEqual([
      'phys',
      'gun',
      'fire',
      'ice',
      'electric',
      'wind',
      'psy',
      'nuclear',
      'bless',
      'curse',
      'almighty',
      'ailment',
      'healing',
      'support',
      'passive-affinity',
      'passive-ailment-guard',
      'passive-evasion',
      'passive-boost',
      'passive-other',
    ])
    expect(groups).toHaveLength(19)
  })

  it('places every skill in exactly one group', () => {
    const names = groups.flatMap((group) =>
      group.skills.map((skill) => skill.name),
    )
    expect(names).toHaveLength(data.skills.length)
    expect(new Set(names).size).toBe(data.skills.length)
    expect(groups.reduce((sum, group) => sum + group.skills.length, 0)).toBe(
      data.skills.length,
    )
    expect(data.skills).toHaveLength(435)
    for (const group of groups) {
      expect(group.skills.length).toBeGreaterThan(0)
    }
  })

  it('puts exactly the 36 affinity skills in the Affinity group', () => {
    const affinity = groups.find((group) => group.id === 'passive-affinity')
    if (!affinity) throw new Error('Missing passive-affinity group')

    const expected = ['Resist', 'Null', 'Repel', 'Absorb'].flatMap((prefix) =>
      ['Phys', 'Fire', 'Ice', 'Elec', 'Wind', 'Psy', 'Nuke', 'Bless', 'Curse'].map(
        (element) => `${prefix} ${element}`,
      ),
    )
    expect(expected).toHaveLength(36)
    expect(affinity.skills).toHaveLength(36)
    expect(new Set(affinity.skills.map((skill) => skill.name))).toEqual(
      new Set(expected),
    )
  })

  it('puts Hunger guard passives in the ailment-guard group', () => {
    const ailmentGuard = groups.find(
      (group) => group.id === 'passive-ailment-guard',
    )
    if (!ailmentGuard) throw new Error('Missing passive-ailment-guard group')
    const names = new Set(ailmentGuard.skills.map((skill) => skill.name))
    expect(names.has('Resist Hunger')).toBe(true)
    expect(names.has('Null Hunger')).toBe(true)
  })
})

describe('availability', () => {
  it('reports innate for a skill the target learns', () => {
    expect(availability(data, 'Yoshitsune', 'Hassou Tobi')).toEqual({
      kind: 'innate',
      reason: null,
    })
  })

  it('blocks a unique skill and explains why', () => {
    const result = availability(data, 'Agathion', 'Hassou Tobi')
    expect(result.kind).toBe('blocked')
    expect(result.reason).toBe(
      sourceUnavailableReason(data, 'Agathion', 'Hassou Tobi'),
    )
    expect(result.reason).toMatch(/unique/i)
  })

  it('reports a card when the target cannot inherit the element', () => {
    // Same pair as Task 7's sourceOptions test in tests/inheritance.test.ts.
    expect(availability(data, 'Jack Frost', 'Agi')).toEqual({
      kind: 'card',
      reason: null,
    })
  })

  it('reports card for the DIRECT fixture because real Psiodyne has card sources', () => {
    const direct = DIRECT!
    // The literal "inherit for DIRECT" is impossible under the mandated
    // priority: real Psiodyne has chair and negotiation card sources, so card
    // outranks the persona source. This records that spec/data conflict.
    expect(availability(data, direct.target, direct.skill)).toEqual({
      kind: 'card',
      reason: null,
    })
  })

  it('reports inherit for a real cardless pair', () => {
    // Absorb Bless has empty card sources and is learned by Cybele and Vohu
    // Manah (both no-DLC). Agathion can inherit passive skills, so persona
    // sources exist while no card or innate source competes.
    expect(availability(data, 'Agathion', 'Absorb Bless')).toEqual({
      kind: 'inherit',
      reason: null,
    })
  })

  it('does not append owned-only when the target learns the skill natively', () => {
    // Koh-i-Noor natively learns Dodge Nuke (level 0). It is non-unique, has no
    // card source, and no other persona learns it, so innate must be the only
    // kind rather than a preceding owned-only fallback.
    expect(availabilityKinds(data, 'Koh-i-Noor', 'Dodge Nuke')).toEqual([
      'innate',
    ])
  })

  it('returns blocked for an unknown target or skill', () => {
    expect(availabilityKinds(data, 'Not A Persona', 'Hassou Tobi')).toEqual([
      'blocked',
    ])
    expect(availabilityKinds(data, 'Yoshitsune', 'Not A Skill')).toEqual([
      'blocked',
    ])
  })

  it('keeps availability in step with the first kind and scopes reasons', () => {
    const cases: { target: string; skill: string }[] = [
      { target: 'Yoshitsune', skill: 'Hassou Tobi' },
      { target: 'Jack Frost', skill: 'Agi' },
      { target: 'Agathion', skill: 'Absorb Bless' },
      { target: 'Agathion', skill: 'Hassou Tobi' },
    ]

    for (const entry of cases) {
      const kinds = availabilityKinds(data, entry.target, entry.skill)
      const result = availability(data, entry.target, entry.skill)
      expect(result.kind).toBe(kinds[0])
      if (result.kind === 'blocked') {
        expect(result.reason).not.toBeNull()
      } else {
        expect(result.reason).toBeNull()
      }
    }
  })
})
