import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

// Script-level test: it reads CSS and asset files from disk, no rendering.
const root = process.cwd()
const cssPath = resolve(root, 'src/index.css')
const css = readFileSync(cssPath, 'utf8')

const LIGHT_START = '/* tokens:light */'
const LIGHT_END = '/* tokens:light:end */'
const DARK_START = '/* tokens:dark */'
const DARK_END = '/* tokens:dark:end */'

function extractBlock(source: string, start: string, end: string): string {
  const startIndex = source.indexOf(start)
  const endIndex = source.indexOf(end)
  if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) {
    throw new Error(`Could not find token block between ${start} and ${end}`)
  }
  return source.slice(startIndex + start.length, endIndex)
}

function removeBlock(source: string, start: string, end: string): string {
  const startIndex = source.indexOf(start)
  const endIndex = source.indexOf(end)
  if (startIndex === -1 || endIndex === -1) {
    throw new Error(`Could not find token block between ${start} and ${end}`)
  }
  return source.slice(0, startIndex) + source.slice(endIndex + end.length)
}

const lightBlock = extractBlock(css, LIGHT_START, LIGHT_END)
const darkBlock = extractBlock(css, DARK_START, DARK_END)

type TokenMap = Map<string, string>

function parseTokens(block: string): TokenMap {
  const tokens: TokenMap = new Map()
  const declaration = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi
  let match: RegExpExecArray | null
  while ((match = declaration.exec(block)) !== null) {
    tokens.set(match[1], match[2].trim())
  }
  return tokens
}

const lightTokens = parseTokens(lightBlock)
const darkTokens = parseTokens(darkBlock)

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`Expected a six-digit hex colour, got "${hex}"`)
  }
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  )
  const darker = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  )
  return (lighter + 0.05) / (darker + 0.05)
}

const CONTRAST_PAIRS: Array<[string, string]> = [
  ['--color-text', '--color-surface'],
  ['--color-text', '--color-surface-raised'],
  ['--color-text', '--color-surface-muted'],
  ['--color-text', '--color-surface-selected'],
  ['--color-text-muted', '--color-surface'],
  ['--color-text-muted', '--color-surface-raised'],
  ['--color-accent-text', '--color-surface'],
  ['--color-accent-text', '--color-surface-raised'],
  ['--color-danger', '--color-surface'],
  ['--color-danger', '--color-surface-raised'],
  ['--color-on-accent', '--color-accent'],
  ['--color-focus-ring', '--color-surface'],
  ['--color-focus-ring', '--color-surface-raised'],
  ['--color-focus-ring', '--color-surface-muted'],
  ['--color-text', '--color-surface-hover'],
  ['--color-text', '--color-inherit-surface'],
  ['--color-text-muted', '--color-inherit-surface'],
  ['--color-inherit-text', '--color-surface'],
]

function prefixedTokens(tokens: TokenMap, prefix: string): string[] {
  return [...tokens.keys()].filter((name) => name.startsWith(prefix))
}

function pairsForScheme(tokens: TokenMap): Array<[string, string]> {
  const pairs = [...CONTRAST_PAIRS]
  for (const prefix of [
    '--color-element-',
    '--color-affinity-',
    '--color-origin-',
  ]) {
    for (const name of prefixedTokens(tokens, prefix)) {
      pairs.push([name, '--color-surface'])
      pairs.push([name, '--color-surface-raised'])
      // Tags also sit on inherited/owned rows, which use the warm surface.
      if (prefix !== '--color-affinity-') {
        pairs.push([name, '--color-inherit-surface'])
      }
    }
  }
  return pairs
}

