import { useMemo, useState } from 'react'
import type { Persona } from '../data/types'
import Picker from './Picker'
import type { PickerItem } from './Picker'

type TargetPickerProps = {
  personas: Persona[]
  onSelect: (persona: Persona | null) => void
  /** Initial input text, for restoring a shared link. Used only on mount. */
  initialValue?: string
}

export default function TargetPicker({
  personas,
  onSelect,
  initialValue,
}: TargetPickerProps) {
  const [value, setValue] = useState(initialValue ?? '')

  const items = useMemo<PickerItem[]>(
    () =>
      personas.map((persona) => ({
        name: persona.name,
        detail: `${persona.arcana} · Lv ${persona.level}`,
      })),
    [personas],
  )

  function handleChange(text: string) {
    setValue(text)
    onSelect(null)
  }

  function handlePick(name: string) {
    setValue(name)
    onSelect(personas.find((persona) => persona.name === name) ?? null)
  }

  return (
    <div className="target-picker">
      <Picker
        label="Persona"
        items={items}
        value={value}
        onChange={handleChange}
        onPick={handlePick}
        placeholder="e.g. Agathion"
        emptyText="No such persona"
      />
    </div>
  )
}
