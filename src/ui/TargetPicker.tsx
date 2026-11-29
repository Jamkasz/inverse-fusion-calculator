import { useMemo, useState } from 'react'
import type { GameData, Persona } from '../data/types'
import PersonaLibrary from './PersonaLibrary'
import Picker from './Picker'
import type { PickerItem } from './Picker'

type TargetPickerProps = {
  data: GameData
  onSelect: (persona: Persona | null) => void
  /** Initial input text, for restoring a shared link. Used only on mount. */
  initialValue?: string
}

export default function TargetPicker({
  data,
  onSelect,
  initialValue,
}: TargetPickerProps) {
  const [value, setValue] = useState(initialValue ?? '')
  const [libraryOpen, setLibraryOpen] = useState(false)

  const items = useMemo<PickerItem[]>(
    () =>
      data.personas.map((persona) => ({
        name: persona.name,
        detail: `${persona.arcana} · Lv ${persona.level}`,
      })),
    [data.personas],
  )

  function handleChange(text: string) {
    setValue(text)
    onSelect(null)
  }

  function handlePick(name: string) {
    setValue(name)
    onSelect(data.personas.find((persona) => persona.name === name) ?? null)
  }

  function handleLibraryPick(persona: Persona) {
    setValue(persona.name)
    onSelect(persona)
  }

  return (
    <div className="target-picker">
      <Picker
        label="Persona"
        items={items}
        value={value}
        onChange={handleChange}
        onPick={handlePick}
        onBrowse={() => setLibraryOpen(true)}
        placeholder="e.g. Agathion"
        emptyText="No such persona"
      />
      {libraryOpen ? (
        <PersonaLibrary
          data={data}
          onPick={handleLibraryPick}
          onClose={() => setLibraryOpen(false)}
        />
      ) : null}
    </div>
  )
}
