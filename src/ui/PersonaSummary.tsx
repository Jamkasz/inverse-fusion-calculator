import type { Persona } from '../data/types'
import { effectiveResists } from '../engine/affinity'
import { RARE_INHERIT_TYPE } from '../engine/rules'
import ResistChart from './ResistChart'

type PersonaSummaryProps = {
  persona: Persona
  skillNames: string[]
}

export default function PersonaSummary({
  persona,
  skillNames,
}: PersonaSummaryProps) {
  const cells = effectiveResists(persona, skillNames)
  const inherits = persona.inherits ?? RARE_INHERIT_TYPE

  return (
    <section className="persona-summary">
      <h2 className="persona-name">{persona.name}</h2>
      <p className="persona-meta">
        <span className="persona-arcana">{persona.arcana}</span>
        <span className="persona-separator" aria-hidden="true">
          {' · '}
        </span>
        <span className="persona-level">Base level {persona.level}</span>
        <span className="persona-separator" aria-hidden="true">
          {' · '}
        </span>
        <span className="persona-inherits">Inherits: {inherits}</span>
      </p>
      <ResistChart cells={cells} natural={persona.resists} />
    </section>
  )
}
