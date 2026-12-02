import type { GameData } from '../data/types'
import { formatYen } from '../data/format'
import { effectiveResists } from '../engine/affinity'
import type { Build } from '../engine/build'
import type { Plan } from '../engine/solver'
import ResistChart from './ResistChart'
import { ORIGIN_LABELS } from './SkillRow'

type PlanSummaryProps = {
  plan: Plan
  build: Build
  data: GameData
}

/**
 * A presentational card of the finished persona for one plan: its target, its
 * skills with the origin badge from Task 27, its trait and whose it was, the
 * planned resistances, and the plan's fusion/cost totals.
 */
export default function PlanSummary({ plan, build, data }: PlanSummaryProps) {
  const persona = data.personas.find((entry) => entry.name === build.target)

  const fallbackTrait = build.trait?.name ?? 'Unknown'
  const traitText =
    build.trait !== null
      ? `Trait: ${build.trait.name} — ${build.trait.from}`
      : persona !== undefined
        ? `Trait: ${persona.trait} (own)`
        : `Trait: ${fallbackTrait}`

  return (
    <section className="plan-summary" data-testid="plan-summary">
      <h3 className="plan-summary-name" data-testid="plan-summary-name">
        {build.target}
      </h3>

      <ul className="plan-summary-skills" data-testid="plan-summary-skills">
        {build.skills.map((row, index) => (
          <li
            className="plan-summary-skill"
            key={`${row.name}-${index}`}
            data-origin={row.source.kind}
          >
            <span className="plan-summary-skill-name">{row.name}</span>
            <span
              className={`skill-origin skill-origin-${row.source.kind}`}
              data-testid="plan-summary-origin"
            >
              {ORIGIN_LABELS[row.source.kind]}
            </span>
          </li>
        ))}
      </ul>

      <p className="plan-summary-trait" data-testid="plan-summary-trait">
        {traitText}
      </p>

      {persona !== undefined ? (
        <ResistChart
          cells={effectiveResists(
            persona,
            build.skills.map((row) => row.name),
          )}
          natural={persona.resists}
          caption="Planned resistances"
        />
      ) : null}

      <p className="plan-summary-total" data-testid="plan-summary-total">
        {`${plan.fusions} fusion${plan.fusions === 1 ? '' : 's'} · about ${formatYen(plan.cost)}`}
      </p>
    </section>
  )
}
