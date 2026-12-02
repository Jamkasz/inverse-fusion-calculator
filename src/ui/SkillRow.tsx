import { useMemo, useState } from 'react'
import type { GameData, Persona } from '../data/types'
import { formatCost } from '../data/load'
import { sourceOptions, sourceUnavailableReason } from '../engine/build'
import type { BuildError, SkillSource } from '../engine/build'
import CardSourceList from './CardSourceList'
import PersonaLibrary from './PersonaLibrary'
import Picker from './Picker'
import type { PickerItem } from './Picker'
import SkillLibrary from './SkillLibrary'
import { offeredSkills } from './skillCategories'

const HELD_OPTION_LABEL = 'A persona I own has it…'

/** Badge text for each skill source kind, shown beside the skill picker. */
export const ORIGIN_LABELS: Record<SkillSource['kind'], string> = {
  innate: 'Innate',
  card: 'Card',
  persona: 'Inherited',
  held: 'Owned',
}

export type MovesetRow = {
  id: number
  skill: string
  source: SkillSource
}

type SkillRowProps = {
  position: number
  row: MovesetRow
  persona: Persona
  data: GameData
  otherSkills: string[]
  errors: BuildError[]
  reachFor: (skill: string, source: string) => Map<string, number>
  onSkillChange: (id: number, skill: string) => void
  onSourceChange: (id: number, source: SkillSource) => void
  onRemove: (id: number) => void
}

