import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/load'
import type { Settings } from '../src/settings'
import { DEFAULT_SETTINGS } from '../src/settings'
import type { Build, SkillSource } from '../src/engine/build'
import type { Node, Plan } from '../src/engine/solver'
import { solve } from '../src/engine/solver'
import { replay } from './helpers/replay'
import { ADVANCED_ONE, MANY_RECIPES } from './helpers/fixtures'

const data = loadGameData({ ownedDlc: [] })
const settings: Settings = { ...DEFAULT_SETTINGS }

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

function card(name: string): SkillRow {
  return { name, source: { kind: 'card' } }
}

function expectValid(plan: Plan, source: Build): void {
  expect(replay(data, settings, source, plan)).toEqual([])
}

/** The distinct root ingredient set a plan uses; a root leaf is itself. */
function rootIngredients(node: Node): string[] {
  if (node.recipe === null) return [node.persona]
  return node.recipe.ingredients.map((ingredient) => ingredient.persona)
}

function rootKey(plan: Plan): string {
  return [...rootIngredients(plan.root)].sort().join('|')
}

describe('solve with ranked alternatives', () => {
  it('returns five one-fusion alternatives with distinct root ingredients', () => {
    const fixture = MANY_RECIPES!
    const source = build(fixture.target, [
      persona(fixture.skill, fixture.source),
    ])
    const plans = solve(data, settings, source)

    expect(plans).toHaveLength(5)
    for (const plan of plans) {
      expect(plan.fusions).toBe(1)
      expectValid(plan, source)
    }

    const costs = plans.map((plan) => plan.cost)
    expect(costs).toEqual([...costs].sort((a, b) => a - b))

    const keys = plans.map(rootKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('honours maxPlans for the same build', () => {
    const fixture = MANY_RECIPES!
    const source = build(fixture.target, [
      persona(fixture.skill, fixture.source),
    ])
    const plans = solve(data, settings, source, { maxPlans: 2 })

    expect(plans).toHaveLength(2)
    for (const plan of plans) expectValid(plan, source)
  })

  it('returns one plan for a build with a single viable root recipe', () => {
    // Neko Shogun is only produced by Kodama + Sudama + Anzu, so there is no
    // alternative root ingredient set.
    const fixture = ADVANCED_ONE!
    const source = build(fixture.target, [
      persona(fixture.skill, fixture.source),
    ])
    const plans = solve(data, settings, source)

    expect(plans).toHaveLength(1)
    expect(plans[0].fusions).toBe(1)
    expectValid(plans[0], source)
  })

  it('returns the single zero-fusion plan when nothing must be inherited', () => {
    const source = build('Agathion', [innate('Zio'), card('Abysmal Surge')])
    const plans = solve(data, settings, source)

    expect(plans).toHaveLength(1)
    expect(plans[0].fusions).toBe(0)
    expect(plans[0].cost).toBe(0)
    expect(plans[0].root.recipe).toBeNull()
    expectValid(plans[0], source)
  })

  it('returns no plans when maxPlans is zero', () => {
    const fixture = MANY_RECIPES!
    const source = build(fixture.target, [
      persona(fixture.skill, fixture.source),
    ])

    expect(solve(data, settings, source, { maxPlans: 0 })).toEqual([])
  })
})
