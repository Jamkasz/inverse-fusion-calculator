import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import App from '../../src/ui/App'
import Picker from '../../src/ui/Picker'
import type { PickerItem } from '../../src/ui/Picker'

const ITEMS: PickerItem[] = [
  { name: 'Satan', detail: 'Judgement · Lv 85' },
  { name: 'Satanael', detail: 'Fool · Lv 95' },
  { name: 'Isis', detail: 'Priestess · Lv 26' },
  { name: 'Arsène', detail: 'Fool · Lv 1' },
]

type HarnessProps = {
  items?: PickerItem[]
  emptyText?: string
  onPick?: (name: string) => void
  onChange?: (text: string) => void
  onBrowse?: () => void
}

/** A small controlled harness, mirroring how the real parents use Picker. */
function Harness({
  items = ITEMS,
  emptyText,
  onPick,
  onChange,
  onBrowse,
}: HarnessProps) {
  const [value, setValue] = useState('')

  return (
    <Picker
      label="Persona"
      items={items}
      value={value}
      onChange={(text) => {
        setValue(text)
        onChange?.(text)
      }}
      onPick={(name) => {
        setValue(name)
        onPick?.(name)
      }}
      onBrowse={onBrowse}
      placeholder="e.g. Satan"
      emptyText={emptyText}
    />
  )
}

function combobox(): HTMLInputElement {
  return screen.getByRole('combobox', { name: 'Persona' }) as HTMLInputElement
}

function suggestionNames(): string[] {
  return screen
    .queryAllByRole('option')
    .map((option) => option.getAttribute('data-name') ?? '')
}

