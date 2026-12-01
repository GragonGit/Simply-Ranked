import { describe, expect, it } from 'vitest'
import { earlyThemeScript, SETTINGS_STORAGE_KEY } from '../../app/persistence/settings'

// Runs the inline <head> script against a fake page and returns the `data-theme` it set, if any.
function run({ saved = null as string | null, systemLight = false, storageBlocked = false } = {}) {
  const attributes: Record<string, string> = {}
  const page = {
    localStorage: {
      getItem(key: string) {
        if (storageBlocked) throw new Error('SecurityError')
        return key === SETTINGS_STORAGE_KEY ? saved : null
      },
    },
    matchMedia: (query: string) => ({ matches: systemLight && query === '(prefers-color-scheme: light)' }),
    document: { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } },
  }

  new Function(...Object.keys(page), earlyThemeScript)(...Object.values(page))
  return attributes['data-theme']
}

const settings = (colorMode: string) => JSON.stringify({ locale: 'de', colorMode })

describe('early theme script', () => {
  it('switches to light before the first paint when light is saved', () => {
    expect(run({ saved: settings('light') })).toBe('light')
  })

  it('follows a light system while set to auto', () => {
    expect(run({ saved: settings('auto'), systemLight: true })).toBe('light')
    expect(run({ saved: settings('auto'), systemLight: false })).toBeUndefined()
  })

  it('leaves the default dark theme alone otherwise', () => {
    expect(run({ saved: settings('dark'), systemLight: true })).toBeUndefined()
    expect(run({ saved: null, systemLight: true })).toBeUndefined()
  })

  it('survives broken data and blocked storage', () => {
    expect(run({ saved: '{broken' })).toBeUndefined()
    expect(run({ saved: 'null' })).toBeUndefined()
    expect(run({ storageBlocked: true })).toBeUndefined()
  })
})
