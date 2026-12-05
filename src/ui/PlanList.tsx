import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { GameData } from '../data/types'
import { formatYen } from '../data/format'
import type { Build } from '../engine/build'
import type { Failure } from '../engine/diagnostics'
import { toSteps } from '../engine/plan'
import type { Step } from '../engine/plan'
import type { Plan } from '../engine/solver'
import PlanSteps, { YouNeed } from './PlanSteps'
import PlanSummary from './PlanSummary'
import PlanTree from './PlanTree'

const MAX_TABS = 5

type ObtainStep = Extract<Step, { kind: 'obtain' }>
type NumberedStep = Exclude<Step, { kind: 'obtain' }>

function tabLabel(plan: Plan): string {
  const noun = plan.fusions === 1 ? 'fusion' : 'fusions'
  return `${plan.fusions} ${noun} · about ${formatYen(plan.cost)}`
}

/**
 * Up to five ranked plans as tabs. The visible tab shows that plan's summary,
 * the starting personas it needs, its numbered steps and its fusion tree folded
 * under a closed `<details>`. Changing the plans resets the selection to the
 * best (first) one.
 *
 * The tabs use the standard tablist keyboard model: one panel, every tab
 * points at it with `aria-controls`, the panel is labelled by the active tab,
 * and only the active tab is in the tab order. Arrow keys, Home and End move
 * the selection and focus.
 */
export default function PlanList({
  plans,
  data,
  build,
  busy = false,
  failure,
  maxDepth = 4,
}: {
  plans: Plan[]
  data: GameData
  build: Build
  busy?: boolean
  failure?: Failure
  maxDepth?: number
}) {
  const shown = plans.slice(0, MAX_TABS)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const baseId = useId()
  const panelId = `${baseId}-panel`
  const tabId = (index: number) => `${baseId}-tab-${index}`

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    setSelectedIndex(0)
  }, [plans])

  if (shown.length === 0) {
    return (
      <div className="plan-list" aria-busy={busy} data-testid="plan-list">
        <p className="plan-failure" data-testid="plan-failure">
          {failure?.message ?? `No plan found within ${maxDepth} fusions`}
        </p>
      </div>
    )
  }

  // Clamp in case a shorter plan list arrives before the reset effect runs.
  const activeIndex = Math.min(selectedIndex, shown.length - 1)
  const selectedPlan = shown[activeIndex]

  // Compute the steps once; the panel partitions them into the obtain checklist
  // and the numbered instructions.
  const steps = toSteps(data, build, selectedPlan)
  const obtains: ObtainStep[] = []
  const numbered: NumberedStep[] = []
  for (const step of steps) {
    if (step.kind === 'obtain') obtains.push(step)
    else numbered.push(step)
  }
  const orderedObtains: ObtainStep[] = [
    ...obtains.filter((step) => step.learns.length > 0 || step.holds.length > 0),
    ...obtains.filter(
      (step) => step.learns.length === 0 && step.holds.length === 0,
    ),
  ]

  function selectAndFocus(index: number) {
    setSelectedIndex(index)
    tabRefs.current[index]?.focus()
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    const last = shown.length - 1
    let next: number | null = null
    switch (event.key) {
      case 'ArrowLeft':
        next = activeIndex === 0 ? last : activeIndex - 1
        break
      case 'ArrowRight':
        next = activeIndex === last ? 0 : activeIndex + 1
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = last
        break
      default:
        return
    }
    event.preventDefault()
    selectAndFocus(next)
  }

  return (
    <div className="plan-list" aria-busy={busy} data-testid="plan-list">
      <div className="plan-tabs" role="tablist" aria-label="Fusion plans">
        {shown.map((plan, index) => (
          <button
            key={index}
            ref={(element) => {
              tabRefs.current[index] = element
            }}
            type="button"
            role="tab"
            id={tabId(index)}
            className={
              index === activeIndex
                ? 'plan-tab plan-tab-selected'
                : 'plan-tab'
            }
            aria-selected={index === activeIndex}
            aria-controls={panelId}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => setSelectedIndex(index)}
            onKeyDown={handleKeyDown}
          >
            {tabLabel(plan)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(activeIndex)}
        className="plan-panel"
      >
        <div className="plan-header" data-testid="plan-header">
          {tabLabel(selectedPlan)}
        </div>
        <PlanSummary plan={selectedPlan} build={build} data={data} />
        {orderedObtains.length > 0 ? (
          <YouNeed steps={orderedObtains} data={data} />
        ) : null}
        <PlanSteps steps={numbered} data={data} plan={selectedPlan} />
        <details className="plan-tree-details">
          <summary>Show as a tree</summary>
          <PlanTree plan={selectedPlan} />
        </details>
      </div>
    </div>
  )
}
