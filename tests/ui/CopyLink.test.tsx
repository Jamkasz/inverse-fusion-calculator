import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import CopyLink from '../../src/ui/CopyLink'

let writeText: ReturnType<typeof vi.fn>

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window.navigator, 'clipboard')
  vi.useRealTimers()
})

describe('CopyLink', () => {
  it('copies the full URL, shows "Copied" for 2 s, then clears it', async () => {
    vi.useFakeTimers()
    window.location.hash = '2.abc'
    render(<CopyLink />)

    const button = screen.getByRole('button', { name: 'Copy link' })
    expect(button.tagName).toBe('BUTTON')
    expect(button).toHaveAttribute('type', 'button')

    // The live region is always mounted so the change is announced into it.
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()

    button.focus()
    expect(button).toHaveFocus()

    await act(async () => {
      fireEvent.click(button)
    })

    // The whole address, hash included, not location.hash alone.
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(window.location.href)

    expect(status).toHaveTextContent('Copied')
    expect(status).toHaveAttribute('aria-live', 'polite')

    act(() => {
      vi.advanceTimersByTime(1999)
    })
    expect(screen.getByRole('status')).toHaveTextContent('Copied')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('is activated from the keyboard as a native button', async () => {
    window.location.hash = '2.abc'
    render(<CopyLink />)

    const button = screen.getByRole('button', { name: 'Copy link' })
    expect(button.tagName).toBe('BUTTON')
    expect(button.tabIndex).toBe(0)
    expect(button).not.toHaveAttribute('tabindex', '-1')

    button.focus()
    expect(button).toHaveFocus()

    // A native button is activated by the platform on Enter/Space; jsdom does
    // not synthesize that click, so assert the semantics and dispatch the click
    // a real browser would. No onKeyDown handler is added.
    fireEvent.keyDown(button, { key: 'Enter' })
    await act(async () => {
      fireEvent.click(button)
    })

    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(window.location.href)
  })

  it('falls back to a focused, selected read-only field when no clipboard API exists', () => {
    Reflect.deleteProperty(window.navigator, 'clipboard')
    window.location.hash = '2.abc'
    render(<CopyLink />)

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    })

    const input = screen.getByLabelText('Shareable link') as HTMLInputElement
    expect(input.tagName).toBe('INPUT')
    expect(input).toHaveAttribute('readonly')
    expect(input).toHaveValue(window.location.href)
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(window.location.href.length)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('falls back when the clipboard write is rejected', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'))
    window.location.hash = '2.abc'
    render(<CopyLink />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    })

    const input = screen.getByLabelText('Shareable link')
    expect(input).toHaveValue(window.location.href)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('does nothing while disabled', () => {
    window.location.hash = '2.abc'
    render(<CopyLink disabled />)

    const button = screen.getByRole('button', { name: 'Copy link' })
    expect(button).toBeDisabled()

    fireEvent.click(button)

    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Shareable link')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

// Script-level checks (Task 32, Stage C): the head tags, the icon and the
// 1200x630 Open Graph image, read from disk with no rendering.
describe('link metadata', () => {
  const root = process.cwd()
  const html = readFileSync(resolve(root, 'index.html'), 'utf8')

  const DESCRIPTION_CONTENT =
    'Plan a Persona 5 Royal fusion backwards: choose a target persona and the skills and trait it should have.'

  function metaTag(attribute: 'name' | 'property', value: string): string {
    const pattern = new RegExp(
      `<meta[^>]*\\b${attribute}="${value}"[^>]*>`,
      'i',
    )
    const match = html.match(pattern)
    expect(match, `Missing <meta ${attribute}="${value}">`).not.toBeNull()
    return match![0]
  }

  it('declares the description, theme colour and Open Graph tags', () => {
    const description = metaTag('name', 'description')
    expect(description).toContain(`content="${DESCRIPTION_CONTENT}"`)

    const themeColor = metaTag('name', 'theme-color')
    expect(themeColor).toContain('content="#8a1c1c"')

    const ogTitle = metaTag('property', 'og:title')
    expect(ogTitle).toContain('content="Inverse Fusion Calculator"')

    const ogDescription = metaTag('property', 'og:description')
    expect(ogDescription).toContain(`content="${DESCRIPTION_CONTENT}"`)

    const ogImage = metaTag('property', 'og:image')
    expect(ogImage).toContain(
      'content="https://jamkasz.github.io/inverse-fusion-calculator/og.png"',
    )

    const ogType = metaTag('property', 'og:type')
    expect(ogType).toContain('content="website"')
  })

  it('links a base-prefixed SVG favicon', () => {
    const icon = html.match(/<link[^>]*rel="icon"[^>]*>/i)
    expect(icon, 'Missing <link rel="icon">').not.toBeNull()
    expect(icon![0]).toContain('type="image/svg+xml"')
    expect(icon![0]).toContain('%BASE_URL%favicon.svg')
  })

  it('ships a non-empty favicon.svg', () => {
    const path = resolve(root, 'public/favicon.svg')
    expect(existsSync(path), 'public/favicon.svg is missing').toBe(true)
    expect(statSync(path).size).toBeGreaterThan(0)
    expect(readFileSync(path, 'utf8').trim().startsWith('<svg')).toBe(true)
  })

  it('ships a non-empty 1200x630 og.png', () => {
    const path = resolve(root, 'public/og.png')
    expect(existsSync(path), 'public/og.png is missing').toBe(true)
    const bytes = readFileSync(path)
    expect(bytes.byteLength).toBeGreaterThan(0)

    // PNG signature, then IHDR: width at byte 16, height at byte 20, both
    // big-endian 32-bit unsigned integers.
    const signature = Array.from(bytes.subarray(0, 8))
    expect(signature).toEqual([137, 80, 78, 71, 13, 10, 26, 10])

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(view.getUint32(16, false)).toBe(1200)
    expect(view.getUint32(20, false)).toBe(630)
  })
})
