import type { Persona } from '../data/types'
import { ELEMENTS } from '../engine/affinity'
import type { ResistCell } from '../engine/affinity'
import { RARE_INHERIT_TYPE } from '../engine/rules'
import ResistChart from './ResistChart'

type PersonaSummaryProps = {
  persona: Persona
}

export default function PersonaSummary({ persona }: PersonaSummaryProps) {
  const cells: ResistCell[] = ELEMENTS.map((element, index) => ({
    element: element.key,
    value: persona.resists[index] ?? '-',
    from: null,
  }))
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
      <ResistChart cells={cells} />
    </section>
  )
}
