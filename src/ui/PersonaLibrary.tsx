import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { personasByArcana } from '../data/load'
import type { GameData, Persona } from '../data/types'
import { RARE_INHERIT_TYPE } from '../engine/rules'
import Library from './Library'
import type { LibraryGroup } from './Library'
import Picker from './Picker'
import type { PickerItem } from './Picker'
import { matchNames } from './search'

const ALL_GROUP = 'all'

type PersonaLibraryProps = {
  data: GameData
  showSkillFilter?: boolean
  onPick: (persona: Persona) => void
  onClose: () => void
}

type PersonaSection = {
  id: string
  label: string
  personas: Persona[]
}

/**
 * Every persona in the filtered data, grouped by arcana, with search and an
 * optional "learns skill" filter. Unowned DLC is already absent from `data`.
 */
export default function PersonaLibrary({
  data,
  showSkillFilter = true,
  onPick,
  onClose,
}: PersonaLibraryProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [activeGroup, setActiveGroup] = useState(ALL_GROUP)
  const [searchText, setSearchText] = useState('')
  const [skillText, setSkillText] = useState('')

  const grouped = useMemo(() => personasByArcana(data), [data])

  // Arcana in the order they first appear in the data, not alphabetical.
  const arcanaOrder = useMemo(() => {
    const seen = new Set<string>()
    const order: string[] = []
    for (const persona of data.personas) {
      if (seen.has(persona.arcana)) continue
      seen.add(persona.arcana)
      order.push(persona.arcana)
    }
    return order
  }, [data.personas])

  const groups = useMemo<LibraryGroup[]>(
    () => [
      { id: ALL_GROUP, label: 'All', count: data.personas.length },
      ...arcanaOrder.map((arcana) => ({
        id: arcana,
        label: arcana,
        count: grouped[arcana]?.length ?? 0,
      })),
    ],
    [arcanaOrder, grouped, data.personas.length],
  )

  const skillItems = useMemo<PickerItem[]>(
    () => data.skills.map((skill) => ({ name: skill.name })),
    [data.skills],
  )

  // Only an exact skill name filters the list; a partial query is not a filter
  // yet. Clearing the field clears the filter.
  const selectedSkill = useMemo(() => {
    const text = skillText.trim()
    if (text === '') return null
    return data.skills.find((skill) => skill.name === text) ?? null
  }, [data.skills, skillText])

  const filtered = useMemo(() => {
    if (selectedSkill === null) return data.personas
    return data.personas.filter((persona) =>
      Object.hasOwn(persona.skills, selectedSkill.name),
    )
  }, [data.personas, selectedSkill])

  const searchMatches = useMemo(
    () => (searchText.trim() === '' ? null : matchNames(filtered, searchText)),
    [filtered, searchText],
  )

  const sections = useMemo<PersonaSection[]>(() => {
    if (searchMatches !== null) {
      const byArcana = new Map<string, Persona[]>()
      for (const persona of searchMatches) {
        const list = byArcana.get(persona.arcana)
        if (list) list.push(persona)
        else byArcana.set(persona.arcana, [persona])
      }
      return arcanaOrder
        .filter((arcana) => byArcana.has(arcana))
        .map((arcana) => ({
          id: arcana,
          label: arcana,
          personas: byArcana.get(arcana) ?? [],
        }))
    }

    const visible = new Set(filtered)
    const personasIn = (arcana: string) =>
      (grouped[arcana] ?? []).filter((persona) => visible.has(persona))

    if (activeGroup === ALL_GROUP) {
      return arcanaOrder
        .map((arcana) => ({
          id: arcana,
          label: arcana,
          personas: personasIn(arcana),
        }))
        .filter((section) => section.personas.length > 0)
    }

    return [
      {
        id: activeGroup,
        label: activeGroup,
        personas: personasIn(activeGroup),
      },
    ]
  }, [searchMatches, activeGroup, arcanaOrder, grouped, filtered])

  function learnLevel(persona: Persona): number | null {
    if (selectedSkill === null) return null
    const level = persona.skills[selectedSkill.name]
    return typeof level === 'number' ? level : null
  }

  function choose(persona: Persona) {
    onPick(persona)
    const dialog = dialogRef.current
    if (dialog !== null && dialog.open) dialog.close()
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    persona: Persona,
  ) {
    if (event.key !== 'Enter') return
    // Enter chooses the focused row; prevent the browser's default click so a
    // real user does not pick twice.
    event.preventDefault()
    choose(persona)
  }

  return (
    <Library
      title="Browse personas"
      groups={groups}
      activeGroup={activeGroup}
      searchText={searchText}
      onSearchChange={setSearchText}
      onGroupChange={setActiveGroup}
      onClose={onClose}
      dialogRef={dialogRef}
    >
      {showSkillFilter ? (
        <div className="library-filter">
          <Picker
            label="Learns skill"
            items={skillItems}
            value={skillText}
            onChange={setSkillText}
            onPick={setSkillText}
            placeholder="e.g. Zio"
          />
        </div>
      ) : null}

      {sections.length === 0 ? (
        <p className="library-empty" data-testid="library-empty">
          No personas match.
        </p>
      ) : (
        sections.map((section) => (
          <section className="library-group" key={section.id}>
            <h3
              className="library-group-heading"
              data-testid="group-heading"
              data-group-id={section.id}
            >
              {section.label}
            </h3>
            <ul className="library-row-list">
              {section.personas.map((persona) => {
                const level = learnLevel(persona)
                return (
                  <li key={persona.name} className="library-row-item">
                    <button
                      type="button"
                      className="library-row"
                      data-testid="persona-row"
                      data-name={persona.name}
                      data-level={persona.level}
                      onClick={() => choose(persona)}
                      onKeyDown={(event) =>
                        handleRowKeyDown(event, persona)
                      }
                    >
                      <span className="library-row-name">{persona.name}</span>
                      <span className="library-row-level">
                        Lv {persona.level}
                      </span>
                      <span className="library-row-inherits">
                        Inherits: {persona.inherits ?? RARE_INHERIT_TYPE}
                      </span>
                      {level !== null ? (
                        <span
                          className="library-learn-level"
                          data-testid="learn-level"
                        >
                          {level === 0 ? 'base' : `Lv ${level}`}
                        </span>
                      ) : null}
                      {persona.dlc ? (
                        <span
                          className="library-tag"
                          data-testid="persona-tag"
                          data-tag="dlc"
                        >
                          DLC
                        </span>
                      ) : null}
                      {persona.special ? (
                        <span
                          className="library-tag"
                          data-testid="persona-tag"
                          data-tag="special"
                        >
                          Advanced fusion
                        </span>
                      ) : null}
                      {persona.rare ? (
                        <span
                          className="library-tag"
                          data-testid="persona-tag"
                          data-tag="rare"
                        >
                          Treasure demon
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </Library>
  )
}
