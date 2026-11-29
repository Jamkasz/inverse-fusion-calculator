import type { Affinity } from '../data/types'
import { ELEMENTS } from '../engine/affinity'
import type { ResistCell } from '../engine/affinity'

type ResistChartProps = {
  cells: ResistCell[]
}

const AFFINITY_WORDS: Record<Exclude<Affinity, '-'>, string> = {
  wk: 'Weak',
  rs: 'Resist',
  nu: 'Null',
  rp: 'Repel',
  ab: 'Absorb',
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
 */
export default function ResistChart({ cells }: ResistChartProps) {
  return (
    <table className="resist-chart">
      <caption className="resist-chart-caption">Resistances</caption>
      <thead>
        <tr>
          {cells.map((cell) => (
            <th scope="col" key={cell.element}>
              {headingFor(cell.element)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {cells.map((cell) => (
            <td
              key={cell.element}
              data-element={cell.element}
              data-affinity={cell.value}
              data-from={cell.from ?? ''}
            >
              {cell.value === '-' ? (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="visually-hidden">Neutral</span>
                </>
              ) : (
                AFFINITY_WORDS[cell.value]
              )}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
