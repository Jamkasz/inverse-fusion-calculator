import { describe, expect, it } from 'vitest'
import { matchNames, normalise } from '../src/ui/search'

describe('normalise', () => {
  it('lower-cases, strips accents and trims', () => {
    expect(normalise('  Arsène ')).toBe('arsene')
    expect(normalise('ÉLYSION')).toBe('elysion')
    expect(normalise('  Queen’s Necklace  ')).toBe('queen’s necklace')
  })

  it('leaves an already-normalised string unchanged', () => {
    expect(normalise('satan')).toBe('satan')
  })
})

describe('matchNames', () => {
  const items = [
    { name: 'Isis' },
    { name: 'Asasel' },
    { name: 'Satan' },
    { name: 'Satanael' },
    { name: 'Banshee' },
    { name: 'Arsène' },
  ]

  it('returns an empty array for an empty or whitespace query', () => {
    expect(matchNames(items, '')).toEqual([])
    expect(matchNames(items, '   ')).toEqual([])
  })

  it('puts names starting with the query before names containing it', () => {
    expect(matchNames(items, 'sa').map((item) => item.name)).toEqual([
      'Satan',
      'Satanael',
      'Asasel',
    ])
  })

  it('matches regardless of case and accents', () => {
    expect(matchNames(items, 'ARSENE').map((item) => item.name)).toEqual([
      'Arsène',
    ])
    expect(matchNames(items, 'arsene').map((item) => item.name)).toEqual([
      'Arsène',
    ])
  })

  it('keeps the original order inside each group', () => {
    const ordered = [
      { name: 'Xsa' },
      { name: 'Sat' },
      { name: 'Ysa' },
      { name: 'Satanael' },
    ]
    expect(matchNames(ordered, 'sa').map((item) => item.name)).toEqual([
      'Sat',
      'Satanael',
      'Xsa',
      'Ysa',
    ])
  })

  it('honours the limit', () => {
    expect(matchNames(items, 'sa', 2).map((item) => item.name)).toEqual([
      'Satan',
      'Satanael',
    ])
    expect(matchNames(items, 'sa', 0)).toEqual([])
  })

  it('does not mutate the input or its members', () => {
    const copy = items.map((item) => ({ ...item }))
    matchNames(items, 'sa')
    expect(items).toEqual(copy)
  })
})
