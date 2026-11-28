import { useEffect, useId, useRef } from 'react'
import type { Settings as SettingsType } from '../settings'

type SettingsProps = {
  settings: SettingsType
  dlcGroups: string[][]
  onChange: (patch: Partial<SettingsType>) => void
}

const DEPTH_OPTIONS = [1, 2, 3, 4, 5, 6]

export default function Settings({
  settings,
  dlcGroups,
  onChange,
}: SettingsProps) {
  const depthId = useId()
  const levelId = useId()
  const owned = new Set(settings.ownedDlc)
  const groupRefs = useRef<Array<HTMLInputElement | null>>([])

  // Reflect partly-owned groups visually without making the checkbox state
  // ambiguous: clicking still adds or removes the group as a whole.
  useEffect(() => {
    const ownedNames = new Set(settings.ownedDlc)
    dlcGroups.forEach((group, index) => {
      const input = groupRefs.current[index]
      if (!input) return
      const ownedCount = group.filter((name) => ownedNames.has(name)).length
      input.indeterminate = ownedCount > 0 && ownedCount < group.length
    })
  }, [dlcGroups, settings.ownedDlc])

  function toggleGroup(group: string[]) {
    const names = new Set(group)
    const checked = group.every((name) => owned.has(name))
    if (checked) {
      onChange({
        ownedDlc: settings.ownedDlc.filter((name) => !names.has(name)),
      })
      return
    }
    onChange({
      ownedDlc: [
        ...settings.ownedDlc,
        ...group.filter((name) => !owned.has(name)),
      ],
    })
  }

  function normalizePlayerLevel(value: string): number | null {
    if (value.trim() === '') return null
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return null
    return Math.min(99, Math.max(1, Math.trunc(parsed)))
  }

  function handlePlayerLevel(value: string) {
    onChange({ playerLevel: normalizePlayerLevel(value) })
  }

  return (
    <section className="settings" data-testid="settings">
      <h2 className="settings-heading">Settings</h2>

      <fieldset className="settings-dlc">
        <legend>Owned DLC personas</legend>
        <div className="settings-dlc-groups">
          {dlcGroups.map((group, index) => {
            const label = group.join(' / ')
            const checked = group.every((name) => owned.has(name))
            return (
              <label key={label} className="settings-dlc-group">
                <input
                  ref={(element) => {
                    groupRefs.current[index] = element
                  }}
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleGroup(group)}
                />
                {label}
              </label>
            )
          })}
        </div>
      </fieldset>

      <label className="settings-option settings-rare">
        <input
          type="checkbox"
          checked={settings.allowRare}
          onChange={(event) => onChange({ allowRare: event.target.checked })}
        />
        Allow treasure demon fusions
      </label>

      <div className="settings-option settings-depth">
        <label htmlFor={depthId}>Maximum fusion depth</label>
        <select
          id={depthId}
          value={settings.maxDepth}
          onChange={(event) => onChange({ maxDepth: Number(event.target.value) })}
        >
          {DEPTH_OPTIONS.map((depth) => (
            <option key={depth} value={depth}>
              {depth}
            </option>
          ))}
        </select>
      </div>

      <div className="settings-option settings-level">
        <label htmlFor={levelId}>Player level</label>
        <input
          id={levelId}
          type="number"
          min={1}
          max={99}
          placeholder="Any"
          value={settings.playerLevel ?? ''}
          onChange={(event) => handlePlayerLevel(event.target.value)}
        />
      </div>
    </section>
  )
}
