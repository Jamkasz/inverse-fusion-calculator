import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/load'
import type { Build, SkillSource } from '../src/engine/build'
import { explainFailure } from '../src/engine/diagnostics'
import type { Settings } from '../src/settings'
import { DEFAULT_SETTINGS } from '../src/settings'
import { DIRECT, OVER_CAPACITY, TWO_STEP, UNREACHABLE } from './helpers/fixtures'

const noDlcData = loadGameData({ ownedDlc: [] })
const allDlc = noDlcData.dlcGroups.flat()
const allDlcData = loadGameData({ ownedDlc: allDlc })

function settings(overrides: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...overrides }
}

function personaRow(
  name: string,
  source: string,
): { name: string; source: SkillSource } {
  return { name, source: { kind: 'persona', persona: source } }
}

function build(
  target: string,
  skills: Build['skills'],
  trait: Build['trait'] = null,
): Build {
  return { target, skills, trait }
}

describe('explainFailure', () => {
  it('reports an inherited skill that no chain can carry to the target', () => {
    const fixture = UNREACHABLE!
    const current = build(fixture.target, [
      personaRow(fixture.skill, fixture.source),
    ])

    const failure = explainFailure(
      noDlcData,
      settings(),
      current,
      allDlcData,
    )

    expect(failure.code).toBe('SKILL_UNREACHABLE')
    expect(failure.skill).toBe(fixture.skill)
    expect(failure.message).toBe(
      `${fixture.source} cannot pass ${fixture.skill} to ${fixture.target} by any chain`,
    )
  })

  it('reports the highest fused base level when the player level blocks the plan', () => {
    const fixture = DIRECT!
    const current = build(fixture.target, [
      personaRow(fixture.skill, fixture.source),
    ])

    const failure = explainFailure(
      noDlcData,
      settings({ playerLevel: 60 }),
      current,
    )

    expect(failure.code).toBe('NEEDS_HIGHER_LEVEL')
    expect(failure.message).toBe('Needs player level 75')
  })

  it('reports that treasure demon fusions would make the build solvable', () => {
    const current = build('Agathion', [
      personaRow('Atomic Flare', 'Orichalcum'),
    ])

    const failure = explainFailure(
      noDlcData,
      settings({ allowRare: false }),
      current,
    )

    expect(failure.code).toBe('NEEDS_RARE')
    expect(failure.message).toBe(
      'Only possible with treasure demon fusions enabled',
    )
  })

  it('reports that all DLC personas would make the build solvable', () => {
    const current = build('Orpheus', [
      { name: 'Cadenza', source: { kind: 'innate' } },
    ])

    const failure = explainFailure(
      noDlcData,
      settings(),
      current,
      allDlcData,
    )

    expect(failure.code).toBe('NEEDS_DLC')
    expect(failure.message).toBe(
      'Only possible with all DLC personas owned',
    )
  })

  it('reports the fusion depth the build needs', () => {
    const fixture = TWO_STEP!
    const current = build(fixture.target, [
      personaRow(fixture.skill, fixture.source),
    ])

    const failure = explainFailure(
      noDlcData,
      settings({ maxDepth: 1 }),
      current,
    )

    expect(failure.code).toBe('DEPTH_TOO_LOW')
    expect(failure.message).toBe('Needs fusion depth 2')
  })

  it('does not blame DLC when the all-DLC data is the current data', () => {
    // With no 4th argument, `allData` is the same no-DLC dataset. Owning DLC
    // cannot explain an empty solve here, so NEEDS_DLC must not fire.
    const current = build('Agathion', [
      personaRow('Atomic Flare', 'Orichalcum'),
    ])

    const failure = explainFailure(
      noDlcData,
      settings({ allowRare: false, playerLevel: 1 }),
      current,
    )

    expect(failure.code).not.toBe('NEEDS_DLC')
    expect(failure.code).toBe('COMBINATION_INFEASIBLE')
  })

  it('reports items that are reachable alone but not together', () => {
    const fixture = OVER_CAPACITY!
    const current = build(
      fixture.target,
      fixture.skills.map((entry) => personaRow(entry.skill, entry.source)),
    )

    const failure = explainFailure(noDlcData, settings(), current)

    expect(failure.code).toBe('COMBINATION_INFEASIBLE')
    expect(failure.message).toBe(
      'Each item can reach the target, but not all together within 4 fusions',
    )
  })

  it('falls back to combination when nothing needs inheriting', () => {
    const current = build('Abaddon', [
      { name: 'Mabufudyne', source: { kind: 'innate' } },
    ])

    const failure = explainFailure(noDlcData, settings(), current)

    expect(failure.code).toBe('COMBINATION_INFEASIBLE')
    expect(failure.message).toBe(
      'Each item can reach the target, but not all together within 4 fusions',
    )
  })
})
