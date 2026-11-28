import type { GameData } from '../data/types'
import type { Settings } from '../settings'
import type { Build } from './build'
import { createFusion } from './fusion'
import { buildRecipeIndex } from './recipes'
import { skillReach, traitReach } from './reach'
import type { Node, Plan } from './solver'
import { solve } from './solver'

export type Failure = { code: string; message: string; skill?: string }

/** Every DLC persona name, taken from the intact groups in `allData`. */
function allDlcNames(allData: GameData): string[] {
  return allData.dlcGroups.flat()
}

/**
 * The highest base level among the plan's fused nodes (nodes with a recipe).
 * A plan with no fusion returns `null`. Levels come from the data the plan was
 * solved against, so every node has an entry there.
 */
function highestFusedLevel(data: GameData, plan: Plan): number | null {
  const personaByName = new Map(
    data.personas.map((persona) => [persona.name, persona]),
  )

  let highest: number | null = null
  const pending: Node[] = [plan.root]
  while (pending.length > 0) {
    const node = pending.pop()
    if (!node || node.recipe === null) continue
    const persona = personaByName.get(node.persona)
    if (persona && (highest === null || persona.level > highest)) {
      highest = persona.level
    }
    pending.push(...node.recipe.ingredients)
  }
  return highest
}

/**
 * Why a build has no plan, as the first applicable explanation in a fixed
 * order: an unreachable item, the player level, treasure-demon fusions, DLC,
 * too little depth, or a combination that only fails as a whole.
 *
 * `data` is the DLC-filtered data the solve ran against; `allData` is an
 * optional all-DLC dataset the caller already has (the engine never loads the
 * JSON itself). The broad checks solve with rare fusions and no player level so
 * each explanation isolates one restriction. Pure: it returns a value and never
 * recurses.
 */
export function explainFailure(
  data: GameData,
  settings: Settings,
  build: Build,
  allData: GameData = data,
): Failure {
  const allDlc = allDlcNames(allData)
  const unrestricted: Settings = {
    ...settings,
    ownedDlc: allDlc,
    allowRare: true,
    playerLevel: null,
  }
  const broadRecipes = buildRecipeIndex(
    allData,
    createFusion(allData, { allowRare: true }),
    null,
  )

  const inherited = build.skills.filter(
    (row) => row.source.kind === 'persona' || row.source.kind === 'held',
  )
  // A build with nothing to inherit needs no fusion at all, so no fusion
  // restriction can be the reason it has no plan.
  const hasInheritedItems = inherited.length > 0 || build.trait !== null

  // 1. An item no chain can carry to the target, even with every restriction
  // lifted. Checked first because nothing else can help it.
  for (const row of inherited) {
    if (row.source.kind !== 'persona' && row.source.kind !== 'held') continue
    const reach = skillReach(
      allData,
      broadRecipes,
      row.name,
      row.source.persona,
    )
    if (!reach.has(build.target)) {
      return {
        code: 'SKILL_UNREACHABLE',
        skill: row.name,
        message: `${row.source.persona} cannot pass ${row.name} to ${build.target} by any chain`,
      }
    }
  }
  if (build.trait !== null) {
    const reach = traitReach(allData, broadRecipes, build.trait.from)
    if (!reach.has(build.target)) {
      return {
        code: 'SKILL_UNREACHABLE',
        skill: build.trait.name,
        message: `${build.trait.from} cannot pass ${build.trait.name} to ${build.target} by any chain`,
      }
    }
  }

  // 2. Only the player level blocks the plan.
  if (settings.playerLevel !== null) {
    const plans = solve(
      data,
      { ...settings, playerLevel: null },
      build,
      { maxPlans: 1 },
    )
    const plan = plans[0]
    if (plan) {
      const level = highestFusedLevel(data, plan)
      if (level !== null && level > settings.playerLevel) {
        return {
          code: 'NEEDS_HIGHER_LEVEL',
          message: `Needs player level ${level}`,
        }
      }
    }
  }

  // 3. Only treasure-demon fusions block the plan.
  if (hasInheritedItems && !settings.allowRare) {
    const plans = solve(
      data,
      { ...settings, allowRare: true },
      build,
      { maxPlans: 1 },
    )
    if (plans.length > 0) {
      return {
        code: 'NEEDS_RARE',
        message: 'Only possible with treasure demon fusions enabled',
      }
    }
  }

  // 4. Only missing DLC blocks the plan. This can only be the explanation when
  // the all-DLC dataset actually has personas the current data lacks; owning
  // DLC cannot help a solve whose data already contains every persona.
  if (allData.personas.length > data.personas.length) {
    const plans = solve(allData, unrestricted, build, { maxPlans: 1 })
    if (plans.length > 0) {
      return {
        code: 'NEEDS_DLC',
        message: 'Only possible with all DLC personas owned',
      }
    }
  }

  // 5. Each item is reachable, but some need more fusions than allowed.
  let maxDistance: number | null = null
  for (const row of inherited) {
    if (row.source.kind !== 'persona' && row.source.kind !== 'held') continue
    const distance = skillReach(
      allData,
      broadRecipes,
      row.name,
      row.source.persona,
    ).get(build.target)
    if (
      distance !== undefined &&
      (maxDistance === null || distance > maxDistance)
    ) {
      maxDistance = distance
    }
  }
  if (build.trait !== null) {
    const distance = traitReach(
      allData,
      broadRecipes,
      build.trait.from,
    ).get(build.target)
    if (
      distance !== undefined &&
      (maxDistance === null || distance > maxDistance)
    ) {
      maxDistance = distance
    }
  }
  if (maxDistance !== null && maxDistance > settings.maxDepth) {
    return {
      code: 'DEPTH_TOO_LOW',
      message: `Needs fusion depth ${maxDistance}`,
    }
  }

  // 6. Each item can arrive, but they cannot all fit in one plan.
  return {
    code: 'COMBINATION_INFEASIBLE',
    message: `Each item can reach the target, but not all together within ${settings.maxDepth} fusions`,
  }
}
