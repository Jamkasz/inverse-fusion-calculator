import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, SyntheticEvent } from 'react'
import type { Settings as SettingsType } from '../settings'

type SettingsProps = {
  settings: SettingsType
  dlcGroups: string[][]
  onChange: (patch: Partial<SettingsType>) => void
}

const DEPTH_OPTIONS = [1, 2, 3, 4, 5, 6]

/** Persisted separately from the settings themselves, so links stay unaffected. */
export const SETTINGS_OPEN_STORAGE_KEY =
  'inverse-fusion-calculator.settings-open'

function readStoredOpen(): boolean {
  try {
    return localStorage.getItem(SETTINGS_OPEN_STORAGE_KEY) === 'true'
  } catch {
    // Missing storage or a blocked storage API: start closed.
    return false
  }
}

function persistOpen(open: boolean): void {
  try {
    localStorage.setItem(SETTINGS_OPEN_STORAGE_KEY, String(open))
  } catch {
    // Storage unavailable or full: the panel still opens and closes in memory.
  }
}

export default function Settings({
  settings,
  dlcGroups,
  onChange,
}: SettingsProps) {
  const depthId = useId()
  const levelId = useId()
  const depthHelpId = useId()
  const rareHelpId = useId()
  const levelHelpId = useId()
  const dlcHelpId = useId()
  const owned = new Set(settings.ownedDlc)
  const groupRefs = useRef<Array<HTMLInputElement | null>>([])
  const [open, setOpen] = useState(readStoredOpen)

  const allDlcNames = Array.from(new Set(dlcGroups.flat()))
  // Tick all is a no-op only when the selection is exactly the catalogue:
  // stale extra names still need removing, so the button stays enabled.
  const allDlcOwned =
    settings.ownedDlc.length === allDlcNames.length &&
    allDlcNames.every((name) => owned.has(name))
  const noDlcOwned = settings.ownedDlc.length === 0
  const fullyOwnedGroups = dlcGroups.filter((group) =>
    group.every((name) => owned.has(name)),
  ).length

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

  function toggleOpen() {
    const next = !open
    setOpen(next)
    persistOpen(next)
  }

  function handleSummaryClick(event: MouseEvent<HTMLElement>) {
    // The panel is controlled; stop the native <details> toggle so it cannot
    // fire twice with the state update below.
    event.preventDefault()
    toggleOpen()
  }

  function handleSummaryKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      // Prevent the native click that would otherwise also toggle the panel.
      event.preventDefault()
      toggleOpen()
    }
  }

  function handleDetailsToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    // Programmatic or assistive-technology toggles bypass the summary handlers;
    // mirror the element's actual state so it stays controlled.
    const next = event.currentTarget.open
    if (next === open) return
    setOpen(next)
    persistOpen(next)
  }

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

  const dlcLabel =
    settings.ownedDlc.length === 0
      ? 'No DLC'
      : dlcGroups.every((group) => group.every((name) => owned.has(name)))
        ? 'All DLC'
        : `${fullyOwnedGroups} of ${dlcGroups.length} DLC`
  const levelLabel =
    settings.playerLevel === null
      ? 'any level'
      : `Lv ${settings.playerLevel}`
  const summary = `Settings — ${dlcLabel} · depth ${settings.maxDepth} · ${levelLabel}${
    settings.allowRare ? ' · treasure demons' : ''
  }`

  return (
    <details
      className="settings"
      data-testid="settings"
      open={open}
      onToggle={handleDetailsToggle}
    >
      <summary
        className="settings-summary"
        data-testid="settings-summary"
        onClick={handleSummaryClick}
        onKeyDown={handleSummaryKeyDown}
      >
        {summary}
      </summary>

      <div className="settings-panel">
        <fieldset className="settings-dlc" aria-describedby={dlcHelpId}>
          <legend>Owned DLC personas</legend>
          <div className="settings-bulk-actions">
            <button
              type="button"
              onClick={() => onChange({ ownedDlc: allDlcNames })}
              disabled={allDlcOwned}
            >
              Tick all
            </button>
            <button
              type="button"
              onClick={() => onChange({ ownedDlc: [] })}
              disabled={noDlcOwned}
            >
              Untick all
            </button>
          </div>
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
          <p id={dlcHelpId} className="settings-help">
            Tick the DLC you own; their personas join every list.
          </p>
        </fieldset>

        <label className="settings-option settings-rare">
          <input
            type="checkbox"
            checked={settings.allowRare}
            aria-describedby={rareHelpId}
            onChange={(event) => onChange({ allowRare: event.target.checked })}
          />
          Allow treasure demon fusions
        </label>
        <p id={rareHelpId} className="settings-help">
          Off by default: their results depend on the other persona&apos;s
          current level, which the planner cannot see.
        </p>

        <div className="settings-option settings-depth">
          <label htmlFor={depthId}>Maximum fusion depth</label>
          <select
            id={depthId}
            value={settings.maxDepth}
            aria-describedby={depthHelpId}
            onChange={(event) => onChange({ maxDepth: Number(event.target.value) })}
          >
            {DEPTH_OPTIONS.map((depth) => (
              <option key={depth} value={depth}>
                {depth}
              </option>
            ))}
          </select>
        </div>
        <p id={depthHelpId} className="settings-help">
          The most fusions in a row a plan may use. Higher finds more builds and
          takes longer.
        </p>

        <div className="settings-option settings-level">
          <label htmlFor={levelId}>Player level</label>
          <input
            id={levelId}
            type="number"
            min={1}
            max={99}
            placeholder="Any"
            value={settings.playerLevel ?? ''}
            aria-describedby={levelHelpId}
            onChange={(event) => handlePlayerLevel(event.target.value)}
          />
        </div>
        <p id={levelHelpId} className="settings-help">
          Leave empty to ignore. When set, no plan fuses a persona above this
          level.
        </p>
      </div>
    </details>
  )
}
