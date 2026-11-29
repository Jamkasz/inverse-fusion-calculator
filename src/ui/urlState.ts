import type { Build, SkillSource } from '../engine/build'
import { MAX_SKILLS } from '../engine/rules'
import type { Settings } from '../settings'

/**
 * Identifies the game whose data a shared link targets. Kept as a literal so a
 * link can be rejected without importing any game data or loader.
 */
const GAME_KEY = 'p5r'

/** JSON + percent-encoding, without a leading `#`. */
export function encodeState(build: Build, settings: Settings): string {
  return encodeURIComponent(JSON.stringify({ g: GAME_KEY, build, settings }))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIntegerInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  )
}

function decodeSource(value: unknown): SkillSource | null {
  if (!isRecord(value)) return null

  switch (value.kind) {
    case 'innate':
      return { kind: 'innate' }
    case 'card':
      return { kind: 'card' }
    case 'persona':
    case 'held':
      if (typeof value.persona !== 'string') return null
      return { kind: value.kind, persona: value.persona }
    default:
      return null
  }
}

function decodeBuild(value: unknown): Build | null {
  if (!isRecord(value)) return null
  if (typeof value.target !== 'string') return null
  if (!Array.isArray(value.skills)) return null
  // A tampered link must not smuggle in more rows than a persona can hold; the
  // form would otherwise silently truncate them.
  if (value.skills.length > MAX_SKILLS) return null

  const skills: Build['skills'] = []
  for (const entry of value.skills) {
    if (!isRecord(entry)) return null
    if (typeof entry.name !== 'string' || entry.name === '') return null
    const source = decodeSource(entry.source)
    if (source === null) return null
    skills.push({ name: entry.name, source })
  }

  let trait: Build['trait'] = null
  if (value.trait !== null) {
    if (!isRecord(value.trait)) return null
    if (
      typeof value.trait.name !== 'string' ||
      typeof value.trait.from !== 'string'
    ) {
      return null
    }
    trait = { name: value.trait.name, from: value.trait.from }
  }

  return { target: value.target, skills, trait }
}

function decodeSettings(value: unknown): Settings | null {
  if (!isRecord(value)) return null

  const ownedDlc = value.ownedDlc
  if (
    !Array.isArray(ownedDlc) ||
    !ownedDlc.every((entry) => typeof entry === 'string')
  ) {
    return null
  }

  if (typeof value.allowRare !== 'boolean') return null
  if (!isIntegerInRange(value.maxDepth, 1, 6)) return null
  if (
    value.playerLevel !== null &&
    !isIntegerInRange(value.playerLevel, 1, 99)
  ) {
    return null
  }

  return {
    ownedDlc: ownedDlc as string[],
    allowRare: value.allowRare,
    maxDepth: value.maxDepth,
    playerLevel: value.playerLevel,
  }
}

/**
 * Parses a URL hash (with or without a leading `#`) back into a build and
 * settings. Never throws: any empty, malformed, foreign or stale payload yields
 * `null`. Persona and skill names are not checked against game data, so a link
 * from older data still decodes and then fails `validateBuild` explicitly.
 */
export function decodeState(
  hash: string,
): { build: Build; settings: Settings } | null {
  if (typeof hash !== 'string') return null

  let raw = hash
  if (raw.startsWith('#')) raw = raw.slice(1)
  if (raw === '') return null

  let parsed: unknown
  try {
    parsed = JSON.parse(decodeURIComponent(raw))
  } catch {
    return null
  }

  if (!isRecord(parsed)) return null
  if (parsed.g !== GAME_KEY) return null

  const build = decodeBuild(parsed.build)
  if (build === null) return null

  const settings = decodeSettings(parsed.settings)
  if (settings === null) return null

  return { build, settings }
}
