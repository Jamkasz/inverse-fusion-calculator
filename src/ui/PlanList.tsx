import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { GameData } from '../data/types'
import type { Build } from '../engine/build'
import type { Failure } from '../engine/diagnostics'
import type { Plan } from '../engine/solver'
import { toSteps } from '../engine/plan'
import PlanSteps from './PlanSteps'
import PlanTree from './PlanTree'

const MAX_TABS = 5

function tabLabel(plan: Plan): string {
  const noun = plan.fusions === 1 ? 'fusion' : 'fusions'
  return `${plan.fusions} ${noun} · ~¥${plan.cost}`
}

/**
 * Up to five ranked plans as tabs. The visible tab shows that plan's
 * step-by-step instructions followed by its fusion tree. Changing the plans
 * resets the selection to the best (first) one.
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
        <PlanSteps steps={toSteps(data, build, selectedPlan)} data={data} />
        <PlanTree plan={selectedPlan} />
      </div>
    </div>
  )
}
