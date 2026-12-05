import { Fragment, useId, useLayoutEffect, useState } from 'react'
import type { GameData } from '../data/types'
import type { Step } from '../engine/plan'
import type { Plan } from '../engine/solver'
import CardSourceList from './CardSourceList'

const PERSONA_URL =
  'https://chinhodado.github.io/persona5_calculator/indexRoyal.html#/persona/'

type NumberedStep = Exclude<Step, { kind: 'obtain' }>
type ObtainStep = Extract<Step, { kind: 'obtain' }>

function PersonaLink({ name }: { name: string }) {
  return (
    <a
      className="plan-persona-link"
      href={`${PERSONA_URL}${encodeURIComponent(name)}`}
      target="_blank"
      rel="noreferrer"
    >
      {name}
      <span aria-hidden="true"> ↗</span>
      <span className="visually-hidden">
        {' '}
        opens the reference calculator in a new tab
      </span>
    </a>
  )
}

function SkillName({ name, data }: { name: string; data: GameData }) {
  const skill = data.skills.find((entry) => entry.name === name)
  return (
    <span className="plan-skill" title={skill?.effect}>
      {name}
    </span>
  )
}

function TraitName({ name, data }: { name: string; data: GameData }) {
  const trait = data.traits.find((entry) => entry.name === name)
  return (
    <span className="plan-trait" title={trait?.effect}>
      {name}
    </span>
  )
}

function SkillList({ names, data }: { names: string[]; data: GameData }) {
  return (
    <>
      {names.map((name, index) => (
        <Fragment key={`${index}-${name}`}>
          {index > 0 ? ', ' : null}
          <SkillName name={name} data={data} />
        </Fragment>
      ))}
    </>
  )
}

/**
 * The starting personas a plan needs: the `obtain` steps lifted out of the
 * numbered instructions. Sources come first (already ordered by PlanList),
 * plain fusion partners last.
 */
export function YouNeed({
  steps,
  data,
}: {
  steps: ObtainStep[]
  data: GameData
}) {
  return (
    <section className="plan-you-need" data-testid="plan-you-need">
      <h3 className="plan-you-need-heading">You need</h3>
      <ul className="plan-you-need-list">
        {steps.map((step, index) => (
          <li
            key={`${index}-${step.persona}`}
            data-testid="plan-need"
            data-persona={step.persona}
          >
            <YouNeedBody step={step} data={data} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function YouNeedBody({ step, data }: { step: ObtainStep; data: GameData }) {
  const persona = <PersonaLink name={step.persona} />
  if (step.holds.length > 0) {
    return (
      <p className="plan-step-main">
        Your {persona} that already has{' '}
        <SkillList names={step.holds} data={data} />.
        {step.learns.length > 0 ? (
          step.levelTo !== null ? (
            <>
              {' '}Level it to Lv {step.levelTo} to learn{' '}
              <SkillList names={step.learns} data={data} />.
            </>
          ) : (
            <>
              {' '}It also knows{' '}
              <SkillList names={step.learns} data={data} />.
            </>
          )
        ) : null}
      </p>
    )
  }
  if (step.learns.length > 0) {
    return (
      <p className="plan-step-main">
        {persona}
        {step.levelTo !== null ? <> at Lv {step.levelTo}</> : null}
        {' — knows '}
        <SkillList names={step.learns} data={data} />.
      </p>
    )
  }
  return <p className="plan-step-main">{persona}</p>
}

function StepBody({ step, data }: { step: NumberedStep; data: GameData }) {
  switch (step.kind) {
    case 'fuse':
      return (
        <>
          <p className="plan-step-main">
            Fuse{' '}
            {step.ingredients.map((name, index) => (
              <Fragment key={`${index}-${name}`}>
                {index > 0 ? ' + ' : null}
                <PersonaLink name={name} />
              </Fragment>
            ))}
            {' → '}
            <PersonaLink name={step.result} />.
            {step.inherit.length > 0 ? (
              <>
                {' Inherit '}
                <SkillList names={step.inherit} data={data} />.
              </>
            ) : null}
            {step.trait !== null ? (
              <>
                {' Trait: '}
                <TraitName name={step.trait.name} data={data} />
                {' from '}
                <PersonaLink name={step.trait.from} />.
              </>
            ) : null}
          </p>
          {step.skillsHeld < step.skillsNeeded ? (
            <p className="plan-step-note plan-step-shortfall">
              {`The ingredients must hold ${step.skillsNeeded} skills in total to inherit ${step.inherit.length}; add ${step.skillsNeeded - step.skillsHeld} more with skill cards or leveling first.`}
            </p>
          ) : null}
          {step.disputedInheritType ? (
            <p className="plan-step-note plan-step-disputed">
              {`Sources disagree on what ${step.result} can inherit; check the fusion screen before committing.`}
            </p>
          ) : null}
        </>
      )

    case 'card': {
      const skill = data.skills.find((entry) => entry.name === step.skill)
      return (
        <>
          <p className="plan-step-main">
            Use skill card: <SkillName name={step.skill} data={data} />.
          </p>
          {skill ? <CardSourceList skill={skill} /> : null}
        </>
      )
    }

    case 'level':
      return (
        <p className="plan-step-main">
          Level <PersonaLink name={step.persona} /> to Lv {step.levelTo} to
          learn <SkillList names={step.learns} data={data} />.
        </p>
      )
  }
}

export default function PlanSteps({
  steps,
  data,
  plan,
}: {
  steps: NumberedStep[]
  data: GameData
  plan?: Plan
}) {
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const baseId = useId()

  useLayoutEffect(() => {
    setTicked(new Set())
  }, [plan])

  if (steps.length === 0) return null

  function toggle(index: number) {
    setTicked((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  return (
    <section className="plan-steps-section">
      <h3 className="plan-steps-heading">Step-by-step instructions</h3>
      <ol className="plan-steps" data-testid="plan-steps">
        {steps.map((step, index) => {
          const done = ticked.has(index)
          const contentId = `${baseId}-step-${index}`
          return (
            <li
              key={`${index}-${step.kind}`}
              className={`plan-step plan-step-${step.kind}${
                done ? ' plan-step-done' : ''
              }`}
              data-testid="plan-step"
              data-kind={step.kind}
            >
              <div className="plan-step-row">
                <label className="plan-step-check-hit">
                  <input
                    type="checkbox"
                    className="plan-step-check"
                    data-testid="plan-step-check"
                    checked={done}
                    onChange={() => toggle(index)}
                    aria-labelledby={contentId}
                  />
                </label>
                <div className="plan-step-content" id={contentId}>
                  <StepBody step={step} data={data} />
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
