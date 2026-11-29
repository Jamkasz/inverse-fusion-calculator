import type { Affinity, Persona } from '../data/types'

export type ElementInfo = { key: string; label: string; skillWord: string | null }

/**
 * The ten affinity columns in reference order. `key` matches a persona's
 * `resists` index; `label` is the short column heading; `skillWord` is the word
 * a resistance skill uses for that element (`null` for Gun, which has none).
 * This table is the single owner of the `physical` vs `Phys`/`Elec` spellings.
 */
export const ELEMENTS: ElementInfo[] = [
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
]

/** Strongest affinity wins when several apply; higher rank is stronger. */
export const AFFINITY_RANK: Record<Affinity, number> = {
  'wk': 0,
  '-': 1,
  'rs': 2,
  'nu': 3,
  'rp': 4,
  'ab': 5,
}

export type ResistCell = {
  element: string
  value: Affinity
  /** The moveset skill that set this value, or `null` for the persona's own. */
  from: string | null
}

/** The four affinity-granting skill prefixes and the code each one sets. */
const PREFIX_VALUE: Record<string, Affinity> = { Resist: 'rs', Null: 'nu', Repel: 'rp', Absorb: 'ab' }

/**
 * Combines a persona's natural resistances with the affinity skills in its
 * moveset. For each element the strongest of the persona's own value and every
 * matching `<Resist|Null|Repel|Absorb> <skillWord>` skill wins; `from` names the
 * winning skill, or stays `null` when the persona's own value wins or ties.
 * Every skill name counts regardless of where it came from; Gun has no skill
 * word, so it can never change.
 */
export function effectiveResists(persona: Persona, skillNames: string[]): ResistCell[] {
  const moveset = new Set(skillNames)
  return ELEMENTS.map((element, index) => {
    const own = persona.resists[index] ?? '-'
    if (element.skillWord === null) return { element: element.key, value: own, from: null }
    let value = own
    let from: string | null = null
    for (const [prefix, affinity] of Object.entries(PREFIX_VALUE)) {
      const name = `${prefix} ${element.skillWord}`
      if (moveset.has(name) && AFFINITY_RANK[affinity] > AFFINITY_RANK[value]) {
        value = affinity
        from = name
      }
    }
    return { element: element.key, value, from }
  })
}
