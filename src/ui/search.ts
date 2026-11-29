/**
 * Lower-cases, strips accents and trims, so `'  Arsène '` compares equal to
 * `'arsene'`. Uses a Unicode decomposition; combining marks are removed.
 */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Names that start with the query first, then names that contain it, keeping
 * the original order inside each group. An empty or whitespace-only query
 * matches nothing, so the caller never shows the whole catalogue by accident.
 */
export function matchNames<T extends { name: string }>(
  items: T[],
  query: string,
  limit?: number,
): T[] {
  const needle = normalise(query)
  if (needle === '') return []

  const starts: T[] = []
  const contains: T[] = []
  for (const item of items) {
    const name = normalise(item.name)
    if (name.startsWith(needle)) starts.push(item)
    else if (name.includes(needle)) contains.push(item)
  }

  const matches = [...starts, ...contains]
  return limit === undefined ? matches : matches.slice(0, limit)
}
