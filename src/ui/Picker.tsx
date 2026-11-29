import { useId, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { matchNames, normalise } from './search'

export type PickerItem = {
  name: string
  detail?: string
  disabled?: boolean
}

export type PickerProps = {
  label: string
  items: PickerItem[]
  value: string
  onChange: (text: string) => void
  onPick: (name: string) => void
  onBrowse?: () => void
  placeholder?: string
  emptyText?: string
}

const MAX_SUGGESTIONS = 8

export default function Picker({
  label,
  items,
  value,
  onChange,
  onPick,
  onBrowse,
  placeholder,
  emptyText,
}: PickerProps) {
  const baseId = useId()
  const inputId = `${baseId}-input`
  const labelId = `${baseId}-label`
  const listId = `${baseId}-listbox`
  const optionId = (index: number) => `${baseId}-option-${index}`

  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const hasText = value.trim() !== ''
  // Matches are computed even while the list is closed, so an arrow key can
  // reopen it without losing the visitor's text.
  const matches = hasText ? matchNames(items, value, MAX_SUGGESTIONS) : []
  // The listbox only exists while it is open *and* has something to show, so
  // aria-controls must never point at a missing element.
  const listOpen = open && matches.length > 0
  const active =
    activeIndex !== null && activeIndex < matches.length ? activeIndex : null
  // Invalid-name feedback outlives the open list, matching the old field-error.
  const showEmpty = hasText && matches.length === 0 && emptyText !== undefined

  function pick(item: PickerItem | undefined) {
    if (item === undefined || item.disabled) return
    onPick(item.name)
    setOpen(false)
    setActiveIndex(null)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const text = event.target.value
    setOpen(true)
    setActiveIndex(null)
    onChange(text)

    // Select an exact name (ignoring case and accents) without ever selecting
    // a partial one. The parent takes over setting the exact value.
    const needle = normalise(text)
    if (needle === '') return
    const exact = items.find(
      (item) => !item.disabled && normalise(item.name) === needle,
    )
    if (exact !== undefined) {
      onPick(exact.name)
      setOpen(false)
      setActiveIndex(null)
    }
  }

  function handleFocus() {
    setOpen(true)
  }

  function handleBlur() {
    setOpen(false)
    setActiveIndex(null)
  }

  function enabledIndexes(): number[] {
    const enabled: number[] = []
    matches.forEach((item, index) => {
      if (!item.disabled) enabled.push(index)
    })
    return enabled
  }

  function move(delta: 1 | -1) {
    const enabled = enabledIndexes()
    if (enabled.length === 0) return
    const position = active === null ? -1 : enabled.indexOf(active)
    let next: number
    if (position === -1) {
      next = delta === 1 ? 0 : enabled.length - 1
    } else {
      next = (position + delta + enabled.length) % enabled.length
    }
    setActiveIndex(enabled[next])
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (hasText && matches.length > 0) {
        setOpen(true)
        move(1)
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (hasText && matches.length > 0) {
        setOpen(true)
        move(-1)
      }
      return
    }
    if (event.key === 'Home') {
      const enabled = enabledIndexes()
      if (enabled.length > 0) {
        event.preventDefault()
        setOpen(true)
        setActiveIndex(enabled[0])
      }
      return
    }
    if (event.key === 'End') {
      const enabled = enabledIndexes()
      if (enabled.length > 0) {
        event.preventDefault()
        setOpen(true)
        setActiveIndex(enabled[enabled.length - 1])
      }
      return
    }
    if (event.key === 'Enter') {
      if (!listOpen || matches.length === 0) return
      event.preventDefault()

      // An exact typed name always wins, even when that item is disabled:
      // deciding it is not selectable must not silently pick a different one.
      const needle = normalise(value)
      const exact =
        needle === ''
          ? undefined
          : items.find((item) => normalise(item.name) === needle)
      if (exact !== undefined) {
        if (!exact.disabled) pick(exact)
        return
      }

      const current = active !== null ? matches[active] : undefined
      if (current !== undefined && !current.disabled) {
        pick(current)
      } else {
        pick(matches.find((item) => !item.disabled))
      }
      return
    }
    if (event.key === 'Escape') {
      if (!listOpen) return
      event.preventDefault()
      // Close only the suggestion list, not an enclosing library dialog.
      event.stopPropagation()
      setOpen(false)
      setActiveIndex(null)
    }
  }

  return (
    <div className="picker">
      <label id={labelId} htmlFor={inputId}>
        {label}
      </label>
      <div className="picker-control">
        <input
          id={inputId}
          className="picker-input"
          role="combobox"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={listOpen}
          aria-controls={listOpen ? listId : undefined}
          aria-activedescendant={
            listOpen && active !== null ? optionId(active) : undefined
          }
          value={value}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
        />
        {onBrowse ? (
          <button type="button" className="picker-browse" onClick={onBrowse}>
            Browse
          </button>
        ) : null}
      </div>

      {listOpen ? (
        <ul
          id={listId}
          className="picker-list"
          role="listbox"
          aria-label={`${label} suggestions`}
        >
          {matches.map((item, index) => (
            <li
              key={item.name}
              id={optionId(index)}
              className="picker-option"
              role="option"
              data-name={item.name}
              aria-selected={index === active}
              aria-disabled={item.disabled ? 'true' : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(item)}
            >
              <span className="picker-option-name">{item.name}</span>
              {item.detail ? (
                <span className="picker-detail"> {item.detail}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {showEmpty ? (
        <p className="picker-empty" role="alert">
          {emptyText}
        </p>
      ) : null}
    </div>
  )
}