describe('Picker', () => {
  it('lists matching options as the visitor types and shows no error', () => {
    render(<Harness emptyText="No such persona" />)

    fireEvent.change(combobox(), { target: { value: 'sat' } })

    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(suggestionNames()).toEqual(['Satan', 'Satanael'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the supplied empty text when nothing matches', () => {
    render(<Harness emptyText="No such persona" />)

    fireEvent.change(combobox(), { target: { value: 'zzz' } })

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No such persona')
  })

  it('picks the first suggestion on ArrowDown then Enter', () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onPick).toHaveBeenCalledTimes(1)
    expect(onPick).toHaveBeenCalledWith('Satan')
    expect(input).toHaveValue('Satan')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('picks the first suggestion on Enter when none is active', () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onPick).toHaveBeenCalledWith('Satan')
  })

  it('closes the list on Escape and keeps the typed text', () => {
    render(<Harness />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'Escape' })

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveValue('sat')
  })

  it('only exposes aria-controls while the listbox exists', () => {
    render(<Harness emptyText="No such persona" />)
    const input = combobox()

    expect(input).not.toHaveAttribute('aria-controls')
    expect(input).toHaveAttribute('aria-expanded', 'false')

    fireEvent.change(input, { target: { value: 'sat' } })

    const controls = input.getAttribute('aria-controls')
    expect(controls).toBeTruthy()
    expect(document.getElementById(controls as string)).toBe(
      screen.getByRole('listbox'),
    )
    expect(input).toHaveAttribute('aria-expanded', 'true')

    fireEvent.keyDown(input, { key: 'Escape' })

    expect(input).not.toHaveAttribute('aria-controls')
    expect(input).toHaveAttribute('aria-expanded', 'false')

    fireEvent.change(input, { target: { value: 'zzz' } })
    expect(input).not.toHaveAttribute('aria-controls')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('caps suggestions at eight', () => {
    const many: PickerItem[] = Array.from({ length: 10 }, (_, index) => ({
      name: `Test ${index + 1}`,
    }))
    render(<Harness items={many} />)

    fireEvent.change(combobox(), { target: { value: 'test' } })

    expect(screen.getAllByRole('option')).toHaveLength(8)
  })

  it('moves to the first and last enabled option with Home and End', () => {
    render(<Harness />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sa' } })

    fireEvent.keyDown(input, { key: 'End' })
    const last = input.getAttribute('aria-activedescendant')
    expect(document.getElementById(last as string)).toHaveAttribute(
      'data-name',
      'Satanael',
    )

    fireEvent.keyDown(input, { key: 'Home' })
    const first = input.getAttribute('aria-activedescendant')
    expect(document.getElementById(first as string)).toHaveAttribute(
      'data-name',
      'Satan',
    )
  })

  it('reopens with ArrowDown after Escape and after a pick', () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(
      document.getElementById(
        input.getAttribute('aria-activedescendant') as string,
      ),
    ).toHaveAttribute('data-name', 'Satan')

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith('Satan')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(
      document.getElementById(
        input.getAttribute('aria-activedescendant') as string,
      ),
    ).toHaveAttribute('data-name', 'Satan')
  })

  it('exposes the combobox ARIA state through open, move and pick', () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sa' } })

    expect(input).toHaveAttribute('aria-expanded', 'true')
    const listbox = screen.getByRole('listbox')
    const controls = input.getAttribute('aria-controls')
    expect(controls).toBeTruthy()
    expect(document.getElementById(controls as string)).toBe(listbox)
    expect(input).not.toHaveAttribute('aria-activedescendant')

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const firstActive = input.getAttribute('aria-activedescendant')
    expect(firstActive).toBeTruthy()
    expect(document.getElementById(firstActive as string)).toHaveAttribute(
      'data-name',
      'Satan',
    )
    expect(document.getElementById(firstActive as string)).toHaveAttribute(
      'aria-selected',
      'true',
    )

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const secondActive = input.getAttribute('aria-activedescendant')
    expect(secondActive).not.toBe(firstActive)
    expect(document.getElementById(secondActive as string)).toHaveAttribute(
      'data-name',
      'Satanael',
    )

    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onPick).toHaveBeenCalledWith('Satanael')
    expect(input).toHaveValue('Satanael')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('does not pick a partial name, but picks an exact case/accent-insensitive name', () => {
    const onPick = vi.fn()
    const onChange = vi.fn()
    render(<Harness onPick={onPick} onChange={onChange} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'ars' } })
    expect(onChange).toHaveBeenLastCalledWith('ars')
    expect(onPick).not.toHaveBeenCalled()
    expect(input).toHaveValue('ars')

    fireEvent.change(input, { target: { value: 'arsene' } })
    expect(onPick).toHaveBeenCalledWith('Arsène')
    expect(input).toHaveValue('Arsène')
  })

  it('picks an option on click without losing it to the blur first', () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    const option = screen.getByRole('option', { name: /Satanael/ })
    fireEvent.mouseDown(option)
    fireEvent.click(option)

    expect(onPick).toHaveBeenCalledWith('Satanael')
    expect(input).toHaveValue('Satanael')
  })

  it('renders disabled options disabled and never picks them', () => {
    const items: PickerItem[] = [
      { name: 'Satan', detail: 'Judgement · Lv 85' },
      { name: 'Satanael', detail: 'Fool · Lv 95', disabled: true },
    ]
    const onPick = vi.fn()
    render(<Harness items={items} onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sa' } })

    const disabled = screen.getByRole('option', { name: /Satanael/ })
    expect(disabled).toHaveAttribute('aria-disabled', 'true')

    fireEvent.click(disabled)
    expect(onPick).not.toHaveBeenCalled()
    expect(input).toHaveValue('sa')

    // ArrowDown skips the disabled option when moving the active choice.
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const active = input.getAttribute('aria-activedescendant')
    expect(document.getElementById(active as string)).toHaveAttribute(
      'data-name',
      'Satan',
    )
  })

  it('never picks an all-disabled list on Enter', () => {
    const items: PickerItem[] = [
      { name: 'Satan', detail: 'Judgement · Lv 85', disabled: true },
    ]
    const onPick = vi.fn()
    render(<Harness items={items} onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'sat' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onPick).not.toHaveBeenCalled()
    expect(input).toHaveValue('sat')
  })

  it('does not fall back when the exact typed item is disabled', () => {
    const items: PickerItem[] = [
      { name: 'Agathion', detail: 'Chariot · Lv 3', disabled: true },
      { name: 'Agathion Picaro', detail: 'Chariot · Lv 3' },
    ]
    const onPick = vi.fn()
    render(<Harness items={items} onPick={onPick} />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'Agathion' } })
    expect(screen.getAllByRole('option')).toHaveLength(2)

    // The disabled exact match is skipped by the arrow key, which activates
    // the other suggestion.
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    const active = input.getAttribute('aria-activedescendant')
    expect(document.getElementById(active as string)).toHaveAttribute(
      'data-name',
      'Agathion Picaro',
    )

    // Enter must respect the exact typed (disabled) name, not the active one.
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onPick).not.toHaveBeenCalled()
    expect(input).toHaveValue('Agathion')
  })

  it('keeps the empty text after the field loses focus', () => {
    render(<Harness emptyText="No such persona" />)
    const input = combobox()

    fireEvent.change(input, { target: { value: 'zzz' } })
    expect(screen.getByRole('alert')).toHaveTextContent('No such persona')

    fireEvent.blur(input)

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('No such persona')
  })

  it('selects the first real suggestion through App and shows its summary', () => {
    render(<App />)
    const input = screen.getByRole('combobox', {
      name: 'Persona',
    }) as HTMLInputElement

    fireEvent.change(input, { target: { value: 'sat' } })
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(input).toHaveValue('Satan')
    expect(screen.getByRole('heading', { name: 'Satan' })).toBeInTheDocument()
  })

  it('renders a Browse button only when onBrowse is supplied', () => {
    const onBrowse = vi.fn()
    const { rerender } = render(<Harness onBrowse={onBrowse} />)
    fireEvent.click(screen.getByRole('button', { name: 'Browse' }))
    expect(onBrowse).toHaveBeenCalledTimes(1)

    rerender(<Harness />)
    expect(
      screen.queryByRole('button', { name: 'Browse' }),
    ).not.toBeInTheDocument()
  })
})
