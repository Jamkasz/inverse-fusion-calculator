import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { loadGameData } from '../../src/data/load'
import type { Persona } from '../../src/data/types'
import type { Build } from '../../src/engine/build'
import { sourceUnavailableReason } from '../../src/engine/build'
import { createFusion } from '../../src/engine/fusion'
import { buildRecipeIndex } from '../../src/engine/recipes'
import { skillReach } from '../../src/engine/reach'
import App from '../../src/ui/App'
import BuildForm from '../../src/ui/BuildForm'
import SkillLibrary from '../../src/ui/SkillLibrary'
import { availability } from '../../src/ui/skillCategories'

const data = loadGameData({ ownedDlc: [] })
const recipes = buildRecipeIndex(
  data,
  createFusion(data, { allowRare: false }),
  null,
)
const reachFor = (skill: string, source: string) =>
  skillReach(data, recipes, skill, source)

function persona(name: string): Persona {
  const found = data.personas.find((entry) => entry.name === name)
  if (!found) throw new Error(`Missing persona ${name}`)
  return found
}

function renderLibrary(target: string, otherSkills: string[] = []) {
  const onPick = vi.fn()
  const onClose = vi.fn()
  render(
    <SkillLibrary
      data={data}
      target={target}
      otherSkills={otherSkills}
      reachFor={reachFor}
      onPick={onPick}
      onClose={onClose}
    />,
  )
  return { onPick, onClose }
}

function skillRow(name: string): HTMLElement {
  const found = screen
    .queryAllByTestId('skill-library-row')
    .find((row) => row.getAttribute('data-name') === name)
  if (!found) throw new Error(`Missing skill row ${name}`)
  return found
}

function groupButton(id: string): HTMLElement {
  const found = screen
    .queryAllByTestId('group-button')
    .find((button) => button.getAttribute('data-group-id') === id)
  if (!found) throw new Error(`Missing group button ${id}`)
  return found
}

async function lastBuildWithFirstSkill(
  onChange: ReturnType<typeof vi.fn>,
  skillName: string,
): Promise<Build> {
  await waitFor(() => {
    const last = onChange.mock.calls.at(-1)?.[0] as Build | undefined
    expect(last?.skills[0]?.name).toBe(skillName)
  })
  return onChange.mock.calls.at(-1)?.[0] as Build
}

