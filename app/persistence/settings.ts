/** localStorage key for the user's settings (docs/DESIGN.md §5.2). */
export const SETTINGS_STORAGE_KEY = 'simply-ranked:settings'

export interface StoredSettings {
  locale?: string
  colorMode?: string
}

/**
 * The saved settings; empty when nothing is saved, the data is unreadable or storage is blocked.
 * The values can be anything someone put there, so callers check them.
 */
export function readSettings(): { [Key in keyof StoredSettings]?: unknown } {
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

/**
 * Runs in <head> before the first paint, so people who chose light (or auto on a light system)
 * see no dark flash. Dark needs nothing: it's the default without `data-theme`.
 */
export const earlyThemeScript = `try{var m=JSON.parse(localStorage.getItem(${JSON.stringify(SETTINGS_STORAGE_KEY)})||'{}').colorMode;`
  + `if(m==='light'||(m==='auto'&&matchMedia('(prefers-color-scheme: light)').matches))`
  + `document.documentElement.setAttribute('data-theme','light')}catch(e){}`
