import { useEffect, useId, useMemo, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { GameData, Persona } from '../data/types'
import type { Build, BuildError } from '../engine/build'
import type { Recipe } from '../engine/recipes'
import Picker from './Picker'
import TraitLibrary, {
  distanceSuffix,
  keepOwnLabel,
  offeredTraits,
  traitSources,
} from './TraitLibrary'

type TraitPickerProps = {
  persona: Persona
  data: GameData
  recipes: Map<string, Recipe[]>
  value: Build['trait']
  onChange: (trait: Build['trait']) => void
  errors: BuildError[]
}

/**
 * The trait half of a build: keep the target's own trait (the default) or pick
 * one that a passing persona owns and route it to the target.
 */
export default function TraitPicker({
  persona,
  data,
  recipes,
  value,
  onChange,
  errors,
}: TraitPickerProps) {
  const sourceSelectId = useId()
  const [text, setText] = useState(value === null ? '' : value.name)
  const [libraryOpen, setLibraryOpen] = useState(false)

  // Keep the box in sync with the committed value. A target change actually
  // remounts BuildForm, so this effect only mirrors the committed trait.
  // Typing only updates `text`; it does not commit until a row is picked.
  useEffect(() => {
    setText(value === null ? '' : value.name)
  }, [value])

  const items = useMemo(
    () => [
      { name: keepOwnLabel(persona) },
      ...offeredTraits(data, persona).map((trait) => ({ name: trait.name })),
    ],
    [data, persona],
  )

  const sources = useMemo(
    () =>
      value === null ? [] : traitSources(data, recipes, persona, value.name),
    // Distances depend only on the trait name, so a source-only change must not
    // recompute reach.
    [data, recipes, persona, value?.name],
  )

  const selectedTraitName = value === null ? persona.trait : value.name
  const effect =
    data.traits.find((trait) => trait.name === selectedTraitName)?.effect ?? ''

  function commit(name: string) {
    if (name === keepOwnLabel(persona)) {
      onChange(null)
      return
    }
    const owners = traitSources(data, recipes, persona, name)
    onChange({ name, from: owners[0]?.name ?? '' })
  }

  function handleSourceChange(event: ChangeEvent<HTMLSelectElement>) {
    if (value === null) return
    onChange({ name: value.name, from: event.target.value })
  }

  return (
    <section className="trait-picker">
      <div className="trait-picker-row">
        <Picker
          label="Trait"
          items={items}
          value={text}
          onChange={setText}
          onPick={commit}
          placeholder={
            value === null ? keepOwnLabel(persona) : 'Trait name'
          }
          emptyText="No such trait"
        />
        <button
          type="button"
          className="picker-browse"
          onClick={() => setLibraryOpen(true)}
        >
          Browse traits
        </button>
      </div>

      {value !== null ? (
        <div className="trait-picker-row">
          <label htmlFor={sourceSelectId}>Trait source</label>
          <select
            id={sourceSelectId}
            className="trait-source"
            value={value.from}
            onChange={handleSourceChange}
          >
            {sources.map((source) => (
              <option key={source.name} value={source.name}>
                {`${source.name}${distanceSuffix(source.distance)}`}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <p className="trait-effect" data-testid="trait-effect">
        {effect}
      </p>

      {errors.length > 0 ? (
        <div className="trait-errors" data-testid="trait-errors">
          {errors.map((error, index) => (
            <p
              key={`${error.code}-${index}`}
              className="build-error"
              role="alert"
            >
              {error.message}
            </p>
          ))}
        </div>
      ) : null}

      {libraryOpen ? (
        <TraitLibrary
          data={data}
          persona={persona}
          recipes={recipes}
          onPick={onChange}
          onClose={() => setLibraryOpen(false)}
        />
      ) : null}
    </section>
  )
}