describe('SkillLibrary', () => {
  it('suggests Arms Master for "mast" and picks it with arrow + Enter', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Yoshitsune' },
    })

    const input = screen.getByLabelText('Skill 1')
    fireEvent.change(input, { target: { value: 'mast' } })

    expect(
      screen.getByRole('option', { name: /Arms Master/ }),
    ).toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(screen.getByLabelText('Skill 1')).toHaveValue('Arms Master')
  })

  it('lists Zio under Electric with its exact effect text', () => {
    renderLibrary('Agathion')

    fireEvent.click(groupButton('electric'))

    const heading = screen.getByTestId('group-heading')
    expect(heading).toHaveAttribute('data-group-id', 'electric')

    const zio = skillRow('Zio')
    expect(zio).toHaveTextContent('Deal light Electric damage to 1 foe.')
  })

  it('disables a blocked skill row and shows its reason', () => {
    const target = 'Agathion'
    const targetEntry = persona(target)
    const offered = data.skills.filter(
      (skill) =>
        !skill.unique || Object.hasOwn(targetEntry.skills, skill.name),
    )
    const blocked = offered.find(
      (skill) => availability(data, target, skill.name).kind === 'blocked',
    )
    if (!blocked) throw new Error('Expected at least one blocked skill')

    const reason = sourceUnavailableReason(data, target, blocked.name)
    expect(reason).not.toBeNull()

    renderLibrary(target)

    const row = skillRow(blocked.name)
    expect(row).toBeDisabled()
    expect(row).toHaveAttribute('data-availability', 'blocked')
    expect(within(row).getByTestId('availability-tag').textContent).toBe(reason)
  })

  it('choosing Arms Master yields the same Build as typing it', async () => {
    const yoshitsune = persona('Yoshitsune')

    const typedOnChange = vi.fn()
    const typedView = render(
      <BuildForm
        persona={yoshitsune}
        data={data}
        recipes={recipes}
        onChange={typedOnChange}
      />,
    )
    fireEvent.change(screen.getByLabelText('Skill 1'), {
      target: { value: 'Arms Master' },
    })
    const typedBuild = await lastBuildWithFirstSkill(
      typedOnChange,
      'Arms Master',
    )
    typedView.unmount()

    const pickedOnChange = vi.fn()
    render(
      <BuildForm
        persona={yoshitsune}
        data={data}
        recipes={recipes}
        onChange={pickedOnChange}
      />,
    )
    const row = screen.getAllByTestId('skill-row')[0]
    fireEvent.click(within(row).getByRole('button', { name: 'Browse skills' }))
    fireEvent.click(skillRow('Arms Master'))

    const pickedBuild = await lastBuildWithFirstSkill(
      pickedOnChange,
      'Arms Master',
    )
    expect(pickedBuild).toEqual(typedBuild)
  })

  it('cannot choose a skill that another row already uses', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })

    const firstRow = screen.getAllByTestId('skill-row')[0]
    fireEvent.click(within(firstRow).getByRole('button', { name: 'Browse skills' }))

    const zio = skillRow('Zio')
    expect(zio).toBeDisabled()
    expect(within(zio).getByTestId('in-moveset')).toHaveTextContent(
      'In moveset',
    )
  })

  it('opens the library from "Add skill" and fills the new row', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    expect(screen.getAllByTestId('skill-row')).toHaveLength(6)

    fireEvent.click(screen.getByRole('button', { name: 'Add skill' }))
    expect(screen.getByTestId('library')).toHaveAttribute('open')
    expect(
      screen.getByRole('heading', { name: 'Browse skills' }),
    ).toBeInTheDocument()

    fireEvent.click(skillRow('Arms Master'))

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Skill 7')).toHaveValue('Arms Master')
  })

  it('closes on Escape and leaves the row unchanged', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })

    const firstRow = screen.getAllByTestId('skill-row')[0]
    fireEvent.click(within(firstRow).getByRole('button', { name: 'Browse skills' }))
    expect(screen.getByTestId('library')).toHaveAttribute('open')

    fireEvent.keyDown(screen.getByTestId('library'), { key: 'Escape' })

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Skill 1')).toHaveValue('Dia')
  })

  it('removes the blank row when "Add skill" is cancelled', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    expect(screen.getAllByTestId('skill-row')).toHaveLength(6)

    const add = screen.getByRole('button', { name: 'Add skill' })
    fireEvent.click(add)
    expect(screen.getByTestId('library')).toHaveAttribute('open')
    expect(screen.getAllByTestId('skill-row')).toHaveLength(7)

    fireEvent.keyDown(screen.getByTestId('library'), { key: 'Escape' })

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('skill-row')).toHaveLength(6)
    expect(add).not.toBeDisabled()

    // A later Add still works, and its pick fills the new row.
    fireEvent.click(add)
    expect(screen.getByTestId('library')).toHaveAttribute('open')
    fireEvent.click(skillRow('Arms Master'))
    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Skill 7')).toHaveValue('Arms Master')
  })

  it('removes the blank row when "Add skill" is closed via the Close button', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Agathion' },
    })
    expect(screen.getAllByTestId('skill-row')).toHaveLength(6)

    const add = screen.getByRole('button', { name: 'Add skill' })
    fireEvent.click(add)
    expect(screen.getByTestId('library')).toHaveAttribute('open')
    expect(screen.getAllByTestId('skill-row')).toHaveLength(7)

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('skill-row')).toHaveLength(6)
    expect(add).not.toBeDisabled()
  })

  it('keeps "Add skill" usable after cancelling it', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Persona'), {
      target: { value: 'Neko Shogun' },
    })
    expect(screen.getAllByTestId('skill-row')).toHaveLength(7)

    const add = screen.getByRole('button', { name: 'Add skill' })
    fireEvent.click(add)
    expect(screen.getByTestId('library')).toHaveAttribute('open')

    fireEvent.keyDown(screen.getByTestId('library'), { key: 'Escape' })

    expect(screen.queryByTestId('library')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('skill-row')).toHaveLength(7)
    expect(add).not.toBeDisabled()

    fireEvent.click(add)
    expect(screen.getByTestId('library')).toHaveAttribute('open')
  })
})
