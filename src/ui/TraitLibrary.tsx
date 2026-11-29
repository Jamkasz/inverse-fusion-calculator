import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { GameData, Persona, Skill } from '../data/types'
import type { Build } from '../engine/build'
import type { Recipe } from '../engine/recipes'
import { traitReach } from '../engine/reach'
import { canPassTrait } from '../engine/rules'
import Library from './Library'
import type { LibraryGroup } from './Library'
import { matchNames } from './search'

const ALL_GROUP = 'all'

export type TraitSource = {
  name: string
  distance: number | undefined
}

type TraitLibraryProps = {
  data: GameData
  persona: Persona
  recipes: Map<string, Recipe[]>
  onPick: (trait: Build['trait']) => void
  onClose: () => void
}

/** The label of the row that keeps the target's own trait. */
export function keepOwnLabel(persona: Persona): string {
  return `Keep own (${persona.trait})`
}

/**
 * Every persona that owns `traitName` and may pass it on, except the target,
 * in original data order.
 */
export function passingTraitOwners(
  data: GameData,
  persona: Persona,
  traitName: string,
): Persona[] {
  return data.personas.filter(
    (owner) =>
      owner.name !== persona.name &&
      owner.trait === traitName &&
      canPassTrait(owner),
  )
}

/**
 * The traits the old TraitPicker select offered: every trait owned by a passing
 * persona other than the target, excluding the target's own trait. Resolved to
 * the `data.traits` entries and sorted alphabetically by name.
 */
export function offeredTraits(data: GameData, persona: Persona): Skill[] {
  const names = new Set<string>()
  for (const owner of data.personas) {
    if (owner.name === persona.name) continue
    if (!canPassTrait(owner)) continue
    if (owner.trait === persona.trait) continue
    names.add(owner.trait)
  }
  return [...names]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => data.traits.find((trait) => trait.name === name))
    .filter((trait): trait is Skill => trait !== undefined)
}

/**
 * Passing owners annotated with the number of fusions needed to carry their
 * trait to the target. Nearest first; unreachable owners stay in original order
 * at the end.
 */
export function traitSources(
  data: GameData,
  recipes: Map<string, Recipe[]>,
  persona: Persona,
  traitName: string,
): TraitSource[] {
  return passingTraitOwners(data, persona, traitName)
    .map((owner) => ({
      name: owner.name,
      distance: traitReach(data, recipes, owner.name).get(persona.name),
    }))
    .sort((a, b) => {
      const reachA = a.distance === undefined ? Infinity : a.distance
      const reachB = b.distance === undefined ? Infinity : b.distance
      if (reachA !== reachB) return reachA - reachB
      return 0
    })
}

/** ` · 1 fusion`, ` · 3 fusions`, ` · no route`, and so on. */
export function distanceSuffix(distance: number | undefined): string {
  if (distance === undefined) return ' · no route'
  return distance === 1 ? ' · 1 fusion' : ` · ${distance} fusions`
}

/**
 * Every trait a passing persona can route to the target, plus a Keep-own row,
 * searchable and tagged with each passing owner and its distance.
 */
export default function TraitLibrary({
  data,
  persona,
  recipes,
  onPick,
  onClose,
}: TraitLibraryProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [searchText, setSearchText] = useState('')

  const offered = useMemo(
    () => offeredTraits(data, persona),
    [data, persona],
  )

  // Compute each owner's reach map once, then derive every row's distances.
  const reachCache = useMemo(() => {
    const cache = new Map<string, Map<string, number>>()
    for (const trait of offered) {
      for (const owner of passingTraitOwners(data, persona, trait.name)) {
        if (cache.has(owner.name)) continue
        cache.set(owner.name, traitReach(data, recipes, owner.name))
      }
    }
    return cache
  }, [data, recipes, persona, offered])

  const groups = useMemo<LibraryGroup[]>(
    () => [
      { id: ALL_GROUP, label: 'All traits', count: offered.length + 1 },
    ],
    [offered.length],
  )

  const searchMatches = useMemo(
    () => (searchText.trim() === '' ? null : matchNames(offered, searchText)),
    [offered, searchText],
  )

  const rows = searchMatches ?? offered

  const ownEffect =
    data.traits.find((trait) => trait.name === persona.trait)?.effect ?? ''

  function sourcesFor(traitName: string): TraitSource[] {
    return passingTraitOwners(data, persona, traitName)
      .map((owner) => ({
        name: owner.name,
        distance: reachCache.get(owner.name)?.get(persona.name),
      }))
      .sort((a, b) => {
        const reachA = a.distance === undefined ? Infinity : a.distance
        const reachB = b.distance === undefined ? Infinity : b.distance
        if (reachA !== reachB) return reachA - reachB
        return 0
      })
  }

  function close() {
    const dialog = dialogRef.current
    if (dialog !== null && dialog.open) dialog.close()
  }

  function chooseOwn() {
    onPick(null)
    close()
  }

  function chooseTrait(trait: Skill) {
    const sources = sourcesFor(trait.name)
    onPick({ name: trait.name, from: sources[0]?.name ?? '' })
    close()
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    choose: () => void,
  ) {
    if (event.key !== 'Enter') return
    // Enter chooses the focused row; prevent the browser's default click so a
    // real user does not pick twice.
    event.preventDefault()
    choose()
  }

  return (
    <Library
      title="Browse traits"
      groups={groups}
      activeGroup={ALL_GROUP}
      searchText={searchText}
      onSearchChange={setSearchText}
      onGroupChange={() => {}}
      onClose={onClose}
      dialogRef={dialogRef}
    >
      <section className="library-group">
        <h3
          className="library-group-heading"
          data-testid="group-heading"
          data-group-id={ALL_GROUP}
        >
          All traits
        </h3>
        <ul className="library-row-list">
          <li className="library-row-item">
            <button
              type="button"
              className="library-row trait-library-row"
              data-testid="trait-row"
              data-name="own"
              data-keep-own="true"
              onClick={chooseOwn}
              onKeyDown={(event) => handleKeyDown(event, chooseOwn)}
            >
              <span className="library-row-name">{keepOwnLabel(persona)}</span>
              <span className="skill-effect library-row-effect">
                {ownEffect}
              </span>
            </button>
          </li>
          {rows.map((trait) => {
            const sources = sourcesFor(trait.name)
            return (
              <li key={trait.name} className="library-row-item">
                <button
                  type="button"
                  className="library-row trait-library-row"
                  data-testid="trait-row"
                  data-name={trait.name}
                  onClick={() => chooseTrait(trait)}
                  onKeyDown={(event) =>
                    handleKeyDown(event, () => chooseTrait(trait))
                  }
                >
                  <span className="library-row-name">{trait.name}</span>
                  <span className="skill-effect library-row-effect">
                    {trait.effect}
                  </span>
                  <span className="trait-owner-list">
                    {sources.map((owner) => (
                      <span
                        key={owner.name}
                        className="library-tag trait-owner"
                        data-testid="trait-owner"
                        data-name={owner.name}
                        data-distance={owner.distance ?? ''}
                      >
                        {owner.name}
                        {distanceSuffix(owner.distance)}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {searchMatches !== null && rows.length === 0 ? (
          <p className="library-empty" data-testid="library-empty">
            No traits match.
          </p>
        ) : null}
      </section>
    </Library>
  )
}
