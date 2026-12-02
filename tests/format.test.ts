import { describe, expect, it } from 'vitest'
import { formatYen } from '../src/data/format'

describe('formatYen', () => {
  it('groups thousands with the fixed en-US comma and prefixes the yen sign', () => {
    expect(formatYen(682901)).toBe('¥682,901')
  })

  it('formats zero as ¥0', () => {
    expect(formatYen(0)).toBe('¥0')
  })

  it('formats a six-digit amount with one group', () => {
    expect(formatYen(450205)).toBe('¥450,205')
  })
})
