import { useId, useMemo, useState } from 'react'
import type { GameData, Persona } from '../data/types'
import { createFusion } from '../engine/fusion'
import PersonaLibrary from './PersonaLibrary'
import Picker from './Picker'
import type { PickerItem } from './Picker'

type FusionCheckProps = {
  data: GameData
}

function resolvePersona(personas: Persona[], value: string): Persona | null {
  const query = value.trim()
  if (query === '') return null
  return personas.find((persona) => persona.name === query) ?? null
}

export default function FusionCheck({ data }: FusionCheckProps) {
  const [open, setOpen] = useState(false)
  const [firstValue, setFirstValue] = useState('')
  const [secondValue, setSecondValue] = useState('')
  const [libraryField, setLibraryField] = useState<'first' | 'second' | null>(
    null,
  )

  const panelId = useId()
  const items = useMemo<PickerItem[]>(
    () =>
      data.personas.map((persona) => ({
        name: persona.name,
        detail: `${persona.arcana} · Lv ${persona.level}`,
      })),
    [data.personas],
  )

  // A fusion check is a plain forward check: rare (treasure-demon) fusion is
  // always allowed here, regardless of the app-wide `allowRare` setting.
  const fusion = useMemo(
    () => createFusion(data, { allowRare: true }),
    [data],
  )

  // Treasure demons are the personas the data marks as rare; `rarePersonae`
  // lists exactly the same names, so check both for robustness.
  const rareNames = useMemo(() => new Set(data.rarePersonae), [data])
  const isTreasureDemon = (persona: Persona): boolean =>
    persona.rare || rareNames.has(persona.name)

  const first = resolvePersona(data.personas, firstValue)
  const second = resolvePersona(data.personas, secondValue)
  const bothChosen = first !== null && second !== null
  const samePersona =
    first !== null && second !== null && first.name === second.name
  const result =
    bothChosen && !samePersona ? fusion.fuse(first.name, second.name) : null
  // Show the treasure-demon note only when exactly one ingredient is rare
  // (reference: `persona.rare && !recipe.isAllRare`). Rare + rare is a normal
  // fusion and must not show it.
  const showTreasureNote =
    first !== null &&
    second !== null &&
    !samePersona &&
    isTreasureDemon(first) !== isTreasureDemon(second)

  function handleLibraryPick(persona: Persona) {
    if (libraryField === 'first') setFirstValue(persona.name)
    if (libraryField === 'second') setSecondValue(persona.name)
  }

  return (
    <section className="fusion-check">
      <h2 className="fusion-check-heading">
        <button
          type="button"
          className="fusion-check-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          Fusion check
        </button>
      </h2>

      <div
        id={panelId}
        className="fusion-check-panel"
        role="region"
        aria-label="Fusion check"
        hidden={!open}
      >
        <div className="fusion-pickers">
          <div className="fusion-picker">
            <Picker
              label="First persona"
              items={items}
              value={firstValue}
              onChange={setFirstValue}
              onPick={setFirstValue}
              onBrowse={() => setLibraryField('first')}
              placeholder="e.g. Barong"
              emptyText="No such persona"
            />
          </div>

          <div className="fusion-picker">
            <Picker
              label="Second persona"
              items={items}
              value={secondValue}
              onChange={setSecondValue}
              onPick={setSecondValue}
              onBrowse={() => setLibraryField('second')}
              placeholder="e.g. Rangda"
              emptyText="No such persona"
            />
          </div>
        </div>

        <div className="fusion-result" aria-live="polite">
          {samePersona ? (
            <p data-testid="fusion-result" className="fusion-result-none">
              Pick two different personas
            </p>
          ) : bothChosen ? (
            result !== null ? (
              <p>
                Result:{' '}
                <strong data-testid="fusion-result" className="fusion-result-name">
                  {result}
                </strong>
              </p>
            ) : (
              <p data-testid="fusion-result" className="fusion-result-none">
                These cannot be fused
              </p>
            )
          ) : null}
          {showTreasureNote ? (
            <p className="fusion-note">
              Assumes the other persona is at its base level.
            </p>
          ) : null}
        </div>
      </div>

      {libraryField !== null ? (
        <PersonaLibrary
          data={data}
          onPick={handleLibraryPick}
          onClose={() => setLibraryField(null)}
        />
      ) : null}
    </section>
  )
}