describe('theme tokens', () => {
  it('has both token blocks with sentinel comments', () => {
    expect(lightBlock.length).toBeGreaterThan(0)
    expect(darkBlock.length).toBeGreaterThan(0)
  })

  it('keeps colour literals inside the two token blocks only', () => {
    const rest = removeBlock(
      removeBlock(css, LIGHT_START, LIGHT_END),
      DARK_START,
      DARK_END,
    ).replace(/\/\*[\s\S]*?\*\//g, '')

    // `#root` must not trip this: `r` is not a hex digit.
    const colourLiteral = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/
    const match = rest.match(colourLiteral)
    expect(
      match,
      `Found a colour literal outside the token blocks: ${match?.[0]}`,
    ).toBeNull()

    expect(rest).not.toContain('Canvas')
  })

  it('defines every light token in the dark block too', () => {
    const missing = [...lightTokens.keys()].filter(
      (name) => !darkTokens.has(name),
    )
    expect(missing, `Missing dark tokens: ${missing.join(', ')}`).toEqual([])
  })

  it('meets WCAG 4.5:1 contrast in both schemes', () => {
    for (const [scheme, tokens] of [
      ['light', lightTokens],
      ['dark', darkTokens],
    ] as const) {
      for (const [foregroundName, backgroundName] of pairsForScheme(tokens)) {
        const foreground = tokens.get(foregroundName)
        const background = tokens.get(backgroundName)
        expect(
          foreground,
          `${scheme}: ${foregroundName} is not defined`,
        ).toBeTruthy()
        expect(
          background,
          `${scheme}: ${backgroundName} is not defined`,
        ).toBeTruthy()
        const ratio = contrastRatio(foreground!, background!)
        expect(
          ratio,
          `${scheme}: ${foregroundName} (${foreground}) on ${backgroundName} (${background}) is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('Bangers font and licence', () => {
  const fontPath = resolve(root, 'public/fonts/bangers.woff2')
  const oflPath = resolve(root, 'public/fonts/OFL.txt')

  it('ships a non-empty woff2 font with the right magic bytes', () => {
    expect(existsSync(fontPath), 'public/fonts/bangers.woff2 is missing').toBe(
      true,
    )
    expect(statSync(fontPath).size).toBeGreaterThan(0)
    const header = readFileSync(fontPath).subarray(0, 4).toString('ascii')
    expect(header).toBe('wOF2')
  })

  it('ships a non-empty OFL licence', () => {
    expect(existsSync(oflPath), 'public/fonts/OFL.txt is missing').toBe(true)
    const licence = readFileSync(oflPath, 'utf8')
    expect(licence.length).toBeGreaterThan(0)
    expect(licence).toContain('SIL OPEN FONT LICENSE')
  })

  it('credits Bangers in both NOTICE copies', () => {
    for (const noticePath of [
      resolve(root, 'NOTICE'),
      resolve(root, 'public/NOTICE'),
    ]) {
      const notice = readFileSync(noticePath, 'utf8')
      expect(notice, `${noticePath} must name Bangers`).toContain('Bangers')
      expect(
        notice,
        `${noticePath} must name the SIL Open Font License`,
      ).toContain('SIL Open Font License')
    }
  })

  it('wires Bangers through the stylesheet and the preload', () => {
    expect(css).toContain("url('/fonts/bangers.woff2')")

    const displayDeclarations =
      css.match(/--font-display\s*:\s*[^;]*'Bangers'/g) ?? []
    expect(displayDeclarations).toHaveLength(2)

    const html = readFileSync(resolve(root, 'index.html'), 'utf8')
    expect(html).toContain('%BASE_URL%fonts/bangers.woff2')
  })

  it('no longer ships or references Anton', () => {
    expect(
      existsSync(resolve(root, 'public/fonts/anton.woff2')),
      'public/fonts/anton.woff2 must be gone',
    ).toBe(false)

    for (const relativePath of [
      'src/index.css',
      'index.html',
      'NOTICE',
      'public/NOTICE',
    ]) {
      const contents = readFileSync(resolve(root, relativePath), 'utf8')
      expect(contents, `${relativePath} must not mention Anton`).not.toMatch(
        /anton/i,
      )
    }
  })
})
