/** localStorage key for the user's settings (docs/DESIGN.md §5.2). */
export const SETTINGS_STORAGE_KEY = 'simply-ranked:settings'

export interface StoredSettings {
  locale?: string
}

/** The saved settings; empty when nothing is saved, the data is unreadable or storage is blocked. */
export function readSettings(): StoredSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}')
    return typeof saved === 'object' && saved !== null && !Array.isArray(saved) ? saved : {}
  }
  catch {
    return {}
  }
}

/** Merges `changes` into the saved settings. */
export function saveSettings(changes: StoredSettings) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...readSettings(), ...changes }))
  }
  catch {
    // Storage is blocked (e.g. in some private modes), so the choice only lasts until the tab closes.
  }
}
