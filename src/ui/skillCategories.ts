import type { GameData, Skill } from '../data/types'
import { canInherit } from '../engine/inheritance'
import { sourceOptions, sourceUnavailableReason } from '../engine/build'

export type SkillGroup = { id: string; label: string; skills: Skill[] }

export type Availability =
  | 'innate'
  | 'card'
  | 'inherit'
  | 'owned-only'
  | 'blocked'

export type AvailabilityResult = {
  kind: Availability
  reason: string | null
}

const ELEMENT_GROUPS: { id: string; label: string }[] = [
  { id: 'phys', label: 'Phys' },
  { id: 'gun', label: 'Gun' },
  { id: 'fire', label: 'Fire' },
  { id: 'ice', label: 'Ice' },
  { id: 'electric', label: 'Electric' },
  { id: 'wind', label: 'Wind' },
  { id: 'psy', label: 'Psy' },
  { id: 'nuclear', label: 'Nuclear' },
  { id: 'bless', label: 'Bless' },
  { id: 'curse', label: 'Curse' },
  { id: 'almighty', label: 'Almighty' },
  { id: 'ailment', label: 'Ailment' },
  { id: 'healing', label: 'Healing' },
  { id: 'support', label: 'Support' },
]

const PASSIVE_GROUPS: { id: string; label: string }[] = [
  { id: 'passive-affinity', label: 'Affinity' },
  { id: 'passive-ailment-guard', label: 'Ailment guard' },
  { id: 'passive-evasion', label: 'Evasion' },
  { id: 'passive-boost', label: 'Boost' },
  { id: 'passive-other', label: 'Other' },
]

const AFFINITY_PATTERN =
  /^(Resist|Null|Repel|Absorb) (Phys|Fire|Ice|Elec|Wind|Psy|Nuke|Bless|Curse)$/
const AILMENT_GUARD_PATTERN =
  /^(Resist|Null) (Burn|Freeze|Shock|Dizzy|Confuse|Fear|Sleep|Forget|Brainwash|Rage|Despair|Poison|Hunger)$/
const EVASION_PATTERN = /^(Dodge|Evade) /

function passiveGroupId(skill: Skill): string {
  if (AFFINITY_PATTERN.test(skill.name)) return 'passive-affinity'
  if (AILMENT_GUARD_PATTERN.test(skill.name)) return 'passive-ailment-guard'
  if (EVASION_PATTERN.test(skill.name)) return 'passive-evasion'
  if (skill.name.endsWith('Boost') || skill.name.endsWith('Amp')) {
    return 'passive-boost'
  }
  return 'passive-other'
}

/**
 * Groups skills by element, then splits passives into their five sub-groups.
 * Always returns the same 19 groups in the same order, even when the given
 * subset leaves some of them empty. Original order inside each group is kept.
 */
export function groupSkills(skills: Skill[]): SkillGroup[] {
  const groups: SkillGroup[] = [...ELEMENT_GROUPS, ...PASSIVE_GROUPS].map(
    ({ id, label }) => ({ id, label, skills: [] as Skill[] }),
  )
  const byId = new Map(groups.map((group) => [group.id, group]))

  for (const skill of skills) {
    let id: string | undefined
    if (skill.element === 'passive') {
      id = passiveGroupId(skill)
    } else if (byId.has(skill.element)) {
      id = skill.element
    }

    if (id) byId.get(id)?.skills.push(skill)
  }

  return groups
}

/**
 * Every skill the library offers for a target: every non-unique skill plus the
 * target's own unique skills. Preserves the order of `data.skills`.
 */
export function offeredSkills(data: GameData, target: string): Skill[] {
  const targetEntry = data.personas.find((entry) => entry.name === target)
  return data.skills.filter(
    (skill) =>
      !skill.unique ||
      (targetEntry !== undefined && Object.hasOwn(targetEntry.skills, skill.name)),
  )
}

/**
 * Every way the target can get the skill, in display priority order. Card and
 * inherit are reported even when the target also learns the skill natively, so
 * the library can show them as secondary tags. The kinds come only from the
 * engine's allowed sources; `owned-only` is a fallback for an inheritable skill
 * with no engine source. An unknown target or skill is blocked.
 */
export function availabilityKinds(
  data: GameData,
  target: string,
  skill: string,
): Availability[] {
  const skillEntry = data.skills.find((entry) => entry.name === skill)
  const targetEntry = data.personas.find((entry) => entry.name === target)
  if (!skillEntry || !targetEntry) return ['blocked']

  const options = sourceOptions(data, target, skill)
  const kinds: Availability[] = []
  if (options.some((option) => option.kind === 'innate')) kinds.push('innate')
  if (options.some((option) => option.kind === 'card')) kinds.push('card')
  if (options.some((option) => option.kind === 'persona')) kinds.push('inherit')
  if (kinds.length === 0 && canInherit(data, target, skill)) {
    kinds.push('owned-only')
  }
  if (kinds.length === 0) kinds.push('blocked')

  return kinds
}

/** The primary availability plus the blocked reason when nothing applies. */
export function availability(
  data: GameData,
  target: string,
  skill: string,
): AvailabilityResult {
  const kind = availabilityKinds(data, target, skill)[0]
  const reason =
    kind === 'blocked' ? sourceUnavailableReason(data, target, skill) : null
  return { kind, reason }
}
