import { useCallback, useEffect, useState } from 'react'
import type { Settings } from '../settings'
import { DEFAULT_SETTINGS } from '../settings'

export const SETTINGS_STORAGE_KEY = 'inverse-fusion-calculator.settings'

/** A fresh default object, so callers can never mutate the shared constant. */
function freshDefaults(): Settings {
  return {
    ownedDlc: [...DEFAULT_SETTINGS.ownedDlc],
    allowRare: DEFAULT_SETTINGS.allowRare,
    maxDepth: DEFAULT_SETTINGS.maxDepth,
    playerLevel: DEFAULT_SETTINGS.playerLevel,
  }
}

function sanitizeDlc(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/** An integer in [min, max], or null when the value is not one. */
function sanitizeInteger(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < min || value > max) return null
  return value
}

/** Parses a stored or supplied value into a complete, valid Settings object. */
export function sanitizeSettings(value: unknown): Settings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return freshDefaults()
  }

  const record = value as Record<string, unknown>
  return {
    ownedDlc: sanitizeDlc(record.ownedDlc),
    allowRare:
      typeof record.allowRare === 'boolean'
        ? record.allowRare
        : DEFAULT_SETTINGS.allowRare,
    maxDepth:
      sanitizeInteger(record.maxDepth, 1, 6) ?? DEFAULT_SETTINGS.maxDepth,
    playerLevel:
      record.playerLevel === null
        ? null
        : sanitizeInteger(record.playerLevel, 1, 99),
  }
}

/**
 * Merges a patch into already-valid settings. A field the patch does not name
 * is kept by reference; in particular `ownedDlc` keeps its array identity so
 * the data loader's memo does not reload for unrelated changes.
 */
function applyPatch(previous: Settings, patch: Partial<Settings>): Settings {
  return {
    ownedDlc:
      patch.ownedDlc === undefined || patch.ownedDlc === previous.ownedDlc
        ? previous.ownedDlc
        : sanitizeDlc(patch.ownedDlc),
    allowRare:
      patch.allowRare === undefined
        ? previous.allowRare
        : typeof patch.allowRare === 'boolean'
          ? patch.allowRare
          : DEFAULT_SETTINGS.allowRare,
    maxDepth:
      patch.maxDepth === undefined
        ? previous.maxDepth
        : (sanitizeInteger(patch.maxDepth, 1, 6) ?? DEFAULT_SETTINGS.maxDepth),
    playerLevel:
      patch.playerLevel === undefined
        ? previous.playerLevel
        : patch.playerLevel === null
          ? null
          : sanitizeInteger(patch.playerLevel, 1, 99),
  }
}

function readStoredSettings(): Settings {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (stored === null) return freshDefaults()
    return sanitizeSettings(JSON.parse(stored) as unknown)
  } catch {
    // Missing storage, malformed JSON or a blocked storage API: use defaults.
    return freshDefaults()
  }
}

function persistSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage unavailable or full: settings still work in memory.
  }
}

/**
 * Editable settings persisted to localStorage. The initial value is read once;
 * every committed change is written back, and storage failures never break the
 * app. `updateSettings` merges a sanitized patch into the current settings.
 *
 * When `initialSettings` is given (for example from a shared link), it is used
 * instead of the stored value and sanitized; the URL therefore wins over
 * localStorage on load. Persistence may subsequently overwrite storage.
 */
export function useSettings(initialSettings?: Settings | null): {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
} {
  const [settings, setSettings] = useState<Settings>(() =>
    initialSettings == null
      ? readStoredSettings()
      : sanitizeSettings(initialSettings),
  )

  useEffect(() => {
    persistSettings(settings)
  }, [settings])

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((previous) => applyPatch(previous, patch))
  }, [])

  return { settings, updateSettings }
}
