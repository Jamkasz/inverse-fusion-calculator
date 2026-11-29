import type { Affinity } from '../data/types'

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
