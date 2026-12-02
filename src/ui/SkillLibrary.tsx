import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { formatCost } from '../data/load'
import type { GameData, Skill } from '../data/types'
import { sourceOptions } from '../engine/build'
import Library from './Library'
import type { LibraryGroup } from './Library'
import {
  availability,
  availabilityKinds,
  groupSkills,
  offeredSkills,
} from './skillCategories'
import type { Availability, AvailabilityResult } from './skillCategories'
import { matchNames } from './search'

const ALL_GROUP = 'all'

type SkillLibraryProps = {
  data: GameData
  target: string
  otherSkills: string[]
  reachFor: (skill: string, source: string) => Map<string, number>
  onPick: (skill: Skill) => void
  onClose: () => void
}

type SkillSection = {
  id: string
  label: string
  skills: Skill[]
}

/** Capitalises the first letter, so `electric` shows as `Electric`. */
function capitalise(value: string): string {
  if (value === '') return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const SECONDARY_LABELS: Record<Availability, string> = {
  innate: 'Innate',
  card: 'Skill card',
  inherit: 'Inherit',
  'owned-only': 'Only from a persona you own',
  blocked: 'Unavailable',
}

/**
 * Every skill the old datalist offered, grouped by element (passives by their
 * sub-group), searchable, and tagged with how the current target can get each
 * one - or why it cannot. The target's own unique skills are the only unique
 * skills listed.
 */
export default function SkillLibrary({
  data,
  target,
  otherSkills,
  reachFor,
  onPick,
  onClose,
}: SkillLibraryProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [activeGroup, setActiveGroup] = useState(ALL_GROUP)
  const [searchText, setSearchText] = useState('')

  const targetEntry = useMemo(
    () => data.personas.find((entry) => entry.name === target),
    [data.personas, target],
  )

  const offered = useMemo(
    () => offeredSkills(data, target),
    [data, target],
  )

  const grouped = useMemo(
    () => groupSkills(offered).filter((group) => group.skills.length > 0),
    [offered],
  )

  const groups = useMemo<LibraryGroup[]>(
    () => [
      { id: ALL_GROUP, label: 'All', count: offered.length },
      ...grouped.map((group) => ({
        id: group.id,
        label: group.label,
        count: group.skills.length,
      })),
    ],
    [grouped, offered.length],
  )

  const searchMatches = useMemo(
    () => (searchText.trim() === '' ? null : matchNames(offered, searchText)),
    [offered, searchText],
  )

  const sections = useMemo<SkillSection[]>(() => {
    if (searchMatches !== null) {
      const matched = new Set(searchMatches)
      return grouped
        .map((group) => ({
          id: group.id,
          label: group.label,
          skills: group.skills.filter((skill) => matched.has(skill)),
        }))
        .filter((section) => section.skills.length > 0)
    }

    if (activeGroup === ALL_GROUP) {
      return grouped.map((group) => ({
        id: group.id,
        label: group.label,
        skills: group.skills,
      }))
    }

    const chosen = grouped.find((group) => group.id === activeGroup)
    return chosen
      ? [{ id: chosen.id, label: chosen.label, skills: chosen.skills }]
      : []
  }, [searchMatches, activeGroup, grouped])

  function innateLabel(skill: Skill): string {
    const level = targetEntry?.skills[skill.name]
    const text =
      typeof level === 'number' ? (level === 0 ? 'base' : `Lv ${level}`) : 'base'
    return `Innate (${text})`
  }

  function inheritLabel(skillName: string): string {
    let nearest = Infinity
    for (const option of sourceOptions(data, target, skillName)) {
      if (option.kind !== 'persona') continue
      const distance = reachFor(skillName, option.persona).get(target)
      if (distance !== undefined && distance < nearest) nearest = distance
    }
    if (!Number.isFinite(nearest)) return 'Inherit — no route'
    return `Inherit — nearest source ${nearest} fusion${nearest === 1 ? '' : 's'}`
  }

  function availabilityLabel(skill: Skill, result: AvailabilityResult): string {
    switch (result.kind) {
      case 'innate':
        return innateLabel(skill)
      case 'card':
        return 'Skill card'
      case 'inherit':
        return inheritLabel(skill.name)
      case 'owned-only':
        return 'Only from a persona you own'
      case 'blocked':
        return result.reason ?? 'Unavailable'
    }
  }

  function choose(skill: Skill) {
    const result = availability(data, target, skill.name)
    if (result.kind === 'blocked' || otherSkills.includes(skill.name)) return
    onPick(skill)
    const dialog = dialogRef.current
    if (dialog !== null && dialog.open) dialog.close()
  }

  function handleRowKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    skill: Skill,
  ) {
    if (event.key !== 'Enter') return
    // Enter chooses the focused row; prevent the browser's default click so a
    // real user does not pick twice.
    event.preventDefault()
    choose(skill)
  }

  return (
    <Library
      title="Browse skills"
      groups={groups}
      activeGroup={activeGroup}
      searchText={searchText}
      onSearchChange={setSearchText}
      onGroupChange={setActiveGroup}
      onClose={onClose}
      dialogRef={dialogRef}
    >
      {sections.length === 0 ? (
        <p className="library-empty" data-testid="library-empty">
          No skills match.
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
              {section.skills.map((skill) => {
                const result = availability(data, target, skill.name)
                const kinds = availabilityKinds(data, target, skill.name)
                const inMoveset = otherSkills.includes(skill.name)
                const disabled = result.kind === 'blocked' || inMoveset
                return (
                  <li key={skill.name} className="library-row-item">
                    <button
                      type="button"
                      className="library-row skill-library-row"
                      data-testid="skill-library-row"
                      data-name={skill.name}
                      data-availability={result.kind}
                      disabled={disabled}
                      onClick={() => choose(skill)}
                      onKeyDown={(event) => handleRowKeyDown(event, skill)}
                    >
                      <span className="library-row-name">{skill.name}</span>
                      <span
                        className={`skill-element skill-element-${skill.element}`}
                      >
                        {capitalise(skill.element)}
                      </span>
                      {skill.element !== 'passive' ? (
                        <span className="skill-cost">{formatCost(skill)}</span>
                      ) : null}
                      <span className="skill-effect library-row-effect">
                        {skill.effect}
                      </span>
                      <span
                        className="library-tag library-availability"
                        data-testid="availability-tag"
                        data-availability={result.kind}
                      >
                        {availabilityLabel(skill, result)}
                      </span>
                      {kinds.slice(1).map((kind) => (
                        <span
                          key={kind}
                          className="library-tag library-availability-secondary"
                          data-testid="availability-secondary"
                          data-availability={kind}
                        >
                          {SECONDARY_LABELS[kind]}
                        </span>
                      ))}
                      {inMoveset ? (
                        <span className="library-tag" data-testid="in-moveset">
                          In moveset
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
