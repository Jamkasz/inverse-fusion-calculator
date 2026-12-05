import { useId } from 'react'
import type { Affinity } from '../data/types'
import { ELEMENTS } from '../engine/affinity'
import type { ResistCell } from '../engine/affinity'

type ResistChartProps = {
  cells: ResistCell[]
  natural?: Affinity[]
  caption?: string
}

const WORD_BY_AFFINITY: Record<Affinity, string> = {
  'wk': 'Weak',
  '-': 'Neutral',
  'rs': 'Resist',
  'nu': 'Null',
  'rp': 'Repel',
  'ab': 'Absorb',
}

const LABEL_BY_KEY: Record<string, string> = Object.fromEntries(
  ELEMENTS.map((element) => [element.key, element.label]),
)

/** Falls back to the raw key so an unknown element still gets a heading. */
function headingFor(key: string): string {
  return LABEL_BY_KEY[key] ?? key
}

/**
 * A presentational ten-cell resistance table. Every cell carries a word, never
 * colour alone; a neutral cell shows an em dash (hidden from assistive tech) and
 * a visually-hidden "Neutral" so its accessible name is the word.
 *
 * A cell whose value came from a moveset skill also gets a non-colour marker and
 * a hidden "was … — <skill>" description. The descriptions live outside the
 * table so they never become part of the cell's accessible name.
 */
export default function ResistChart({
  cells,
  natural,
  caption = 'Resistances',
}: ResistChartProps) {
  const baseId = useId()
  const descriptionId = (index: number) => `${baseId}-desc-${index}`

  return (
    <>
      <table className="resist-chart" role="table">
        <caption className="resist-chart-caption">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {cells.map((cell) => (
              <th scope="col" role="columnheader" key={cell.element}>
                {headingFor(cell.element)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          <tr role="row">
            {cells.map((cell, index) => {
              const naturalValue = natural?.[index] ?? '-'
              const changed = cell.from !== null
              const description = changed
                ? `was ${WORD_BY_AFFINITY[naturalValue]} — ${cell.from}`
                : null
              return (
                <td
                  key={cell.element}
                  role="cell"
                  data-element={cell.element}
                  data-affinity={cell.value}
                  data-from={cell.from ?? ''}
                  data-changed={changed ? 'true' : undefined}
                  title={description ?? undefined}
                  aria-describedby={changed ? descriptionId(index) : undefined}
                >
                  {cell.value === '-' ? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="visually-hidden">Neutral</span>
                    </>
                  ) : (
                    WORD_BY_AFFINITY[cell.value]
                  )}
                  {changed ? (
                    <span className="resist-chart-changed" aria-hidden="true">
                      *
                    </span>
                  ) : null}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>
      <div className="resist-chart-notes">
        {cells.map((cell, index) => {
          if (cell.from === null) return null
          const naturalValue = natural?.[index] ?? '-'
          return (
            <p key={cell.element} id={descriptionId(index)}>
              {`was ${WORD_BY_AFFINITY[naturalValue]} — ${cell.from}`}
            </p>
          )
        })}
      </div>
    </>
  )
}
