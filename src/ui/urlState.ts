import type { Build, SkillSource } from '../engine/build'
import { MAX_SKILLS } from '../engine/rules'
import { DEFAULT_SETTINGS } from '../settings'
import type { Settings } from '../settings'

/**
 * Identifies the game whose data a shared link targets. Kept as a literal so a
 * link can be rejected without importing any game data or loader.
 */
const GAME_KEY = 'p5r'

/** The current link format: `2.` followed by base64url of UTF-8 JSON. */
const FORMAT_PREFIX = '2.'

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function fromBase64Url(value: string): string | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/')
    const remainder = padded.length % 4
    const full =
      remainder === 0 ? padded : padded + '='.repeat(4 - remainder)
    const binary = atob(full)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * `DEFAULT_SETTINGS.ownedDlc` is the empty list; compare by content so a link
 * that happens to hold the same names but a different array still drops them.
 */
function sameOwnedDlc(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false
  return left.every((name, index) => name === right[index])
}

function encodeSettings(settings: Settings): Partial<Settings> {
  const payload: Partial<Settings> = {}
  if (!sameOwnedDlc(settings.ownedDlc, DEFAULT_SETTINGS.ownedDlc)) {
    payload.ownedDlc = settings.ownedDlc
  }
  if (settings.allowRare !== DEFAULT_SETTINGS.allowRare) {
    payload.allowRare = settings.allowRare
  }
  if (settings.maxDepth !== DEFAULT_SETTINGS.maxDepth) {
    payload.maxDepth = settings.maxDepth
  }
  if (settings.playerLevel !== DEFAULT_SETTINGS.playerLevel) {
    payload.playerLevel = settings.playerLevel
  }
  return payload
}

/**
 * Writes format 2 only: a skill row that comes from the target's own moveset is
 * stored as its bare name, a `null` trait is omitted, and settings equal to the
 * defaults are left out. Characters are not percent-encoded.
 */
export function encodeState(build: Build, settings: Settings): string {
  const payload = {
    g: GAME_KEY,
    build: {
      target: build.target,
      skills: build.skills.map((skill) =>
        skill.source.kind === 'innate'
          ? skill.name
          : { name: skill.name, source: skill.source },
      ),
      ...(build.trait === null ? {} : { trait: build.trait }),
    },
    settings: encodeSettings(settings),
  }
  return `${FORMAT_PREFIX}${toBase64Url(JSON.stringify(payload))}`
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

function decodeBuild(value: unknown, format2: boolean): Build | null {
  if (!isRecord(value)) return null
  if (typeof value.target !== 'string') return null
  if (!Array.isArray(value.skills)) return null
  // A tampered link must not smuggle in more rows than a persona can hold; the
  // form would otherwise silently truncate them.
  if (value.skills.length > MAX_SKILLS) return null

  const skills: Build['skills'] = []
  for (const entry of value.skills) {
    // Format 2 stores an innate row as its bare name; anything else is an
    // object with a validated source, exactly as the legacy format.
    if (format2 && typeof entry === 'string') {
      if (entry === '') return null
      skills.push({ name: entry, source: { kind: 'innate' } })
      continue
    }
    if (!isRecord(entry)) return null
    if (typeof entry.name !== 'string' || entry.name === '') return null
    const source = decodeSource(entry.source)
    if (source === null) return null
    skills.push({ name: entry.name, source })
  }

  let trait: Build['trait'] = null
  if (format2 && value.trait === undefined) {
    trait = null
  } else if (value.trait !== null) {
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

function decodeSettings(value: unknown, format2: boolean): Settings | null {
  // Format 2 omits defaults, so an absent `settings` object and absent keys
  // fall back to fresh defaults. The legacy format requires every key.
  if (format2 && value === undefined) {
    return { ...DEFAULT_SETTINGS, ownedDlc: [] }
  }
  if (!isRecord(value)) return null

  const settings: Settings = format2
    ? { ...DEFAULT_SETTINGS, ownedDlc: [] }
    : ({ ownedDlc: [], allowRare: false, maxDepth: 4, playerLevel: null } as Settings)

  if (format2 && value.ownedDlc === undefined) {
    // keep the default empty list
  } else {
    const ownedDlc = value.ownedDlc
    if (
      !Array.isArray(ownedDlc) ||
      !ownedDlc.every((entry) => typeof entry === 'string')
    ) {
      return null
    }
    settings.ownedDlc = ownedDlc as string[]
  }

  if (format2 && value.allowRare === undefined) {
    // keep the default
  } else {
    if (typeof value.allowRare !== 'boolean') return null
    settings.allowRare = value.allowRare
  }

  if (format2 && value.maxDepth === undefined) {
    // keep the default
  } else {
    if (!isIntegerInRange(value.maxDepth, 1, 6)) return null
    settings.maxDepth = value.maxDepth
  }

  if (format2 && value.playerLevel === undefined) {
    // keep the default
  } else {
    if (
      value.playerLevel !== null &&
      !isIntegerInRange(value.playerLevel, 1, 99)
    ) {
      return null
    }
    settings.playerLevel = value.playerLevel as number | null
  }

  return settings
}

/**
 * Parses a URL hash (with or without a leading `#`) back into a build and
 * settings. Never throws: any empty, malformed, foreign or stale payload yields
 * `null`. Format 2 (`2.` + base64url) and the legacy percent-encoded JSON are
 * both accepted; any other numbered prefix is rejected as an unknown format.
 * Persona and skill names are not checked against game data, so a link from
 * older data still decodes and then fails `validateBuild` explicitly.
 */
export function decodeState(
  hash: string,
): { build: Build; settings: Settings } | null {
  if (typeof hash !== 'string') return null

  let raw = hash
  if (raw.startsWith('#')) raw = raw.slice(1)
  if (raw === '') return null

  let format2 = false
  if (raw.startsWith(FORMAT_PREFIX)) {
    format2 = true
  } else if (/^\d+\./.test(raw)) {
    // A future or unknown numbered format: do not try to read it as JSON.
    return null
  }

  let jsonText: string | null
  if (format2) {
    jsonText = fromBase64Url(raw.slice(FORMAT_PREFIX.length))
  } else {
    try {
      jsonText = decodeURIComponent(raw)
    } catch {
      return null
    }
  }
  if (jsonText === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    return null
  }

  if (!isRecord(parsed)) return null
  if (parsed.g !== GAME_KEY) return null

  const build = decodeBuild(parsed.build, format2)
  if (build === null) return null

  const settings = decodeSettings(parsed.settings, format2)
  if (settings === null) return null

  return { build, settings }
}