/** Capitalises the first letter, so `electric` shows as `Electric`. */
function capitalise(value: string): string {
  if (value === '') return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function encodeSource(source: SkillSource): string {
  switch (source.kind) {
    case 'innate':
      return 'innate'
    case 'card':
      return 'card'
    case 'persona':
      return `persona:${source.persona}`
    case 'held':
      return 'held'
  }
}

function decodeSource(value: string): SkillSource {
  if (value.startsWith('persona:')) {
    return { kind: 'persona', persona: value.slice('persona:'.length) }
  }
  if (value === 'held') return { kind: 'held', persona: '' }
  if (value === 'card') return { kind: 'card' }
  return { kind: 'innate' }
}

export default function SkillRow({
  position,
  row,
  persona,
  data,
  otherSkills,
  errors,
  reachFor,
  onSkillChange,
  onSourceChange,
  onRemove,
}: SkillRowProps) {
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [skillLibraryOpen, setSkillLibraryOpen] = useState(false)
  const personaItems = useMemo<PickerItem[]>(
    () =>
      data.personas.map((entry) => ({
        name: entry.name,
        detail: `${entry.arcana} · Lv ${entry.level}`,
      })),
    [data.personas],
  )
  const skillItems = useMemo<PickerItem[]>(
    () =>
      offeredSkills(data, persona.name).map((entry) => ({
        name: entry.name,
        detail: `${capitalise(entry.element)}${
          entry.element === 'passive' ? '' : ` · ${formatCost(entry)}`
        }`,
      })),
    [data, persona.name],
  )
  const skill =
    row.skill === ''
      ? undefined
      : data.skills.find((entry) => entry.name === row.skill)
  const learnLevel =
    skill !== undefined && Object.hasOwn(persona.skills, row.skill)
      ? persona.skills[row.skill]
      : null
  const options =
    row.skill === '' ? [] : sourceOptions(data, persona.name, row.skill)
  const reason =
    row.skill !== '' && options.length === 0
      ? sourceUnavailableReason(data, persona.name, row.skill)
      : null

  function reachDistance(sourcePersona: string): number | undefined {
    return reachFor(row.skill, sourcePersona).get(persona.name)
  }

  function distanceSuffix(distance: number | undefined): string {
    if (distance === undefined) return ' · no route'
    return distance === 1 ? ' · 1 fusion' : ` · ${distance} fusions`
  }

  // Keep innate/card in their authored order, sort only the persona options by
  // reach, and leave the held sentinel last. The original index is the stable
  // tie-break; engine sourceOptions order is never mutated.
  const nonPersonaOptions = options.filter(
    (source) => source.kind !== 'persona',
  )
  const orderedPersonaOptions = options
    .map((source, index) => ({ source, index }))
    .filter(
      (
        entry,
      ): entry is { source: Extract<SkillSource, { kind: 'persona' }>; index: number } =>
        entry.source.kind === 'persona',
    )
    .sort((a, b) => {
      const distanceA = reachDistance(a.source.persona)
      const distanceB = reachDistance(b.source.persona)
      const reachA = distanceA === undefined ? Infinity : distanceA
      const reachB = distanceB === undefined ? Infinity : distanceB
      if (reachA !== reachB) return reachA - reachB
      return a.index - b.index
    })
    .map((entry) => entry.source)

  function sourceLabel(source: SkillSource): string {
    if (source.kind === 'innate') return 'Innate'
    if (source.kind === 'card') return 'Skill card'
    if (source.kind === 'held') return `${source.persona} (already has it)`

    const sourcePersona = data.personas.find(
      (entry) => entry.name === source.persona,
    )
    const level = sourcePersona?.skills[row.skill]
    const suffix =
      typeof level === 'number'
        ? level === 0
          ? ' (base)'
          : ` (Lv ${level})`
        : ''
    return `${source.persona}${suffix}`
  }

  function optionLabel(source: SkillSource): string {
    const label = sourceLabel(source)
    if (source.kind !== 'persona') return label
    return `${label}${distanceSuffix(reachDistance(source.persona))}`
  }

  const heldSourceName =
    row.source.kind === 'held' ? row.source.persona : ''
  const heldPersona =
    heldSourceName !== '' &&
    heldSourceName !== persona.name &&
    data.personas.some((entry) => entry.name === heldSourceName)
      ? heldSourceName
      : null

  const heldReach =
    skill !== undefined && heldPersona !== null
      ? distanceSuffix(reachFor(row.skill, heldPersona).get(persona.name))
      : null

  return (
    <li
      className={`skill-row skill-row-origin-${row.source.kind}`}
      data-testid="skill-row"
    >
      <div className="skill-heading">
        <div className="skill-heading-main">
          {row.skill !== '' ? (
            <span
              className={`skill-origin skill-origin-${row.source.kind}`}
              data-testid="origin-badge"
            >
              {ORIGIN_LABELS[row.source.kind]}
            </span>
          ) : null}
          <Picker
            label={`Skill ${position}`}
            items={skillItems}
            value={row.skill}
            onChange={(text) => onSkillChange(row.id, text)}
            onPick={(name) => onSkillChange(row.id, name)}
            placeholder="Skill name"
            emptyText="No such skill"
          />
          <button
            type="button"
            className="picker-browse"
            aria-label="Browse skills"
            onClick={() => setSkillLibraryOpen(true)}
          >
            Browse
          </button>
          <button
            type="button"
            className="skill-remove"
            aria-label={
              row.skill === '' ? 'Remove skill' : `Remove ${row.skill}`
            }
            onClick={() => onRemove(row.id)}
          >
            ×
          </button>
        </div>
        {row.skill !== '' ? (
          <div className="skill-heading-meta">
            {learnLevel !== null ? (
              <span className="skill-level" data-testid="skill-level">
                {learnLevel === 0 ? 'base' : `Lv ${learnLevel}`}
              </span>
            ) : null}
            {skill ? (
              <>
                <span
                  className={`skill-element skill-element-${skill.element}`}
                  data-testid="skill-element"
                >
                  {skill.element}
                </span>
                {skill.element !== 'passive' ? (
                  <span className="skill-cost" data-testid="skill-cost">
                    {formatCost(skill)}
                  </span>
                ) : null}
              </>
            ) : null}
            <select
              className="skill-source"
              aria-label={`Source for ${row.skill}`}
              data-testid="skill-source"
              value={encodeSource(row.source)}
              onChange={(event) =>
                onSourceChange(row.id, decodeSource(event.target.value))
              }
            >
              {nonPersonaOptions.length > 0 ? (
                <optgroup label="This persona">
                  {nonPersonaOptions.map((source) => (
                    <option
                      key={encodeSource(source)}
                      value={encodeSource(source)}
                    >
                      {optionLabel(source)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {orderedPersonaOptions.length > 0 ? (
                <optgroup label="Inherit from">
                  {orderedPersonaOptions.map((source) => (
                    <option
                      key={encodeSource(source)}
                      value={encodeSource(source)}
                      disabled={reachDistance(source.persona) === undefined}
                    >
                      {optionLabel(source)}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              <optgroup label="Already owned">
                <option value="held">{HELD_OPTION_LABEL}</option>
              </optgroup>
            </select>
          </div>
        ) : null}
      </div>

      {skill ? <p className="skill-effect">{skill.effect}</p> : null}

      {reason !== null ? (
        <p className="source-reason" data-testid="source-reason">
          {reason}
        </p>
      ) : null}

      {skill && row.source.kind === 'held' ? (
        <div className="held-persona-row">
          <Picker
            label={`Owned persona for ${row.skill}`}
            items={personaItems}
            value={row.source.persona}
            onChange={(text) =>
              onSourceChange(row.id, { kind: 'held', persona: text })
            }
            onPick={(name) =>
              onSourceChange(row.id, { kind: 'held', persona: name })
            }
            onBrowse={() => setLibraryOpen(true)}
            placeholder="Persona name"
            emptyText="No such persona"
          />
          {heldReach !== null ? (
            <span className="held-reach" data-testid="held-reach">
              {heldReach}
            </span>
          ) : null}
          {libraryOpen ? (
            <PersonaLibrary
              data={data}
              showSkillFilter={false}
              onPick={(picked) =>
                onSourceChange(row.id, {
                  kind: 'held',
                  persona: picked.name,
                })
              }
              onClose={() => setLibraryOpen(false)}
            />
          ) : null}
        </div>
      ) : null}

      {skillLibraryOpen ? (
        <SkillLibrary
          data={data}
          target={persona.name}
          otherSkills={otherSkills}
          reachFor={reachFor}
          onPick={(picked) => onSkillChange(row.id, picked.name)}
          onClose={() => setSkillLibraryOpen(false)}
        />
      ) : null}

      {errors.map((error, index) => (
        <p
          key={`${error.code}-${index}`}
          className="build-error"
          data-testid="build-error"
          role="alert"
        >
          {error.message}
        </p>
      ))}

      {skill && row.source.kind === 'card' ? (
        <CardSourceList skill={skill} />
      ) : null}

      {skill &&
      (skill.acquisitionNote === 'Network Fusion' ||
        skill.acquisitionNote === 'Fusion Mutation') ? (
        <p className="acquisition-note" data-testid="acquisition-note">
          Reference notes: {skill.acquisitionNote}
        </p>
      ) : null}
    </li>
  )
}
