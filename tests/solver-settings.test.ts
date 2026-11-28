import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/load'
import type { GameData, Persona } from '../src/data/types'
import type { Build, SkillSource } from '../src/engine/build'
import type { Node, Plan } from '../src/engine/solver'
import { solve } from '../src/engine/solver'
import type { Settings } from '../src/settings'
import { DEFAULT_SETTINGS } from '../src/settings'
import { replay } from './helpers/replay'
import { DIRECT, MANY_RECIPES, TWO_STEP } from './helpers/fixtures'

const noDlcData = loadGameData({ ownedDlc: [] })
const allDlc = noDlcData.dlcGroups.flat()
const allDlcData = loadGameData({ ownedDlc: allDlc })
const personaByName = new Map<string, Persona>(
  noDlcData.personas.map((persona) => [persona.name, persona]),
)

type SkillRow = { name: string; source: SkillSource }

function build(
  target: string,
  skills: SkillRow[],
  trait: Build['trait'] = null,
): Build {
  return { target, skills, trait }
}

function persona(name: string, source: string): SkillRow {
  return { name, source: { kind: 'persona', persona: source } }
}

function innate(name: string): SkillRow {
  return { name, source: { kind: 'innate' } }
}

function settings(overrides: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...overrides }
}

function directBuild(): Build {
  const fixture = DIRECT!
  return build(fixture.target, [persona(fixture.skill, fixture.source)])
}

function manyRecipesBuild(): Build {
  const fixture = MANY_RECIPES!
  return build(fixture.target, [persona(fixture.skill, fixture.source)])
}

function twoStepBuild(): Build {
  const fixture = TWO_STEP!
  return build(fixture.target, [persona(fixture.skill, fixture.source)])
}

function fusedNodes(node: Node, out: Node[] = []): Node[] {
  if (node.recipe === null) return out
  out.push(node)
  for (const ingredient of node.recipe.ingredients) {
    fusedNodes(ingredient, out)
  }
  return out
}

/** A rare source that reaches Agathion only through a mixed rare fusion. */
function rareContrastBuild(): Build {
  return build('Agathion', [persona('Atomic Flare', 'Orichalcum')])
}

function isMixedRareNode(node: Node): boolean {
  if (node.recipe === null) return false
  const ingredients = node.recipe.ingredients.map(
    (ingredient) => ingredient.persona,
  )
  const rareCount = ingredients.filter(
    (name) => personaByName.get(name)?.rare === true,
  ).length
  return rareCount > 0 && rareCount < ingredients.length
}

function hasMixedRareFusion(plan: Plan): boolean {
  return fusedNodes(plan.root).some(isMixedRareNode)
}

function expectValid(data: GameData, source: Settings, current: Build, plans: Plan[]) {
  for (const plan of plans) {
    expect(replay(data, source, current, plan)).toEqual([])
  }
}

describe('solve with settings', () => {
  it('rejects a target above the player level and solves without the limit', () => {
    const current = directBuild()

    expect(solve(noDlcData, settings({ playerLevel: 60 }), current)).toEqual([])

    const plans = solve(noDlcData, settings({ playerLevel: null }), current)
    expect(plans.length).toBeGreaterThan(0)
    expectValid(noDlcData, settings({ playerLevel: null }), current, plans)
  })

  it('keeps every fused node at or below the player level', () => {
    const current = directBuild()
    const limited = settings({ playerLevel: 75 })
    const plans = solve(noDlcData, limited, current)

    expect(plans.length).toBeGreaterThan(0)
    for (const plan of plans) {
      for (const node of fusedNodes(plan.root)) {
        const persona = personaByName.get(node.persona)
        expect(persona).toBeDefined()
        expect(persona!.level).toBeLessThanOrEqual(75)
      }
    }
    expectValid(noDlcData, limited, current, plans)
  })

  it('never mixes a rare and a non-rare ingredient while rare fusions are off', () => {
    const off = settings({ allowRare: false })

    for (const current of [directBuild(), manyRecipesBuild()]) {
      const plans = solve(noDlcData, off, current)
      expect(plans.length).toBeGreaterThan(0)
      for (const plan of plans) {
        expect(hasMixedRareFusion(plan)).toBe(false)
      }
      expectValid(noDlcData, off, current, plans)
    }
  })

  it('allows a mixed rare fusion only when treasure demon fusions are on', () => {
    const current = rareContrastBuild()
    const off = settings({ allowRare: false })
    const on = settings({ allowRare: true })

    // Without rare fusions the only route (a mixed Orichalcum + Slime fusion
    // to Agathion) is unavailable, so no plan exists.
    const withoutRare = solve(noDlcData, off, current)
    expect(withoutRare).toEqual([])
    expectValid(noDlcData, off, current, withoutRare)

    const withRare = solve(noDlcData, on, current)
    expect(withRare.length).toBeGreaterThan(0)
    expect(withRare.some(hasMixedRareFusion)).toBe(true)

    const contrast = withRare.find(hasMixedRareFusion)!
    const mixedNodes = fusedNodes(contrast.root).filter(isMixedRareNode)
    expect(mixedNodes.length).toBeGreaterThan(0)
    expect(
      mixedNodes.some((node) =>
        node.recipe!.ingredients.some(
          (ingredient) => ingredient.persona === 'Orichalcum',
        ),
      ),
    ).toBe(true)
    expect(
      mixedNodes.some((node) =>
        node.recipe!.ingredients.some(
          (ingredient) => personaByName.get(ingredient.persona)?.rare === false,
        ),
      ),
    ).toBe(true)

    expectValid(noDlcData, on, current, withRare)
  })

  it('finds a DLC target only when its DLC is owned', () => {
    const current = build('Orpheus', [innate('Cadenza')])

    expect(noDlcData.personas.some((entry) => entry.name === 'Orpheus')).toBe(
      false,
    )
    expect(solve(noDlcData, settings(), current)).toEqual([])

    expect(allDlcData.personas.some((entry) => entry.name === 'Orpheus')).toBe(
      true,
    )
    const owned = settings({ ownedDlc: allDlc })
    const plans = solve(allDlcData, owned, current)
    expect(plans).toHaveLength(1)
    expect(plans[0].fusions).toBe(0)
    expectValid(allDlcData, owned, current, plans)
  })

  it('honours maxDepth', () => {
    const current = twoStepBuild()

    expect(solve(noDlcData, settings({ maxDepth: 1 }), current)).toEqual([])

    const deep = solve(noDlcData, settings({ maxDepth: 2 }), current)
    expect(deep.length).toBeGreaterThan(0)
    expect(deep[0].fusions).toBe(2)
    expectValid(noDlcData, settings({ maxDepth: 2 }), current, deep)
  })

  it('returns plans that replay under the same settings', () => {
    const cases: { data: GameData; settings: Settings; build: Build }[] = [
      {
        data: noDlcData,
        settings: settings({ playerLevel: 75 }),
        build: directBuild(),
      },
      {
        data: noDlcData,
        settings: settings({ allowRare: false }),
        build: manyRecipesBuild(),
      },
      {
        data: noDlcData,
        settings: settings({ maxDepth: 2 }),
        build: twoStepBuild(),
      },
      {
        data: allDlcData,
        settings: settings({ ownedDlc: allDlc }),
        build: build('Orpheus', [innate('Cadenza')]),
      },
    ]

    for (const entry of cases) {
      const plans = solve(entry.data, entry.settings, entry.build)
      expect(plans.length).toBeGreaterThan(0)
      expectValid(entry.data, entry.settings, entry.build, plans)
    }
  })
})
